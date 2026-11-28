import { createClient } from "@/lib/supabase/client";

export type ReportKind = "publication" | "idea" | "comment";

// Sends a report. Reporting the same item twice counts as success (the database keeps one).
export async function reportItem(kind: ReportKind, targetId: string, reason: string): Promise<void> {
  const { error } = await createClient()
    .from("reports")
    .insert({ kind, target_id: targetId, reason: reason.trim().slice(0, 500) });
  if (error && error.code !== "23505") throw error; // 23505 = "already exists": you already reported it
}