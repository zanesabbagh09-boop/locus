// A paper's family: what it stands on (the papers it cites, the problems it settled), generation by
// generation, and what grew from it (the papers that cite it, the ideas that build on it).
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
  const citedBy = new Map<string, string[]>();
  for (const [from, list] of Object.entries(data.cites)) for (const to of list) citedBy.set(to, [...(citedBy.get(to) ?? []), from]);
  const ideaOf = new Map(data.ideas.map((i) => [i.id, i]));
  const posed = new Map(data.problems.map((p) => [p.ideaId, p]));
  const paperKin = (p: Paper): Kin => ({ key: `paper:${p.id}`, kind: "paper", title: p.title || "Untitled", by: p.authorName, field: p.field, date: p.publishedAt, href: `/p/${p.slug}`, tag: "a paper" });
  const seen = new Set([`paper:${me.id}`]);
  const lines: FamilyTree["lines"] = [];
  let more = 0;
  const grow = (direction: "up" | "down") => {
    const rows: Kin[][] = [];
    let level: Paper[] = [me];
    for (let generation = 0; generation < reach && level.length > 0; generation++) {
      const row: Kin[] = [];
      const next: Paper[] = [];
      const add = (kin: Kin, other: Paper, paper?: Paper) => {
        lines.push(direction === "up" ? { from: kin.key, to: `paper:${other.id}` } : { from: `paper:${other.id}`, to: kin.key });
        if (seen.has(kin.key)) return;
        seen.add(kin.key);
        if (row.length >= wide) return void more++;
        row.push(kin);
        if (paper) next.push(paper);
      };
      for (const at of level) {
        if (direction === "up") {
          for (const cited of data.cites[at.slug] ?? []) {
            const parent = bySlug.get(cited);
            if (parent) add(paperKin(parent), at, parent);
          }
          // a problem it settled is the question it answers
          for (const problem of data.problems) {
            const idea = ideaOf.get(problem.ideaId);
            if (problem.solvedBy === at.id && problem.status !== "open" && idea) add({ key: `problem:${problem.no}`, kind: "problem", title: idea.body, by: idea.authorName, field: idea.field, date: problem.posedAt, href: `/problems#problem-${problem.no}`, tag: `problem ${problem.no} · ${problem.status}` }, at);
          }
        } else {
          for (const citing of citedBy.get(at.slug) ?? []) {
            const child = bySlug.get(citing);
            if (child) add(paperKin(child), at, child);
          }
          for (const idea of data.ideas) {
            if (idea.buildsOn !== at.id) continue;
            const problem = posed.get(idea.id);
            add({ key: `idea:${idea.id}`, kind: "idea", title: idea.body, by: idea.authorName, field: idea.field, date: idea.createdAt, href: problem ? `/problems#problem-${problem.no}` : `/#post-${idea.id}`, tag: problem ? `problem ${problem.no} · ${problem.status}` : idea.body.trim().endsWith("?") ? "a question" : "an idea" }, at);
          }
        }
      }
      if (row.length === 0) break;
      rows.push(row);
      level = next;
    }
    return rows;
  };
  const [up, down] = [grow("up"), grow("down")];
  const shown = new Set([`paper:${me.id}`, ...[...up, ...down].flat().map((k) => k.key)]);
  return { self: paperKin(me), up, down, lines: lines.filter((l) => shown.has(l.from) && shown.has(l.to)), more };
}
