// One statement from inside a paper, for its card (the page and the share image read it the same way).
import { countBuilds, getPaper, getPaperFragments } from "@/lib/publications/server";
import { isNamed, resultName } from "@/lib/publications/named";
import type { PaperPage } from "@/lib/publications";
import type { Fragment } from "@/lib/publications/fragments";

export type CardData = {
  paper: PaperPage;
  fragment: Fragment;
  n: number; // which of the paper's statements this is, from 1
  total: number;
  label: string; // "Lin's Theorem" once it has earned the name, else "Theorem" ("" for an equation)
  named: boolean;
};

export async function loadCard(slug: string, n: string): Promise<CardData | null> {
  const index = Number(n);
  if (!Number.isInteger(index) || index < 1 || index > 12) return null;
  const [paper, fragments] = await Promise.all([getPaper(slug).catch(() => null), getPaperFragments(slug)]);
  const fragment = fragments[index - 1];
  if (!paper || !fragment) return null;
  const named = fragment.kind === "theorem" && isNamed(await countBuilds(paper.id));
  const label = fragment.kind === "theorem" ? (named ? resultName(paper.authorName, fragment.env) : fragment.env) : "";
  return { paper, fragment, n: index, total: fragments.length, label, named };
}
