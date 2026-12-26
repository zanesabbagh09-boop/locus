import { FIELDS } from "@/lib/fields";
import { ideaOfRef } from "@/lib/ideas/sparks";
import { countIdeasBuildingOn, getIdeasByIds, listIdeasBuildingOn, type Idea } from "@/lib/ideas";
import { citesOf, countCitedBy, listCitedBy, listPublicationsBy, listPublicationsBySlugs, listPublicationsInField, type PublicationSummary } from "@/lib/publications";

// What links to a paper and what it links to (its page's "what links here"), read the way a page of any size can
// afford: how many there are of each (counted by the database), and the first few rows of each. A paper cited
// a hundred thousand times costs the same three small reads as one cited twice.
export const LINKS_SHOWN = 5; // rows of each kind on the paper's page; the rest are on its family tree
const CITED = 60;

export type PaperLinks = {
  cites: PublicationSummary[]; // papers here that it cites, oldest first
  citesCount: number;
  onIdeas: Idea[]; // the questions and ideas here that it answers or builds on
  cited: PublicationSummary[]; // all of those (the first sixty), for the previews over the numbers in its text
  citedBy: PublicationSummary[]; // papers here that cite it, newest first
  citedByCount: number;
  ideas: Idea[]; // ideas that build on it, newest first
  ideasCount: number;
};
export const NO_LINKS: PaperLinks = { cites: [], citesCount: 0, onIdeas: [], cited: [], citedBy: [], citedByCount: 0, ideas: [], ideasCount: 0 };

export async function paperLinks(p: { id: string; slug: string }): Promise<PaperLinks> {
  const quiet = <T,>(ask: Promise<T>, otherwise: T) => ask.catch(() => otherwise); // (one read failing leaves the others standing)
  const [cited, citedBy, citedByCount, ideas, ideasCount] = await Promise.all([
    quiet(
      citesOf([p.slug]).then((all) => {
        const slugs = (all[p.slug] ?? []).filter((s) => s !== p.slug && !ideaOfRef(s));
        const posts = (all[p.slug] ?? []).flatMap((s) => ideaOfRef(s) ?? []);
        return Promise.all([listPublicationsBySlugs(slugs.slice(0, CITED)), getIdeasByIds(posts.slice(0, LINKS_SHOWN)).catch(() => [])]).then(([found, posted]) => ({ found, posted, asked: slugs.length }));
      }),
      { found: [] as PublicationSummary[], posted: [] as Idea[], asked: 0 },
    ),
    quiet(listCitedBy(p.slug, LINKS_SHOWN), []),
    quiet(countCitedBy(p.slug), null),
    quiet(listIdeasBuildingOn([p.id], LINKS_SHOWN), []),
    quiet(countIdeasBuildingOn(p.id), null),
  ]);
  // (a cited paper that's since been taken down isn't counted: if every slug was asked for, what came back is the count)
  const citesCount = cited.asked <= CITED ? cited.found.length : cited.asked;
  return {
    cites: [...cited.found].sort((a, b) => a.publishedAt - b.publishedAt).slice(-LINKS_SHOWN),
    citesCount,
    onIdeas: cited.posted,
    cited: cited.found,
    citedBy,
    citedByCount: Math.max(citedByCount ?? 0, citedBy.length),
    ideas,
    ideasCount: Math.max(ideasCount ?? 0, ideas.length),
  };
}

// Where to go when the paper's been read: the paper before it in its field (the reading order of a field's page),
// and a few more by its author and in its field.
export type PaperNext = { next: PublicationSummary | null; byAuthor: PublicationSummary[]; inField: PublicationSummary[] };
export const NO_NEXT: PaperNext = { next: null, byAuthor: [], inField: [] };
export const MORE_SHOWN = 3;

export async function paperNext(p: { id: string; authorId: string; field: string; publishedAt: number }): Promise<PaperNext> {
  const [mine, field] = await Promise.all([
    listPublicationsBy(p.authorId, MORE_SHOWN + 2).catch(() => []),
    listPublicationsInField(p.field, FIELDS, undefined, MORE_SHOWN * 2 + 2).catch(() => []),
  ]);
  const byAuthor = mine.filter((x) => x.id !== p.id);
  const others = field.filter((x) => x.id !== p.id);
  const next = others.find((x) => x.publishedAt < p.publishedAt) ?? others[0] ?? byAuthor[0] ?? null;
  // (the lists under it don't repeat it)
  const rest = (list: PublicationSummary[]) => list.filter((x) => x.id !== next?.id).slice(0, MORE_SHOWN);
  return { next, byAuthor: rest(byAuthor), inField: rest(others.filter((x) => x.authorId !== p.authorId)) };
}
