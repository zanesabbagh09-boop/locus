"use client";

import { useEffect, useState } from "react";
import SeminarRoom from "@/components/SeminarRoom";
import type { PresentStop } from "@/components/PaperPresent";
import { BUTTON, ERROR, HINT, INPUT, LABEL, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { cancelSeminar, isLive, isOver, listSeminars, scheduleSeminar, seminarCalendar, type Seminar } from "@/lib/social/seminar";
import Rose from "@/components/Rose";

// A paper's seminars, on its page: the next ones (with a way in when they're on, and a calendar entry until
// then), and a form to announce one. A link ending in ?seminar=<id> walks straight into the room.

const clock = () => Date.now();
export const seminarTime = (ms: number) => new Date(ms).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase();
// "2026-12-12T19:00", in the reader's own time, for a datetime-local box.
const boxTime = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export default function SeminarBar({ paper, stops, me, className = "" }: { paper: { id: string; slug: string; title: string; pdfUrl: string }; stops: PresentStop[]; me: string | null; className?: string }) {
  const [list, setList] = useState<Seminar[] | null>(null); // null: seminars aren't set up (or not read yet)
  const [now, setNow] = useState(0);
  const [name, setName] = useState("");
  const [inside, setInside] = useState<Seminar | null>(null);
  const [form, setForm] = useState<{ title: string; at: string; minutes: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listSeminars(paper.id)
      .then((all) => {
        if (cancelled) return;
        setNow(clock());
        setList(all);
        const asked = new URLSearchParams(window.location.search).get("seminar");
        const found = asked ? all?.find((s) => s.id === asked) : undefined;
        if (found && !isOver(found, clock())) setInside(found);
      })
      .catch(() => {});
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user;
        if (!cancelled) setName((user?.user_metadata?.full_name as string | undefined)?.trim() || user?.email?.split("@")[0] || "");
      })
      .catch(() => {});
    const tick = window.setInterval(() => setNow(clock()), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [paper.id]);

  if (list === null) return null;
  const coming = list.filter((s) => !isOver(s, now));
  const announce = async () => {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const made = await scheduleSeminar(paper.id, form.title, Date.parse(form.at), form.minutes);
      setList([...list, made].sort((a, b) => a.startsAt - b.startsAt));
      setForm(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The seminar couldn't be announced.");
    } finally {
      setBusy(false);
    }
  };
  const calendar = (s: Seminar) => {
    const file = new Blob([seminarCalendar(s, paper.title, `${window.location.origin}/p/${paper.slug}?seminar=${s.id}`)], { type: "text/calendar" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "seminar.ics";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  };

  return (
    <section aria-label="Seminars" className={className}>
      {coming.length > 0 && (
        <ul className="flex flex-col gap-2">
          {coming.map((s) => {
            const live = isLive(s, now);
            return (
              <li key={s.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 border px-4 py-2.5 ${live ? "border-accent" : "border-rule"}`}>
                <span className="font-mono text-[12.5px] text-muted">
                  {"\\seminar"}
                  {live && (
                    <>
                      <span className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-error align-middle" /> live
                    </>
                  )}
                </span>
                <span className="min-w-0 flex-1 text-[17px] leading-snug text-paper">
                  {s.title || "A seminar on this paper"}<span className="font-mono text-[12px] text-muted">, {seminarTime(s.startsAt)}, {s.minutes} min, {s.hostName}</span>
                </span>
                <button type="button" onClick={() => setInside(s)} className={live ? PRIMARY : BUTTON} title={live ? "Go into the room" : "The room is open early: the talk starts when the host arrives"}>
                  {live ? (s.hostId === me ? "start it" : "join") : s.hostId === me ? "open the room" : "wait in the room"}
                </button>
                <button type="button" onClick={() => calendar(s)} className={SMALL}>
                  add to calendar
                </button>
                {s.hostId === me && (
                  <button
                    type="button"
                    onClick={() =>
                      cancelSeminar(s.id)
                        .then(() => setList(list.filter((x) => x.id !== s.id)))
                        .catch(() => {})
                    }
                    className={SMALL}
                  >
                    call it off
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!form ? (
        me && (
          <button type="button" onClick={() => setForm({ title: "", at: boxTime(clock() + 10 * 60_000), minutes: 45 })} className={`${SMALL} ${coming.length ? "mt-2" : ""}`} title="Give a talk on this paper at a set time: you present, the room follows your screen and asks questions">
            + hold a seminar on this paper
          </button>
        )
      ) : (
        <form
          className={`max-w-xl border border-rule px-4 py-4 ${coming.length ? "mt-3" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            void announce();
          }}
        >
          <p className="font-mono text-[13px] text-muted">{"\\newseminar"}</p>
          <label className="mt-3 block">
            <span className={LABEL}>what it&apos;s called (or leave it as the paper&apos;s title)</span>
            <input className={INPUT} value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Fixed points, slowly" />
          </label>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
            <label>
              <span className={LABEL}>when (your time)</span>
              <input className={INPUT} type="datetime-local" required value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })} />
            </label>
            <label>
              <span className={LABEL}>minutes</span>
              <input className={INPUT} type="number" min={5} max={240} step={5} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: Number(e.target.value) || 45 })} />
            </label>
          </div>
          {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
          <div className="mt-4 flex items-center gap-3">
            <button type="submit" disabled={busy || !form.at} className={PRIMARY}>
              {busy ? <><Rose label={null} /> announcing</> : "announce it"}
            </button>
            <button type="button" onClick={() => setForm(null)} className={SMALL}>
              never mind
            </button>
          </div>
          <p className={`mt-3 ${HINT}`}>% you present with \present; everyone in the room sees your page and your laser, and queues up questions.</p>
        </form>
      )}
      {inside && <SeminarRoom seminar={inside} title={paper.title} pdfUrl={paper.pdfUrl} stops={stops} me={{ id: me, name }} onClose={() => setInside(null)} />}
    </section>
  );
}
