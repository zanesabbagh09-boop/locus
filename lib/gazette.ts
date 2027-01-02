// The Locus Gazette: one week on locus, gathered into an issue (what was published, proved, asked, settled,
// accepted, refereed; who sat by candlelight; who's new), with a lead paragraph written from the counts.
// A week runs Monday to Sunday, in the reader's own time.
import type { Idea } from "@/lib/ideas";
import type { LocusData } from "@/lib/locus/data";
import type { PublicationSummary } from "@/lib/publications";
import type { Journal } from "@/lib/social/journals";
import type { Problem } from "@/lib/social/problems";
import { VERDICTS } from "@/lib/social/referee";
import { texToPlain } from "@/lib/tex/plain";

const DAY = 86_400_000;
export type Week = { key: string; year: number; week: number; start: number; end: number }; // key: "2026-w49"; end: the Monday after

function isoWeek(ms: number): { year: number; week: number } {
  const d = new Date(ms);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); // the Thursday of this week decides its year
  const first = Date.UTC(t.getUTCFullYear(), 0, 1);
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - first) / DAY + 1) / 7) };
}
export function weekOf(ms: number): Week {
  const monday = new Date(ms);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const next = new Date(monday);
  next.setDate(next.getDate() + 7);
  const { year, week } = isoWeek(monday.getTime());
  return { key: `${year}-w${String(week).padStart(2, "0")}`, year, week, start: monday.getTime(), end: next.getTime() };
}
export function weekFromKey(key: string): Week | null {
  const m = /^(\d{4})-w(\d{1,2})$/i.exec(key);
  if (!m) return null;
  const [year, week] = [Number(m[1]), Number(m[2])];
  if (week < 1 || week > 53) return null;
  const fourth = new Date(year, 0, 4); // (January 4th is always in week 1)
  fourth.setDate(fourth.getDate() - ((fourth.getDay() + 6) % 7) + (week - 1) * 7);
  const found = weekOf(fourth.getTime() + DAY / 2);
  return found.year === year && found.week === week ? found : null;
}
export const weekBefore = (w: Week) => weekOf(w.start - 3 * DAY);
export const weekAfter = (w: Week) => weekOf(w.end + 3 * DAY);
export const roman = (n: number) => {
  let [left, out] = [Math.max(1, Math.min(3999, Math.floor(n))), ""];
  for (const [value, mark] of [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as [number, string][])
    while (left >= value) {
      out += mark;
      left -= value;
    }
  return out;
};

export type GazetteIssue = {
  week: Week;
  volume: number; // the site's first year is volume I
  no: number; // weeks since the first thing was made here, counting from 1
  papers: PublicationSummary[];
  theorems: { paper: PublicationSummary; n: number; env: string; title: string; tex: string }[];
  ideas: Idea[];
  posed: { problem: Problem; idea: Idea }[];
  settled: { problem: Problem; idea: Idea; by: PublicationSummary | null }[];
  accepted: { journal: Journal; paper: PublicationSummary }[];
  reports: { paper: PublicationSummary; referee: string; verdict: string }[];
  candle: { minutes: number; people: number };
  newcomers: { id: string; name: string }[];
  top: { title: string; href: string; votes: number }[];
  lead: string;
  quiet: boolean;
};

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const count = (n: number, one: string, many = `${one}s`) => `${WORDS[n] ?? n} ${n === 1 ? one : many}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function gazetteOf(data: LocusData, week: Week): GazetteIssue {
  const during = (ms: number | null | undefined) => typeof ms === "number" && ms >= week.start && ms < week.end;
  const paperOf = new Map(data.papers.map((p) => [p.id, p]));
  const ideaOf = new Map(data.ideas.map((i) => [i.id, i]));
  const journalOf = new Map(data.journals.map((j) => [j.id, j]));
  const papers = data.papers.filter((p) => during(p.publishedAt)).sort((a, b) => a.publishedAt - b.publishedAt);
  const ideas = data.ideas.filter((i) => during(i.createdAt)).sort((a, b) => a.createdAt - b.createdAt);
  const withIdea = (p: Problem) => {
    const idea = ideaOf.get(p.ideaId);
    return idea ? [{ problem: p, idea }] : [];
  };
  const posed = data.problems.filter((p) => during(p.posedAt)).flatMap(withIdea);
  const settled = data.problems.filter((p) => p.status !== "open" && during(p.settledAt)).flatMap((p) => withIdea(p).map((x) => ({ ...x, by: p.solvedBy ? (paperOf.get(p.solvedBy) ?? null) : null })));
  const accepted = data.accepted.filter((a) => during(a.decidedAt)).flatMap((a) => {
    const [journal, paper] = [journalOf.get(a.journalId), paperOf.get(a.paperId)];
    return journal && paper ? [{ journal, paper }] : [];
  });
  const reports = data.reports.filter((r) => during(r.createdAt)).flatMap((r) => {
    const paper = paperOf.get(r.paperId);
    return paper ? [{ paper, referee: r.refereeName, verdict: VERDICTS[r.verdict].label }] : [];
  });
  const sittings = data.sittings.filter((s) => during(s.endedAt));
  // who made their first thing here this week
  const firstSeen = new Map<string, { at: number; name: string }>();
  const meet = (id: string, name: string, at: number) => {
    const known = firstSeen.get(id);
    if (!known || at < known.at) firstSeen.set(id, { at, name: name || known?.name || "someone" });
  };
  for (const p of data.papers) meet(p.authorId, p.authorName, p.publishedAt);
  for (const i of data.ideas) meet(i.authorId, i.authorName, i.createdAt);
  const newcomers = [...firstSeen.entries()].filter(([, who]) => during(who.at)).map(([id, who]) => ({ id, name: who.name }));
  const top = [
    ...papers.map((p) => ({ title: p.title || "Untitled", href: `/p/${p.slug}`, votes: data.votes[`paper:${p.id}`] ?? 0 })),
    ...ideas.map((i) => ({ title: i.body, href: `/discover#post-${i.id}`, votes: data.votes[`idea:${i.id}`] ?? 0 })),
  ]
    .filter((t) => t.votes > 0)
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 3);
  const all = [...data.papers.map((p) => p.publishedAt), ...data.ideas.map((i) => i.createdAt)].filter(Number.isFinite);
  const firstWeek = weekOf(all.length ? Math.min(...all) : week.start);
  const theorems = papers.flatMap((paper) => paper.fragments.flatMap((f, n) => (f.kind === "theorem" ? [{ paper, n: n + 1, env: f.env, title: f.title, tex: f.tex }] : [])));
  const quiet = papers.length + ideas.length + posed.length + settled.length + accepted.length + reports.length === 0;

  // the lead, written from the counts
  const fields = new Map<string, number>();
  for (const p of papers) fields.set(p.field, (fields.get(p.field) ?? 0) + 1);
  const where = [...fields.entries()].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f.toLowerCase()}${fields.size > 1 ? ` (${n})` : ""}`);
  const says: string[] = [];
  if (papers.length) says.push(`${cap(count(papers.length, "paper"))} ${papers.length === 1 ? "was" : "were"} published, in ${where.slice(0, -1).join(", ")}${where.length > 1 ? " and " : ""}${where[where.length - 1]}`);
  if (theorems.length) says.push(`${cap(count(theorems.length, "result"))} ${theorems.length === 1 ? "was" : "were"} stated`);
  if (ideas.length) says.push(`${cap(count(ideas.length, "idea"))} ${ideas.length === 1 ? "was" : "were"} shared`);
  if (posed.length) says.push(`${cap(count(posed.length, "problem"))} ${posed.length === 1 ? "was" : "were"} posed`);
  if (settled.length) says.push(`${settled.map((s) => `Problem ${s.problem.no}`).join(" and ")} ${settled.length === 1 ? "was" : "were"} settled`);
  if (accepted.length) says.push(`The journals accepted ${count(accepted.length, "paper")}`);
  if (reports.length) says.push(`${cap(count(reports.length, "referee's report", "referees' reports"))} ${reports.length === 1 ? "was" : "were"} filed`);
  const minutes = sittings.reduce((sum, s) => sum + s.minutes, 0);
  if (minutes > 0) says.push(`${cap(count(new Set(sittings.map((s) => s.userId)).size, "person", "people"))} wrote by candlelight, ${minutes} minutes in all`);
  return {
    week,
    volume: Math.max(1, week.year - firstWeek.year + 1),
    no: Math.max(1, Math.round((week.start - firstWeek.start) / (7 * DAY)) + 1),
    papers,
    theorems,
    ideas,
    posed,
    settled,
    accepted,
    reports,
    candle: { minutes, people: new Set(sittings.map((s) => s.userId)).size },
    newcomers,
    top,
    lead: quiet ? "Nothing was published or asked this week." : `${says.join(". ")}.`,
    quiet,
  };
}

// The same issue as an email: a subject, plain text, and simple HTML (inline styles only, so it survives a mail program).
// `follows`: who its reader follows. Their papers and ideas come first in it, and are marked.
export function gazetteEmail(whole: GazetteIssue, origin: string, dated: string, follows: ReadonlySet<string> = new Set()): { subject: string; text: string; html: string } {
  const followedFirst = <T extends { authorId: string }>(list: T[]) => [...list.filter((x) => follows.has(x.authorId)), ...list.filter((x) => !follows.has(x.authorId))];
  const issue = { ...whole, papers: followedFirst(whole.papers), ideas: followedFirst(whole.ideas) };
  const by = (x: { authorId: string; authorName: string }) => (follows.has(x.authorId) ? `${x.authorName}, who you follow` : x.authorName);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const plain = (s: string, most = 140) => {
    const t = texToPlain(s).replace(/\s+/g, " ").trim();
    return t.length > most ? `${t.slice(0, most - 1)}…` : t;
  };
  const sections: { head: string; rows: { text: string; href?: string; note?: string }[] }[] = [
    { head: "Papers", rows: issue.papers.map((p) => ({ text: plain(p.title || "Untitled"), href: `${origin}/p/${p.slug}`, note: `${by(p)}, ${p.field.toLowerCase()}` })) },
    { head: "Results stated", rows: issue.theorems.map((t) => ({ text: `${t.env}${t.title ? ` (${plain(t.title, 50)})` : ""}. ${plain(t.tex)}`, href: `${origin}/p/${t.paper.slug}/card/${t.n}`, note: t.paper.authorName })) },
    { head: "Ideas and questions", rows: issue.ideas.map((i) => ({ text: plain(i.body), href: `${origin}/discover#post-${i.id}`, note: by(i) })) },
    { head: "Problems posed", rows: issue.posed.map((x) => ({ text: `Problem ${x.problem.no}. ${plain(x.idea.body)}`, href: `${origin}/problems#problem-${x.problem.no}`, note: x.idea.authorName })) },
    { head: "Settled", rows: issue.settled.map((x) => ({ text: `Problem ${x.problem.no}, ${x.problem.status}${x.by ? ` by ${plain(x.by.title, 60)}` : ""}`, href: `${origin}/problems#problem-${x.problem.no}`, note: x.by?.authorName })) },
    { head: "From the journals", rows: issue.accepted.map((a) => ({ text: `${a.journal.name} accepted ${plain(a.paper.title, 70)}`, href: `${origin}/j/${a.journal.slug}`, note: a.paper.authorName })) },
  ].filter((s) => s.rows.length > 0);
  const subject = `The Locus Gazette, no. ${issue.no}: ${dated}`;
  const more = `${origin}/gazette/${issue.week.key}`;
  const text = [`THE LOCUS GAZETTE, Vol. ${roman(issue.volume)}, No. ${issue.no}, ${dated}`, "", issue.lead, "", ...sections.flatMap((s) => [s.head.toUpperCase(), ...s.rows.map((r) => `, ${r.text}${r.note ? ` (${r.note})` : ""}${r.href ? `\n    ${r.href}` : ""}`), ""]), `The whole issue: ${more}`].join("\n");
  const html = `<div style="max-width:620px;margin:0 auto;padding:24px 20px;font-family:Georgia,'Times New Roman',serif;color:#222;line-height:1.55">
<p style="margin:0;text-align:center;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#777">Vol. ${roman(issue.volume)}, No. ${issue.no}, ${esc(dated)}</p>
<p style="margin:14px 0 0;text-align:center"><img src="${esc(origin)}/mark-ink.png" width="40" height="40" alt="locus" style="display:inline-block;border:0"></p>
<h1 style="margin:8px 0 10px;text-align:center;font-size:34px;font-weight:normal;letter-spacing:.04em;border-top:3px double #222;border-bottom:3px double #222;padding:10px 0">The Locus Gazette</h1>
<p style="font-size:17px">${esc(issue.lead)}</p>
${sections
  .map(
    (s) => `<h2 style="margin:22px 0 6px;font-size:13px;letter-spacing:.16em;text-transform:uppercase;font-weight:normal;color:#555;border-bottom:1px solid #ccc;padding-bottom:4px">${esc(s.head)}</h2>
<ul style="margin:0;padding:0;list-style:none">${s.rows.map((r) => `<li style="margin:7px 0;font-size:16px">${r.href ? `<a href="${esc(r.href)}" style="color:#1a4f8a;text-decoration:none">${esc(r.text)}</a>` : esc(r.text)}${r.note ? `<span style="color:#777;font-size:13px">, ${esc(r.note)}</span>` : ""}</li>`).join("")}</ul>`,
  )
  .join("\n")}
<p style="margin-top:26px;font-size:14px;color:#555">The whole issue is at <a href="${esc(more)}" style="color:#1a4f8a">${esc(more.replace(/^https?:\/\//, ""))}</a>.</p>
</div>`;
  return { subject, text, html };
}
