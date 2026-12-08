import { atom, listRecentPapers } from "@/lib/feed";

// Every new paper, as an Atom feed.
export async function GET() {
  const papers = await listRecentPapers().catch(() => []);
  return atom(papers, "locus", "/feed.xml");
}
