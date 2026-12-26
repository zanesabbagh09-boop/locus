import { createClient } from "@/lib/supabase/client";

export type ReportKind = "publication" | "idea" | "comment" | "margin note" | "referee report";

// Sends a report. Reporting the same item twice counts as success (the database keeps one).
// `paperId`: the paper a margin note or a referee report is on. The database takes those two kinds once
// supabase/migrations/20261226000200_editing_and_threads.sql has run; until then the paper is reported, with the
// note named in the reason.
export async function reportItem(kind: ReportKind, targetId: string, reason: string, paperId?: string): Promise<void> {
  const send = (row: { kind: string; target_id: string; reason: string }) => createClient().from("reports").insert(row);
  let { error } = await send({ kind, target_id: targetId, reason: reason.trim().slice(0, 500) });
  if (error?.code === "23514" && paperId) ({ error } = await send({ kind: "publication", target_id: paperId, reason: `[${kind} ${targetId}] ${reason.trim()}`.slice(0, 500) }));
  if (error && error.code !== "23505") throw error; // 23505 = "already exists": you already reported it
}
