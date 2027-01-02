// A paper's idea tree: what it stands on (the papers it cites, the questions it answers), generation by generation,
// and what grew from it (the papers that cite it, the ideas that build on it, and what was built on those).
import { ideaOfRef, isQuestion, postRef } from "@/lib/ideas/sparks";
import type { LocusData } from "./data";

export type Kin = { key: string; kind: "paper" | "idea" | "problem"; title: string; by: string; field: string; date: number; href: string; tag: string };
export type FamilyTree = {
  self: Kin;
  up: Kin[][]; // ancestors: up[0] is what it stands on directly
  down: Kin[][]; // descendants: down[0] is what grew from it directly
  lines: { from: string; to: string }[]; // from the older to the newer
  more: number; // relatives left out to keep the rows readable
};

export function familyTree(data: LocusData, slug: string, reach = 3, wide = 6): FamilyTree | null {
  const bySlug = new Map(data.papers.map((p) => [p.slug, p]));
  const me = bySlug.get(slug);
  if (!me) return null;
  type Paper = (typeof data.papers)[number];
  type Idea = (typeof data.ideas)[number];
  type Node = { kin: Kin; paper?: Paper; idea?: Idea };
  const citedBy = new Map<string, string[]>(); // by slug, or by "post-<id>" for an idea
  for (const [from, list] of Object.entries(data.cites)) for (const to of list) citedBy.set(to, [...(citedBy.get(to) ?? []), from]);
  const paperOf = new Map(data.papers.map((p) => [p.id, p]));
  const ideaOf = new Map(data.ideas.map((i) => [i.id, i]));
  const posed = new Map(data.problems.map((p) => [p.ideaId, p]));
  const paperKin = (p: Paper): Kin => ({ key: `paper:${p.id}`, kind: "paper", title: p.title || "Untitled", by: p.authorName, field: p.field, date: p.publishedAt, href: `/p/${p.slug}`, tag: "a paper" });
  const ofPaper = (paper?: Paper): Node[] => (paper ? [{ kin: paperKin(paper), paper }] : []);
  const ofIdea = (idea?: Idea): Node[] => {
    if (!idea) return [];
    const problem = posed.get(idea.id);
    return [{ idea, kin: { key: `idea:${idea.id}`, kind: "idea", title: idea.body, by: idea.authorName, field: idea.field, date: idea.createdAt, href: problem ? `/problems#problem-${problem.no}` : `/discover#post-${idea.id}`, tag: problem ? `problem ${problem.no}, ${problem.status}` : isQuestion(idea.body) ? "a question" : "an idea" } }];
  };
  const parents = ({ paper, idea }: Node): Node[] => {
    if (idea) return idea.buildsOn ? ofPaper(paperOf.get(idea.buildsOn)) : ofIdea(ideaOf.get(idea.buildsOnIdea ?? ""));
    if (!paper) return [];
    return [
      ...(data.cites[paper.slug] ?? []).flatMap((ref) => (ideaOfRef(ref) ? ofIdea(ideaOf.get(ideaOfRef(ref)!)) : ofPaper(bySlug.get(ref)))),
      // a problem it settled is the question it answers
      ...data.problems.flatMap((problem): Node[] => {
        const asked = ideaOf.get(problem.ideaId);
        return problem.solvedBy === paper.id && problem.status !== "open" && asked ? [{ kin: { key: `problem:${problem.no}`, kind: "problem", title: asked.body, by: asked.authorName, field: asked.field, date: problem.posedAt, href: `/problems#problem-${problem.no}`, tag: `problem ${problem.no}, ${problem.status}` } }] : [];
      }),
    ];
  };
  const children = ({ paper, idea }: Node): Node[] => {
    const cited = paper ? paper.slug : idea ? postRef(idea.id) : "";
    return [...(citedBy.get(cited) ?? []).flatMap((slug) => ofPaper(bySlug.get(slug))), ...data.ideas.filter((i) => (paper ? i.buildsOn === paper.id : idea ? i.buildsOnIdea === idea.id : false)).flatMap((i) => ofIdea(i))];
  };
  const seen = new Set([`paper:${me.id}`]);
  const lines: FamilyTree["lines"] = [];
  let more = 0;
  const grow = (direction: "up" | "down") => {
    const rows: Kin[][] = [];
    let level: Node[] = ofPaper(me);
    for (let generation = 0; generation < reach && level.length > 0; generation++) {
      const row: Node[] = [];
      for (const at of level)
        for (const one of direction === "up" ? parents(at) : children(at)) {
          lines.push(direction === "up" ? { from: one.kin.key, to: at.kin.key } : { from: at.kin.key, to: one.kin.key });
          if (seen.has(one.kin.key)) continue;
          seen.add(one.kin.key);
          if (row.length >= wide) more++;
          else row.push(one);
        }
      if (row.length === 0) break;
      rows.push(row.map((one) => one.kin));
      level = row;
    }
    return rows;
  };
  const [up, down] = [grow("up"), grow("down")];
  const shown = new Set([`paper:${me.id}`, ...[...up, ...down].flat().map((k) => k.key)]);
  return { self: paperKin(me), up, down, lines: lines.filter((l) => shown.has(l.from) && shown.has(l.to)), more };
}
