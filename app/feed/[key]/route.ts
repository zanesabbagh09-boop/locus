import { atom, listRecentPapers } from "@/lib/feed";
import { FIELDS } from "@/lib/fields";

// One field's papers (/feed/mathematics, /feed/computer-science) or one author's (/feed/<their id>).
const slugOf = (field: string) => field.toLowerCase().replace(/[^a-z]+/g, "-");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const field = FIELDS.find((f) => slugOf(f) === key.toLowerCase());
  if (field) return atom(await listRecentPapers({ field }).catch(() => []), `locus · ${field.toLowerCase()}`, `/feed/${slugOf(field)}`);
  if (UUID.test(key)) {
    const papers = await listRecentPapers({ authorId: key }).catch(() => []);
    return atom(papers, `locus · ${papers[0]?.authorName || "an author"}`, `/feed/${key}`);
  }
  return new Response("No such feed.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}
