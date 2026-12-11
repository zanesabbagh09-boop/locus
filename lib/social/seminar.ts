import { createClient } from "@/lib/supabase/client";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";
import { sendPulse } from "@/lib/social/pulse";
import type { PresentState } from "@/components/PaperPresent";

// Seminars: a talk on a paper at a set time. The host gives it with \present; everyone in the room sees the
// host's screen (the same page, the same half, the laser), a count of who's there, and a queue of questions
// anyone can add to and vote up. The time and the host are a row in a table (supabase/migrations/20261204000000_garden.sql); the room
// itself is live only (a broadcast: nothing said in it is stored). Until the table exists, seminars are off.

export type Seminar = {
  id: string;
  paperId: string;
  hostId: string;
  hostName: string;
  title: string; // what the talk is called ("" = the paper's own title)
  startsAt: number;
  minutes: number;
  endedAt: number | null;
};
export const SEMINAR_LIMITS = { title: 120, question: 240, questions: 60 };
const COLUMNS = "id, publication_id, host_id, host_name, title, starts_at, minutes, ended_at";
type Row = Record<string, unknown>;
const toSeminar = (r: Row): Seminar => ({
  id: String(r.id),
  paperId: String(r.publication_id),
  hostId: String(r.host_id),
  hostName: String(r.host_name ?? ""),
  title: String(r.title ?? ""),
  startsAt: Date.parse(String(r.starts_at)),
  minutes: Number(r.minutes) || 45,
  endedAt: r.ended_at ? Date.parse(String(r.ended_at)) : null,
});
const off = (error: { code?: string; message?: string } | null) => (noTable(error) ? (rememberMissing("seminars"), true) : false);
// Is it on now? From ten minutes before its time until it's ended (or half an hour past its length).
export const isLive = (s: Seminar, now: number) => s.endedAt === null && now >= s.startsAt - 10 * 60_000 && now <= s.startsAt + (s.minutes + 30) * 60_000;
export const isOver = (s: Seminar, now: number) => s.endedAt !== null || now > s.startsAt + (s.minutes + 30) * 60_000;

// Every seminar from the last month on, soonest first (or one paper's). null: seminars aren't set up yet.
export async function listSeminars(paperId?: string): Promise<Seminar[] | null> {
  if (knownMissing("seminars")) return null;
  let query = createClient()
    .from("seminars")
    .select(COLUMNS)
    .gte("starts_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
    .order("starts_at", { ascending: true })
    .limit(200);
  if (paperId) query = query.eq("publication_id", paperId);
  const { data, error } = await query;
  if (off(error)) return null;
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toSeminar);
}
export async function getSeminar(id: string): Promise<Seminar | null> {
  if (knownMissing("seminars")) return null;
  const { data, error } = await createClient().from("seminars").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) return off(error), null;
  return data ? toSeminar(data as Row) : null;
}
// Announce a seminar on a paper (anyone signed in can hold one, on anyone's paper: a journal club).
export async function scheduleSeminar(paperId: string, title: string, startsAt: number, minutes: number): Promise<Seminar> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error("Sign in to hold a seminar.");
  if (!Number.isFinite(startsAt)) throw new Error("Say when it starts.");
  const hostName = (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous";
  const { data, error } = await supabase
    .from("seminars")
    .insert({ publication_id: paperId, host_name: hostName.slice(0, 80), title: title.replace(/\s+/g, " ").trim().slice(0, SEMINAR_LIMITS.title), starts_at: new Date(startsAt).toISOString(), minutes: Math.min(240, Math.max(5, Math.round(minutes))) })
    .select(COLUMNS)
    .single();
  if (noTable(error)) throw new Error("Seminars aren't set up on this site yet.");
  if (error && /row-level security/i.test(error.message ?? "")) throw new Error("You have enough seminars announced already. Hold one of those first.");
  if (error || !data) throw error ?? new Error("The seminar couldn't be announced.");
  return toSeminar(data as Row);
}
export async function endSeminar(id: string): Promise<void> {
  const { error } = await createClient().from("seminars").update({ ended_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}
export async function cancelSeminar(id: string): Promise<void> {
  const { error } = await createClient().from("seminars").delete().eq("id", id);
  if (error) throw error;
}
// A calendar entry for it (.ics), as text.
export function seminarCalendar(s: Seminar, paperTitle: string, link: string): string {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const clean = (t: string) => t.replace(/([,;\\])/g, "\\$1").replace(/\r?\n/g, " ");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//locus//seminar//EN", "BEGIN:VEVENT", `UID:${s.id}@locus.pub`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(s.startsAt)}`, `DTEND:${stamp(s.startsAt + s.minutes * 60_000)}`, `SUMMARY:${clean(`Seminar: ${s.title || paperTitle}`)}`, `DESCRIPTION:${clean(`${s.hostName} on "${paperTitle}". Join at ${link}`)}`, `URL:${link}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

// ---- the room ---------------------------------------------------------------------------------------------------
export type Question = { id: string; text: string; name: string; votes: number; answered: boolean; at: number };
export type Room = {
  move: (state: PresentState) => void; // the host: where the talk is
  ask: (text: string) => void;
  vote: (id: string) => void;
  answer: (id: string) => void; // the host: mark it answered
  close: () => void; // the host: the seminar is over (tells the room)
  leave: () => void;
};
type Hears = { place: (state: PresentState) => void; questions: (list: Question[]) => void; audience: (count: number, hostHere: boolean) => void; over: () => void };

// Join a seminar's room. The host's screen leads; the host also keeps the list of questions (it lives in the
// host's browser while the seminar runs) and tells everyone whenever it changes, and whenever someone arrives.
export function joinSeminar(seminar: Seminar, me: { id: string | null; name: string }, hears: Hears): Room {
  const supabase = createClient();
  const host = !!me.id && me.id === seminar.hostId;
  const mine = crypto.randomUUID();
  const channel = supabase.channel(`seminar:${seminar.id}`, { config: { presence: { key: mine } } });
  let state: PresentState = { page: 1, part: 0, closeUp: true, blank: false, dot: null };
  let questions: (Question & { voters: string[] })[] = [];
  const asked = new Map<string, number>(); // who last asked, when (one question every few seconds each)
  const say = (event: string, payload: Record<string, unknown>) => void channel.send({ type: "broadcast", event, payload }).catch(() => {});
  const tellAll = () => {
    const list = questions.map((q) => ({ id: q.id, text: q.text, name: q.name, votes: q.votes, answered: q.answered, at: q.at }));
    hears.questions(list);
    say("room", { state, questions: list });
  };
  channel.on("presence", { event: "sync" }, () => {
    const here = Object.values(channel.presenceState() as Record<string, { host?: boolean }[]>);
    hears.audience(here.length, here.some((metas) => metas[0]?.host));
  });
  if (host) {
    channel.on("presence", { event: "join" }, () => tellAll()); // someone arrived: tell them where things stand
    channel.on("broadcast", { event: "ask" }, ({ payload }) => {
      const p = payload as { id?: unknown; text?: unknown; name?: unknown; from?: unknown };
      const [text, from] = [typeof p.text === "string" ? p.text.replace(/\s+/g, " ").trim().slice(0, SEMINAR_LIMITS.question) : "", typeof p.from === "string" ? p.from.slice(0, 40) : ""];
      if (!text || !from || typeof p.id !== "string" || questions.length >= SEMINAR_LIMITS.questions || questions.some((q) => q.id === p.id)) return;
      if (Date.now() - (asked.get(from) ?? 0) < 4000) return;
      asked.set(from, Date.now());
      questions.push({ id: p.id.slice(0, 40), text, name: typeof p.name === "string" ? p.name.slice(0, 60) : "someone", votes: 1, answered: false, at: Date.now(), voters: [from] });
      tellAll();
    });
    channel.on("broadcast", { event: "vote" }, ({ payload }) => {
      const p = payload as { id?: unknown; from?: unknown };
      const q = questions.find((x) => x.id === p.id);
      if (!q || typeof p.from !== "string" || q.voters.includes(p.from)) return;
      q.voters.push(p.from);
      q.votes++;
      tellAll();
    });
  } else {
    channel.on("broadcast", { event: "place" }, ({ payload }) => hears.place(payload as PresentState));
    channel.on("broadcast", { event: "room" }, ({ payload }) => {
      const p = payload as { state?: PresentState; questions?: Question[] };
      if (p.state) hears.place(p.state);
      if (Array.isArray(p.questions)) hears.questions(p.questions.slice(0, SEMINAR_LIMITS.questions));
    });
    channel.on("broadcast", { event: "over" }, () => hears.over());
  }
  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") channel.track({ host, user: me.id }).catch(() => {});
  });
  if (host) sendPulse("seminar", seminar.paperId);
  return {
    move: (next) => {
      if (!host) return;
      state = next;
      say("place", next);
    },
    ask: (text) => {
      const clean = text.replace(/\s+/g, " ").trim().slice(0, SEMINAR_LIMITS.question);
      if (!clean) return;
      const q = { id: crypto.randomUUID(), text: clean, name: me.name || "someone", from: mine };
      if (host) {
        questions.push({ id: q.id, text: clean, name: q.name, votes: 1, answered: false, at: Date.now(), voters: [mine] });
        tellAll();
      } else say("ask", q);
    },
    vote: (id) => {
      if (!host) return say("vote", { id, from: mine });
      const q = questions.find((x) => x.id === id);
      if (!q || q.voters.includes(mine)) return;
      q.voters.push(mine);
      q.votes++;
      tellAll();
    },
    answer: (id) => {
      if (!host) return;
      questions = questions.map((q) => (q.id === id ? { ...q, answered: !q.answered } : q));
      tellAll();
    },
    close: () => {
      if (host) say("over", {});
    },
    leave: () => void supabase.removeChannel(channel).catch(() => {}),
  };
}
