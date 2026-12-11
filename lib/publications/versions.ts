import { createClient } from "@/lib/supabase/client";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// Versions. Every time a paper is published or updated, that state is kept: its PDF (a frozen copy), its
// source, and one line from the author on what changed. Readers can open any earlier version and see exactly
// what changed in the source between two of them. The table is in supabase/migrations/20261203000000_academy.sql.
// A paper first published before versions were kept starts its history at v2 (its v1 wasn't kept).

export type PaperVersion = { version: number; note: string; title: string; pdfUrl: string; createdAt: number };
export const VERSION_NOTE_MAX = 300;

// A paper's versions, oldest first. Empty when it has none on record (or versions aren't set up).
export async function listVersions(paperId: string): Promise<PaperVersion[]> {
  if (knownMissing("publication_versions")) return [];
  const supabase = createClient();
  const { data, error } = await supabase.from("publication_versions").select("version, note, title, pdf_path, created_at").eq("publication_id", paperId).order("version", { ascending: true }).limit(200);
  if (error) return noTable(error) ? (rememberMissing("publication_versions"), []) : [];
  return (data ?? []).map((r) => ({
    version: Number(r.version),
    note: String(r.note ?? ""),
    title: String(r.title ?? ""),
    pdfUrl: supabase.storage.from("publications").getPublicUrl(String(r.pdf_path)).data.publicUrl,
    createdAt: Date.parse(String(r.created_at)),
  }));
}
// The source of two versions (to compare them).
export async function versionSources(paperId: string, versions: number[]): Promise<Record<number, string>> {
  const { data, error } = await createClient().from("publication_versions").select("version, source").eq("publication_id", paperId).in("version", versions);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [Number(r.version), String(r.source ?? "")]));
}

// Called by publishDocument once the paper is saved: keep this state as the next version. Never throws:
// a paper still publishes if its history can't be written.
export async function recordVersion(paper: { id: string; title: string; source: string }, userId: string, pdf: Blob, note: string, isUpdate: boolean): Promise<void> {
  if (knownMissing("publication_versions")) return;
  try {
    const supabase = createClient();
    const { data: last, error } = await supabase.from("publication_versions").select("version").eq("publication_id", paper.id).order("version", { ascending: false }).limit(1);
    if (error) return void (noTable(error) && rememberMissing("publication_versions"));
    const version = last?.[0] ? Number(last[0].version) + 1 : isUpdate ? 2 : 1;
    const path = `${userId}/${paper.id}.v${version}.pdf`;
    const upload = await supabase.storage.from("publications").upload(path, pdf, { upsert: true, contentType: "application/pdf" });
    if (upload.error) return;
    await supabase.from("publication_versions").insert({ publication_id: paper.id, version, title: paper.title, note: note.trim().slice(0, VERSION_NOTE_MAX), pdf_path: path, source: paper.source });
  } catch {
    // best effort
  }
}

// What changed between two texts, line by line: "same", "gone" (only in the old one) or "new" (only in the new one).
export type DiffLine = { kind: "same" | "gone" | "new"; text: string };
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  // Trim what's the same at both ends, then the classic longest-common-subsequence table on the middle.
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail);
  const y = b.slice(head, b.length - tail);
  const out: DiffLine[] = a.slice(0, head).map((text) => ({ kind: "same", text }));
  if (x.length * y.length > 4_000_000) {
    out.push(...x.map((text): DiffLine => ({ kind: "gone", text })), ...y.map((text): DiffLine => ({ kind: "new", text }))); // too big to line up: all out, all in
  } else {
    const width = y.length + 1;
    const table = new Uint32Array((x.length + 1) * width);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) table[i * width + j] = x[i] === y[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    let i = 0;
    let j = 0;
    while (i < x.length && j < y.length) {
      if (x[i] === y[j]) {
        out.push({ kind: "same", text: x[i++] });
        j++;
      } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) out.push({ kind: "gone", text: x[i++] });
      else out.push({ kind: "new", text: y[j++] });
    }
    while (i < x.length) out.push({ kind: "gone", text: x[i++] });
    while (j < y.length) out.push({ kind: "new", text: y[j++] });
  }
  out.push(...a.slice(a.length - tail).map((text): DiffLine => ({ kind: "same", text })));
  return out;
}
