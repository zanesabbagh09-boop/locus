import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// Journals. Anyone can found one and sit as its editor. Authors submit their published papers; the editor
// accepts them into the current issue (or declines), and opens the next issue when one is full.
// A paper can appear in more than one journal. The tables are in supabase/migrations/20261203000000_academy.sql.

export type Journal = {
  id: string;
  slug: string; // /j/<slug>
  name: string;
  about: string;
  field: string;
  editorId: string;
  editorName: string;
  currentIssue: number; // the issue accepted papers go into
  createdAt: number;
};
export type JournalPaper = {
  journalId: string;
  paperId: string;
  status: "submitted" | "accepted" | "declined";
  issue: number | null; // which issue it's in, once accepted
  submittedBy: string;
  submittedAt: number;
  decidedAt: number | null;
};
export const JOURNAL_LIMITS = { name: 80, about: 600, perEditor: 3 };

const J = "id, slug, name, about, field, editor_id, editor_name, current_issue, created_at";
const P = "journal_id, publication_id, status, issue, submitted_by, submitted_at, decided_at";
type Row = Record<string, unknown>;
const toJournal = (r: Row): Journal => ({
  id: String(r.id),
  slug: String(r.slug),
  name: String(r.name ?? ""),
  about: String(r.about ?? ""),
  field: String(r.field ?? "Other"),
  editorId: String(r.editor_id),
  editorName: String(r.editor_name ?? ""),
  currentIssue: Number(r.current_issue) || 1,
  createdAt: Date.parse(String(r.created_at)),
});
const toPaper = (r: Row): JournalPaper => ({
  journalId: String(r.journal_id),
  paperId: String(r.publication_id),
  status: r.status === "accepted" || r.status === "declined" ? r.status : "submitted",
  issue: r.issue === null || r.issue === undefined ? null : Number(r.issue),
  submittedBy: String(r.submitted_by),
  submittedAt: Date.parse(String(r.submitted_at)),
  decidedAt: r.decided_at ? Date.parse(String(r.decided_at)) : null,
});
const off = (error: { code?: string; message?: string } | null) => (noTable(error) ? (rememberMissing("journals"), true) : false);

// "The Journal of Bad Ideas" → "the-journal-of-bad-ideas".
export const journalSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
// Which volume a year falls in: the founding year is volume 1.
export const volumeOf = (journal: Journal, at: number) => Math.max(1, new Date(at).getFullYear() - new Date(journal.createdAt).getFullYear() + 1);

// Every journal, newest first. null: journals aren't set up yet.
export async function listJournals(): Promise<Journal[] | null> {
  if (knownMissing("journals")) return null;
  const { data, error } = await createClient().from("journals").select(J).order("created_at", { ascending: false }).limit(200);
  if (off(error)) return null;
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toJournal);
}
export async function getJournal(slug: string): Promise<Journal | null> {
  if (knownMissing("journals")) return null;
  const { data, error } = await createClient().from("journals").select(J).eq("slug", slug).maybeSingle();
  if (off(error)) return null;
  if (error) throw error;
  return data ? toJournal(data as Row) : null;
}
export async function journalsEditedBy(userId: string): Promise<Journal[]> {
  if (knownMissing("journals")) return [];
  const { data, error } = await createClient().from("journals").select(J).eq("editor_id", userId).order("created_at", { ascending: true });
  if (error) return off(error), [];
  return ((data ?? []) as Row[]).map(toJournal);
}

export async function foundJournal(name: string, about: string, field: string): Promise<Journal> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error("Sign in to found a journal.");
  const title = name.replace(/\s+/g, " ").trim();
  const slug = journalSlug(title);
  if (title.length < 3 || slug.length < 3) throw new Error("Give it a name of at least three letters.");
  const editorName = (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous";
  const { data, error } = await supabase
    .from("journals")
    .insert({ slug, name: title.slice(0, JOURNAL_LIMITS.name), about: about.trim().slice(0, JOURNAL_LIMITS.about), field, editor_name: editorName.slice(0, 80) })
    .select(J)
    .single();
  if (error?.code === "23505") throw new Error("There's already a journal by that name.");
  if (error && /row-level security/i.test(error.message ?? "")) throw new Error(`One editor can run ${JOURNAL_LIMITS.perEditor} journals at most.`);
  if (noTable(error)) throw new Error("Journals aren't set up on this site yet.");
  if (error || !data) throw error ?? new Error("The journal couldn't be founded.");
  return toJournal(data as Row);
}
// The editor's own changes: what it's about, or opening the next issue.
export async function updateJournal(id: string, change: { about?: string; currentIssue?: number }): Promise<Journal> {
  const row: Row = {};
  if (change.about !== undefined) row.about = change.about.trim().slice(0, JOURNAL_LIMITS.about);
  if (change.currentIssue !== undefined) row.current_issue = change.currentIssue;
  const { data, error } = await createClient().from("journals").update(row).eq("id", id).select(J).single();
  if (error || !data) throw error ?? new Error("That couldn't be saved.");
  return toJournal(data as Row);
}

// A journal's papers. Everyone sees the accepted ones; you also see your own submissions, and the editor sees them all.
export async function listJournalPapers(journalId: string): Promise<JournalPaper[]> {
  const { data, error } = await createClient().from("journal_papers").select(P).eq("journal_id", journalId).order("submitted_at", { ascending: false }).limit(500);
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toPaper);
}
// How many papers each journal has accepted: { journalId: count }.
export async function acceptedCounts(): Promise<Record<string, number>> {
  const { data, error } = await createClient().from("journal_papers").select("journal_id").eq("status", "accepted").limit(2000);
  if (error) return {};
  const counts: Record<string, number> = {};
  for (const r of data ?? []) counts[r.journal_id] = (counts[r.journal_id] ?? 0) + 1;
  return counts;
}
// Every accepted paper, in every journal (for the map of everything).
export async function listAcceptedPapers(): Promise<JournalPaper[]> {
  if (knownMissing("journals")) return [];
  const { data, error } = await createClient().from("journal_papers").select(P).eq("status", "accepted").limit(3000);
  if (error) return off(error), [];
  return ((data ?? []) as Row[]).map(toPaper);
}
// The journals a paper has been accepted into.
export async function journalsOfPaper(paperId: string): Promise<{ journal: Journal; issue: number; decidedAt: number }[]> {
  if (knownMissing("journals")) return [];
  const supabase = createClient();
  const { data, error } = await supabase.from("journal_papers").select(P).eq("publication_id", paperId).eq("status", "accepted");
  if (error) return off(error), [];
  const rows = ((data ?? []) as Row[]).map(toPaper);
  if (rows.length === 0) return [];
  const { data: found } = await supabase.from("journals").select(J).in("id", rows.map((r) => r.journalId));
  const journals = new Map(((found ?? []) as Row[]).map((r) => [String(r.id), toJournal(r)]));
  return rows.flatMap((r) => (journals.has(r.journalId) ? [{ journal: journals.get(r.journalId) as Journal, issue: r.issue ?? 1, decidedAt: r.decidedAt ?? r.submittedAt }] : []));
}

export async function submitToJournal(journalId: string, paperId: string): Promise<JournalPaper> {
  const { data, error } = await createClient().from("journal_papers").insert({ journal_id: journalId, publication_id: paperId }).select(P).single();
  if (error?.code === "23505") throw new Error("That paper has already been submitted here.");
  if (error || !data) throw error ?? new Error("The submission didn't go through.");
  return toPaper(data as Row);
}
// The editor's decision. Accepting puts the paper in the given issue.
export async function decideSubmission(journalId: string, paperId: string, accept: boolean, issue: number): Promise<JournalPaper> {
  const { data, error } = await createClient()
    .from("journal_papers")
    .update({ status: accept ? "accepted" : "declined", issue: accept ? issue : null, decided_at: new Date().toISOString() })
    .eq("journal_id", journalId)
    .eq("publication_id", paperId)
    .select(P)
    .single();
  if (error || !data) throw error ?? new Error("That couldn't be saved.");
  if (accept) sendPulse("journal", journalId);
  return toPaper(data as Row);
}
// Take a paper out: the author withdrawing it, or the editor removing it.
export async function removeFromJournal(journalId: string, paperId: string): Promise<void> {
  const { error } = await createClient().from("journal_papers").delete().eq("journal_id", journalId).eq("publication_id", paperId);
  if (error) throw error;
}
