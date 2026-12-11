// A paper's number: "locus, no. 143". Papers are numbered in the order they were first published.
// With the serial_no column (section 5 of supabase/migrations/20261202000000_rooms.sql, run once in Supabase's SQL editor) a number
// is permanent: it never changes and is never reused. Until then it's the paper's place in the order of
// publication, which is the same number unless an earlier paper has since been unpublished.
import { createClient } from "@/lib/supabase/client";
import { knownMissing, rememberMissing } from "@/lib/supabase/missing";

export async function paperNumber(p: { id: string; publishedAt: number }): Promise<number | null> {
  const supabase = createClient();
  if (!knownMissing("serial_no")) {
    const exact = await supabase.from("publications").select("serial_no").eq("id", p.id).maybeSingle();
    const stored = Number((exact.data as { serial_no?: unknown } | null)?.serial_no);
    if (!exact.error && Number.isFinite(stored) && stored > 0) return stored;
    if (exact.error) rememberMissing("serial_no"); // no such column yet: count instead, and don't ask again in this tab
  }
  const { count, error } = await supabase.from("publications").select("id", { count: "exact", head: true }).lte("published_at", new Date(p.publishedAt).toISOString());
  return error || !count ? null : count;
}
