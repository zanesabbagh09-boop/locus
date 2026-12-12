import { DEFAULT_METADATA } from "@/lib/documents/defaults";

// The starter's "Your Name" reached a few published papers before publishing refused it. The rows stay as they
// are; wherever a paper's author is read, a placeholder (or nothing) shows the account's public name instead.
export const isPlaceholderAuthor = (name: string | null | undefined) => {
  const n = (name ?? "").trim();
  return !n || n === DEFAULT_METADATA.author;
};

// Swap placeholder authors for their accounts' names. `lookup` answers id → display name for the ids asked
// about (one query, only when some row needs it); an account without one shows "Anonymous", as before.
export async function withAuthorNames<T extends { authorId: string; authorName: string }>(rows: T[], lookup: (ids: string[]) => Promise<Record<string, string>>): Promise<T[]> {
  const ids = [...new Set(rows.filter((r) => isPlaceholderAuthor(r.authorName) && r.authorId).map((r) => r.authorId))];
  if (ids.length === 0) return rows;
  const names = await lookup(ids).catch(() => ({}) as Record<string, string>);
  return rows.map((r) => (isPlaceholderAuthor(r.authorName) ? { ...r, authorName: names[r.authorId]?.trim() || "Anonymous" } : r));
}
