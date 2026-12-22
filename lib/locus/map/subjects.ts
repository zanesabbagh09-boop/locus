// From someone's writing to the subjects that stand in their world. Pure and deterministic.
//
// A paper is about the subject its words and its field tag say most clearly, from the dictionary (SUBJECTS in
// sculptures.ts), and touches any other they say nearly as clearly. What the dictionary hasn't got is a subject of
// their own: the papers of one topic (topics.ts), in one field, under the topic's name ("skill ceiling"). A paper too
// short to say anything is about its field. An idea is about what the paper it builds on is about.
//
// A subject's parts are the topics and concepts inside it: a brain's nerves, a tree's limbs. A subject in mathematics
// stands as an equation from its own papers, when one of them can be plotted.
import { evaluate } from "../../graphs/expr.ts";
import { FIELD_NAMES, fieldOf, type FieldName } from "./classify.ts";
import { plotOf, type Plot } from "./equation.ts";
import { OF_FIELD, SUBJECTS, type SculptureKey, type Subject } from "./sculptures.ts";
import type { Source } from "./sources.ts";
import { grams, tokens } from "./text.ts";
import { nameOf, type Concept, type Doc, type TopicGraph } from "./topics.ts";

export type Standing = {
  key: string; // the same subject has the same key next time (a new one is noticed by it)
  name: string;
  field: FieldName;
  is: SculptureKey;
  docs: number[]; // the documents that are mainly about it
  parts: string[]; // what's in it, strongest first
  plot: Plot | null;
};
export type Subjects = {
  list: Standing[];
  main: number[]; // per document: its subject
  touches: number[][]; // per document: other subjects it's about too
  between: number[][]; // subject × subject: how much they have in common, 0 … 1
};
const MOST = 36; // sculptures in one world, at most
const PARTS = 12;

// ---- the dictionary, read once: every word and phrase, and which subjects it says, how strongly -------------------
type Says = { subject: number; weight: number };
let read: Map<string, Says[]> | null = null;
export function dictionary(): Map<string, Says[]> {
  if (read) return read;
  read = new Map();
  SUBJECTS.forEach((s, subject) => {
    for (const raw of s.words.split(",")) {
      const words = tokens(raw.replace("?", ""));
      if (!words.length || words.includes(null)) continue; // (a word the reader drops can't be found: the tests look)
      const term = words.join(" ");
      const weight = [0, 1, 2.4, 3.2][Math.min(3, term.split(" ").length)] * (raw.includes("?") ? 0.35 : 1);
      read!.set(term, [...(read!.get(term) ?? []), { subject, weight }]);
    }
  });
  return read;
}
const tagOf = (field: string | null) => ((FIELD_NAMES as readonly string[]).includes(field ?? "") ? (field as FieldName) : null);

// What a document's words say it's about: every subject they name, the clearest first, with enough said to be sure of it.
export function saysOf(terms: Map<string, number>, field: string | null): { subject: number; score: number }[] {
  const score = new Float64Array(SUBJECTS.length);
  const sure = new Float64Array(SUBJECTS.length); // (two of its words, or a phrase of them: one word alone may mean something else)
  for (const [term, says] of dictionary()) {
    const n = terms.get(term);
    if (n)
      for (const s of says) {
        score[s.subject] += s.weight * Math.sqrt(n);
        sure[s.subject] += s.weight;
      }
  }
  // (its tag counts too; "Other" is what's left when no field fits, so it says little)
  const tag = tagOf(field);
  SUBJECTS.forEach((s, i) => (score[i] *= !tag ? 1 : tag === "Other" ? (s.field === "Other" ? 1.25 : 1) : s.field === tag ? 1.6 : 0.6));
  let length = 0;
  terms.forEach((n, t) => !t.includes(" ") && (length += n));
  const enough = Math.max(1.5, 0.1 * Math.sqrt(length));
  // (a subject outside the field its author gave it has to be said twice as clearly; so has one that's a single word)
  const doubt = (i: number) => (tag && tag !== "Other" && SUBJECTS[i].field !== tag ? 2 : 1) * (sure[i] < 1.5 && SUBJECTS[i].field !== tag ? 2 : 1);
  const list = [...score].map((v, subject) => ({ subject, score: v })).filter((s) => s.score >= enough * doubt(s.subject));
  list.sort((a, b) => b.score - a.score || a.subject - b.subject);
  // a whole field gives way to something in it that fits half as well
  if (list.length > 1 && SUBJECTS[list[0].subject].general) {
    const k = list.findIndex((s, i) => i > 0 && SUBJECTS[s.subject].field === SUBJECTS[list[0].subject].field && s.score >= 0.5 * list[0].score);
    if (k > 0) list.unshift(...list.splice(k, 1));
  }
  return list;
}

// How much there is to see in a curve or a surface: a line has nothing, a wave a lot.
function shapeOf({ node, surface, range: [lo, hi] }: Plot): number {
  const n = 48;
  const at = (i: number) => evaluate(node, lo + ((hi - lo) * i) / n, surface ? lo + ((hi - lo) * ((i * 0.618) % 1)) : 0);
  const v = Array.from({ length: n + 1 }, (_, i) => at(i)).filter(Number.isFinite);
  const [least, most] = [Math.min(...v), Math.max(...v)];
  const span = most - least;
  if (v.length < 12 || !(span > 0)) return 0;
  const [a, b] = [v[0], v[v.length - 1]];
  const bend = Math.max(...v.map((y, i) => Math.abs(y - (a + ((b - a) * i) / (v.length - 1))))) / span;
  if (surface) return 0.6 + bend;
  let turns = 0;
  for (let i = 2; i < v.length; i++) if ((v[i] - v[i - 1]) * (v[i - 1] - v[i - 2]) < 0) turns++;
  return bend + 0.25 * Math.min(4, turns);
}
// The equation in some papers that makes the best sculpture (none, if all there is is a straight line).
function plotFrom(docs: Doc[]): Plot | null {
  let best: Plot | null = null;
  let most = 0.12;
  let tried = 0;
  for (const d of docs)
    for (const e of d.read.equations.slice(0, 40)) {
      if (tried >= 160) return best;
      tried++;
      const p = plotOf(e.tex);
      const shape = p ? shapeOf(p) : 0;
      if (shape > most * 1.05) [best, most] = [p, shape];
    }
  return best;
}
const AS_PLOTTED = new Set(["number theory", "topology", "geometry", "calculus", "mathematics"]);

export function subjectsOf(graph: TopicGraph, docs: Doc[], sources: Source[]): Subjects {
  const says = docs.map((_, d) => saysOf(graph.docTerms[d], sources[d].field));
  const list: Standing[] = [];
  const at = new Map<string, number>();
  const stand = (key: string, make: () => Omit<Standing, "key" | "docs" | "parts" | "plot">) => {
    if (!at.has(key)) {
      at.set(key, list.length);
      list.push({ key, ...make(), docs: [], parts: [], plot: null });
    }
    return at.get(key)!;
  };
  const known = (s: Subject) => stand(s.name, () => ({ name: s.name, field: s.field, is: s.is }));
  const whole = (field: FieldName) => {
    const s = SUBJECTS.find((x) => x.general && x.field === field && x.name !== "history");
    return s ? known(s) : stand("other", () => ({ name: "other writing", field: "Other", is: "sphere" }));
  };

  // ---- the papers the dictionary knows, then the rest ----
  const main = new Array<number>(docs.length).fill(-1);
  const isIdea = (d: number) => docs[d].kind === "idea";
  const built = sources.map((s) => (s.kind === "idea" && s.buildsOn ? sources.findIndex((p) => p.id === s.buildsOn) : -1));
  docs.forEach((_, d) => {
    if (built[d] < 0 && says[d].length) main[d] = known(SUBJECTS[says[d][0].subject]);
  });
  // (what most of a topic is about, if it's one thing: a paper of the same topic and field is about it too)
  const topicIs = graph.topics.map((t) => {
    const by = new Map<number, number>();
    let all = 0;
    for (const { doc, share } of t.docs) {
      all += share;
      if (main[doc] >= 0) by.set(main[doc], (by.get(main[doc]) ?? 0) + share);
    }
    const top = [...by.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return top && top[1] >= 0.5 * all ? top[0] : -1;
  });
  const own = new Map<string, { field: FieldName; docs: number[] }>();
  docs.forEach((_, d) => {
    if (main[d] >= 0 || built[d] >= 0) return;
    const tag = tagOf(sources[d].field);
    const topic = graph.docTopics[d][0]?.topic ?? -1;
    if (topic < 0 || graph.docConcepts[d].size < 4) {
      main[d] = whole(tag ?? "Other");
      return;
    }
    const near = topicIs[topic];
    if (near >= 0 && (!tag || list[near].field === tag)) {
      main[d] = near;
      return;
    }
    const field = tag && tag !== "Other" ? tag : fieldOf(graph.topics[topic], graph.concepts, sources.map((s) => s.field));
    const key = `${topic}|${field}`;
    own.set(key, { field, docs: [...(own.get(key)?.docs ?? []), d] });
  });
  const ranked = (of: number[], topic = -1): Concept[] => {
    const w = new Map<number, number>();
    for (const d of of) graph.docConcepts[d].forEach((n, c) => (topic < 0 || graph.concepts[c].topic === topic) && w.set(c, (w.get(c) ?? 0) + Math.sqrt(n) * graph.concepts[c].score));
    return [...w.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([c, score]) => ({ ...graph.concepts[c], score }));
  };
  const turn = new Map<FieldName, number>();
  for (const { field, docs: of } of own.values()) {
    // (its name: what a title in it says, before what's said most in the text)
    const titled = new Set(of.flatMap((d) => grams(tokens(docs[d].read.title))));
    const said = nameOf(ranked(of).map((c) => (titled.has(c.term) ? { ...c, score: c.score * 4 } : c)).sort((a, b) => b.score - a.score));
    const name = [...titled].find((t) => t.includes(" ") && ` ${t} `.includes(` ${said} `)) ?? said; // ("skill ceiling", not "ceiling")
    const same = list.findIndex((s) => s.name === name);
    const i = same >= 0 ? same : stand(`own:${name}`, () => {
      const looks = OF_FIELD[field];
      const k = turn.get(field) ?? 0;
      turn.set(field, k + 1);
      return { name, field, is: looks[k % looks.length] };
    });
    for (const d of of) main[d] = i;
  }
  // an idea is about its paper's subject
  docs.forEach((_, d) => {
    if (main[d] >= 0) return;
    const on = built[d];
    main[d] = on >= 0 && main[on] >= 0 ? main[on] : says[d].length ? known(SUBJECTS[says[d][0].subject]) : whole(tagOf(sources[d].field) ?? "Other");
  });

  // too many for one world: the smallest go into their field
  const size = (i: number) => main.reduce((n, m, d) => n + (m === i ? (isIdea(d) ? 0.25 : 1) : 0), 0);
  const stands = () => [...new Set(main)];
  while (stands().length > MOST) {
    const least = stands().sort((a, b) => size(a) - size(b) || b - a).find((i) => whole(list[i].field) !== i);
    if (least === undefined) break;
    const into = whole(list[least].field);
    main.forEach((m, d) => m === least && (main[d] = into));
  }

  // ---- only what something is mainly about stands; the biggest first ----
  const order = stands().sort((a, b) => size(b) - size(a) || a - b);
  const now = new Map(order.map((old, i) => [old, i]));
  main.forEach((m, d) => (main[d] = now.get(m)!));
  const kept = order.map((old) => list[old]);
  main.forEach((m, d) => kept[m].docs.push(d));
  const touches = docs.map((_, d) => {
    const best = says[d][0]?.score ?? 0;
    const found = says[d]
      .filter((s) => s.score >= 0.35 * best)
      .map((s) => now.get(at.get(SUBJECTS[s.subject].name) ?? -1))
      .filter((i): i is number => i !== undefined && i !== main[d]);
    return [...new Set(found)].slice(0, 3);
  });

  // ---- what's in each: its topics, by name, then its strongest phrases ----
  const joined = (a: string, b: string) => ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
  kept.forEach((s) => {
    const by = new Map<number, number>();
    for (const d of s.docs) for (const t of graph.docTopics[d]) by.set(t.topic, (by.get(t.topic) ?? 0) + t.share);
    const topics = [...by.entries()].filter(([, w]) => w >= 0.12).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const strongest = ranked(s.docs);
    const take = (names: string[], most: number) => {
      for (const n of names) if (n && s.parts.length < most && n !== s.name && !s.parts.some((p) => joined(p, n))) s.parts.push(n);
    };
    // (its topics, then what its papers title, define or put in a section title, then what they say often)
    const phrases = (list: Concept[]) => [...list.filter((c) => c.words > 1 && c.count > 2), ...list]; // (a phrase says more than "day")
    take(topics.map(([t]) => nameOf(phrases(ranked(s.docs, t)))), PARTS);
    take(strongest.filter((c) => c.marked && c.words > 1).map((c) => c.term), PARTS);
    take(strongest.filter((c) => c.words > 1 && c.count > 2).map((c) => c.term), 6);
    take(strongest.map((c) => c.term), 3);
    if (s.field === "Mathematics" && (AS_PLOTTED.has(s.name) || s.key.startsWith("own:"))) {
      s.plot = plotFrom(s.docs.map((d) => docs[d]));
      if (s.plot) s.is = "plot";
    }
  });

  // ---- how much each two have in common: papers about both, and concepts said together ----
  const n = kept.length;
  const between = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const join = (a: number, b: number, w: number) => {
    if (a === b) return;
    between[a][b] += w;
    between[b][a] += w;
  };
  docs.forEach((_, d) => touches[d].forEach((t) => join(main[d], t, isIdea(d) ? 0.4 : 1)));
  const share = graph.topics.map(() => new Array<number>(n).fill(0));
  docs.forEach((_, d) => graph.docTopics[d].forEach((t) => (share[t.topic][main[d]] += t.share)));
  for (const row of share) {
    const all = row.reduce((a, b) => a + b, 0) || 1;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (row[a] && row[b]) join(a, b, (2 * Math.min(row[a], row[b])) / all);
  }
  const most = Math.max(1e-6, ...between.flat());
  return { list: kept, main, touches, between: between.map((row) => row.map((w) => w / most)) };
}
