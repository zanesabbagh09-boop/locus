import { createClient } from "@/lib/supabase/client";
import { noFunction } from "@/lib/supabase/missing";

// Authors that Discover, a field's page and \locus's signed-out sample leave out: those who asked not to be shown there,
// and accounts being deleted.
// Empty when the database doesn't know yet. Works on the server too (lib/locus/data.ts).
export async function hiddenAuthors(): Promise<Set<string>> {
  const { data, error } = await createClient().rpc("hidden_authors");
  if (error) {
    if (!noFunction(error)) console.warn("hidden_authors:", error.message);
    return new Set();
  }
  return new Set(((data ?? []) as unknown[]).map((r) => (typeof r === "string" ? r : String((r as Record<string, unknown>).hidden_authors ?? ""))).filter(Boolean));
}
