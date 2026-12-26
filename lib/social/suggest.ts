// Writers worth following: the people behind the newest papers. Those who write in your fields come first, then whoever
// has published most. Never you, anyone you already follow, have muted or blocked, or who asked not to be shown on Discover.
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { loadMuted } from "@/lib/settings/people";
import { hiddenAuthors } from "@/lib/settings/hidden";
import { myFollowees } from "@/lib/social/follow";

export type Writer = { id: string; name: string; fields: string[]; papers: number; newest: PublicationSummary };

export async function suggestWriters(me: string | null, yours: string[], most = 3): Promise<Writer[]> {
  const nobody = new Set<string>();
  // (a page of the newest from each field you picked too: a quiet field may have nothing among the newest of all)
  const [pages, followed, muted, hidden] = await Promise.all([
    Promise.all([listPublications(), ...yours.slice(0, 4).map((f) => listPublications(f).catch(() => []))]),
    me ? myFollowees(me).catch(() => nobody) : nobody,
    loadMuted().catch(() => null),
    hiddenAuthors().catch(() => nobody),
  ]);
  const papers = [...new Map(pages.flat().map((p) => [p.id, p])).values()].sort((a, b) => b.publishedAt - a.publishedAt);
  const out = new Set([...hidden, ...followed, ...(muted?.muted.blocked ?? []), ...(muted?.muted.accounts ?? []).map((a) => a.accountId), ...(me ? [me] : [])]);
  const writers = new Map<string, Writer>();
  for (const p of papers) {
    if (out.has(p.authorId)) continue;
    const w = writers.get(p.authorId);
    if (!w) writers.set(p.authorId, { id: p.authorId, name: p.authorName, fields: [p.field], papers: 1, newest: p });
    else {
      w.papers++;
      if (!w.fields.includes(p.field)) w.fields.push(p.field);
    }
  }
  const mine = (w: Writer) => w.fields.filter((f) => yours.includes(f)).length;
  return [...writers.values()].sort((a, b) => mine(b) - mine(a) || b.papers - a.papers || b.newest.publishedAt - a.newest.publishedAt).slice(0, most);
}
