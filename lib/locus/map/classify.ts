// Which field a topic is, and so its colors. First by the field tags of the papers in it (weighted by how much of each
// paper is about it); then, when tags are missing or mixed, by the words it's made of.
import type { Concept, Topic } from "./topics.ts";

export const FIELD_NAMES = ["Mathematics", "Physics", "Computer Science", "Economics", "Biology", "Psychology", "Philosophy", "Other"] as const;
export type FieldName = (typeof FIELD_NAMES)[number];

// The words that say a field, when its tags don't.
const HINTS: Record<FieldName, string[]> = {
  Psychology: "reliability validity factor latent item scale iq test psychometric trait measurement construct anxiety memory cognitive behavior behaviour personality intelligence respondent survey questionnaire perception attention emotion".split(" "),
  Mathematics: "theorem proof lemma function convergence series polynomial integral derivative fixed manifold group ring prime equation bound sequence matrix algebra topology recurrence".split(" "),
  Physics: "field charge energy quantum particle wave magnetic electric force mass momentum relativity photon spin oscillator potential gravity thermodynamic entropy".split(" "),
  "Computer Science": "algorithm graph network neural program compiler type complexity distributed consensus protocol learning data software database query".split(" "),
  Economics: "market price demand supply equilibrium elasticity monetary policy firm wage labor labour inflation interest consumer trade tax".split(" "),
  Biology: "gene protein dna rna cell genome evolution species selection expression enzyme replication organism mutation neuron population".split(" "),
  Philosophy: "free will moral knowledge belief identity argument premise realism responsibility justification ethic consciousness reason explanation".split(" "),
  Other: [],
};

function hintScores(list: Concept[]): Record<FieldName, number> {
  const out = Object.fromEntries(FIELD_NAMES.map((f) => [f, 0])) as Record<FieldName, number>;
  for (const c of list) for (const f of FIELD_NAMES) if (c.term.split(" ").some((w) => HINTS[f].includes(w))) out[f] += c.score;
  return out;
}

// A topic's field: the tags of its papers, if one has 60% of it; else (no tags, or mixed) the words it's made of;
// else its biggest tag.
export function fieldOf(topic: Topic, concepts: Concept[], tags: (string | null)[]): FieldName {
  const vote = new Map<FieldName, number>();
  let sum = 0;
  for (const d of topic.docs) {
    const tag = tags[d.doc];
    const f = (FIELD_NAMES as readonly string[]).includes(tag ?? "") ? (tag as FieldName) : null;
    if (!f) continue;
    vote.set(f, (vote.get(f) ?? 0) + d.share);
    sum += d.share;
  }
  const ranked = [...vote.entries()].sort((a, b) => b[1] - a[1] || FIELD_NAMES.indexOf(a[0]) - FIELD_NAMES.indexOf(b[0]));
  if (ranked.length && ranked[0][1] >= 0.6 * sum) return ranked[0][0];
  const hints = hintScores(topic.concepts.map((i) => concepts[i]));
  const best = FIELD_NAMES.filter((f) => f !== "Other").sort((a, b) => hints[b] - hints[a] || FIELD_NAMES.indexOf(a) - FIELD_NAMES.indexOf(b))[0];
  if (hints[best] > 0) return best;
  return ranked[0]?.[0] ?? "Other";
}
