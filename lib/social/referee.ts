import { createClient } from "@/lib/supabase/client";
import { nameToSign } from "@/lib/profile/name";
import { sendPulse } from "@/lib/social/pulse";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";
import { signedInTo } from "@/lib/wrong";

// Referee reports: a reader's formal review of a paper. A summary of what it claims, the concerns, and a
// verdict; signed, one per referee per paper, never by the paper's own author. The author can reply once
// under each. The table (and the rule that an author can only touch the reply) is in supabase/migrations/20261203000000_academy.sql.

export type Verdict = "accept" | "minor" | "major" | "reject";
export const VERDICTS: Record<Verdict, { label: string; color: string }> = {
  accept: { label: "accept", color: "#859900" },
  minor: { label: "minor revision", color: "#b58900" },
  major: { label: "major revision", color: "#cb4b16" },
  reject: { label: "reject", color: "#dc322f" },
};
export const REPORT_LIMITS = { summaryMin: 20, summary: 1500, concerns: 3000, reply: 2000 };

export type RefereeReport = {
  id: string;
  paperId: string;
  refereeId: string;
  refereeName: string;
  verdict: Verdict;
  summary: string; // text with $math$
  concerns: string;
  reply: string | null; // the author's answer
  repliedAt: number | null;
  createdAt: number;
};

const COLUMNS = "id, publication_id, referee_id, referee_name, verdict, summary, concerns, reply, replied_at, created_at";
type Row = Record<string, unknown>;
const toReport = (r: Row): RefereeReport => ({
  id: String(r.id),
  paperId: String(r.publication_id),
  refereeId: String(r.referee_id),
  refereeName: String(r.referee_name ?? ""),
  verdict: (["accept", "minor", "major", "reject"] as const).find((v) => v === r.verdict) ?? "minor",
  summary: String(r.summary ?? ""),
  concerns: String(r.concerns ?? ""),
  reply: typeof r.reply === "string" && r.reply ? r.reply : null,
  repliedAt: r.replied_at ? Date.parse(String(r.replied_at)) : null,
  createdAt: Date.parse(String(r.created_at)),
});

// A paper's reports, in the order they came in ("Referee 1", "Referee 2"…). null: not set up yet.
export async function listReports(paperId: string): Promise<RefereeReport[] | null> {
  if (knownMissing("referee_reports")) return null;
  const { data, error } = await createClient().from("referee_reports").select(COLUMNS).eq("publication_id", paperId).order("created_at", { ascending: true }).limit(50);
  if (noTable(error)) return rememberMissing("referee_reports"), null;
  if (error) throw error;
  return ((data ?? []) as Row[]).map(toReport);
}
// Every report: which paper, who, the verdict, when.
export async function listAllReports(): Promise<{ paperId: string; refereeId: string; refereeName: string; verdict: Verdict; createdAt: number }[]> {
  if (knownMissing("referee_reports")) return [];
  const { data, error } = await createClient().from("referee_reports").select("publication_id, referee_id, referee_name, verdict, created_at").limit(3000);
  if (error) return noTable(error) ? (rememberMissing("referee_reports"), []) : [];
  return ((data ?? []) as Row[]).map((r) => ({ paperId: String(r.publication_id), refereeId: String(r.referee_id), refereeName: String(r.referee_name ?? ""), verdict: (["accept", "minor", "major", "reject"] as const).find((v) => v === r.verdict) ?? "minor", createdAt: Date.parse(String(r.created_at)) }));
}
// How many reports someone has written.
export async function countReportsBy(userId: string): Promise<number> {
  if (knownMissing("referee_reports")) return 0;
  const { count, error } = await createClient().from("referee_reports").select("id", { count: "exact", head: true }).eq("referee_id", userId);
  if (error) return noTable(error) ? (rememberMissing("referee_reports"), 0) : 0;
  return count ?? 0;
}

export async function fileReport(paperId: string, verdict: Verdict, summary: string, concerns: string): Promise<RefereeReport> {
  const supabase = createClient();
  await signedInTo("referee a paper");
  const text = summary.trim();
  if (text.length < REPORT_LIMITS.summaryMin) throw new Error("Say what the paper claims, in a sentence or two at least.");
  const refereeName = await nameToSign();
  const { data, error } = await supabase
    .from("referee_reports")
    .insert({ publication_id: paperId, referee_name: refereeName.slice(0, 80), verdict, summary: text.slice(0, REPORT_LIMITS.summary), concerns: concerns.trim().slice(0, REPORT_LIMITS.concerns) })
    .select(COLUMNS)
    .single();
  if (error?.code === "23505") throw new Error("You've already refereed this paper.");
  if (error && /row-level security/i.test(error.message ?? "")) throw new Error("You can't referee this paper.");
  if (error || !data) throw error ?? new Error("The report couldn't be filed.");
  sendPulse("report", paperId);
  return toReport(data as Row);
}
// The referee changes their report: until the author has answered it (after that, what was answered stays).
export async function changeReport(id: string, verdict: Verdict, summary: string, concerns: string): Promise<RefereeReport> {
  const text = summary.trim();
  if (text.length < REPORT_LIMITS.summaryMin) throw new Error("Say what the paper claims, in a sentence or two at least.");
  const { data, error } = await createClient()
    .from("referee_reports")
    .update({ verdict, summary: text.slice(0, REPORT_LIMITS.summary), concerns: concerns.trim().slice(0, REPORT_LIMITS.concerns) })
    .eq("id", id)
    .is("reply", null)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The author has answered this report, so it stays as it is.");
  return toReport(data as Row);
}
// The author's reply under a report (the database lets an author change nothing else).
export async function replyToReport(id: string, reply: string): Promise<RefereeReport> {
  const { data, error } = await createClient().from("referee_reports").update({ reply: reply.trim().slice(0, REPORT_LIMITS.reply) }).eq("id", id).select(COLUMNS).single();
  if (error || !data) throw error ?? new Error("The reply couldn't be saved.");
  return toReport(data as Row);
}
export async function withdrawReport(id: string): Promise<void> {
  const { error } = await createClient().from("referee_reports").delete().eq("id", id);
  if (error) throw error;
}
