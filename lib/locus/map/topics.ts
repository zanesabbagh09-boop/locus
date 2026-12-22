// From what someone wrote to their topics. Pure and deterministic (every random step is seeded from a hash of the
// input).
//
// Concepts: single words and 2–3 word phrases, scored by tf-idf across this person's own documents (a paper, an
// idea, a draft each a document), boosted where a term is a title, a keyword, a section title, a defined or \emph'd
// term or the title of a cited work. The top ~150 are kept (fewer for someone who wrote less).
// Links: two concepts in the same paragraph (strong, 3), the same section (medium, 1) or the same document (weak,
// 0.3). Weak edges are dropped, and each concept keeps only its strongest few, so the graph isn't a hairball.
// Topics: Louvain on that graph (its node order seeded), tiny groups folded into the group they're most joined to,
// at most 12. Each named by its strongest concept, a real phrase over a single word ("item response theory" over
// "item"). A document belongs to the topics its concepts fall in, weighted by how much of it is about each.
import { grams, rng, tokens, verbish, WEAK } from "./text.ts";
import type { ReadDoc } from "./read.ts";

export type Doc = {
  id: string;
  kind: "paper" | "idea" | "draft";
  read: ReadDoc;
};
export type Concept = { term: string; score: number; count: number; topic: number; words: number; marked: boolean }; // marked: a title, keyword, section title, defined or cited term
export type Topic = {
  index: number;
  name: string;
  concepts: number[]; // indexes into concepts, strongest first
  weight: number; // how much is written in it (documents, by share)
  docs: { doc: number; share: number }[]; // the documents in it, the most about it first
};
export type TopicGraph = {
  concepts: Concept[];
  edges: { a: number; b: number; w: number }[];
  topics: Topic[];
  docTopics: { topic: number; share: number }[][]; // per document: its topics, the main one first
  docConcepts: Map<number, number>[]; // per document: concept → how often
  docTerms: Map<string, number>[]; // per document: every word and phrase in it, a title or a keyword counting for more
  between: number[][]; // topic × topic: how strongly joined
  seed: number;
};

const BOOST = { title: 4, keywords: 4, section: 3, term: 2.5, cited: 1.5, abstract: 1.5, para: 1 };
const MOST_CONCEPTS = 150;
const MOST_TOPICS = 12;

type Counts = Map<string, number>;
const add = (m: Counts, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);

export function topicsOf(docs: Doc[], seed = 1): TopicGraph {
  // ---- each document's terms, weighted, and the paragraphs and sections they sit in ----
  type Para = { doc: number; section: number; grams: Set<string> };
  const paras: Para[] = [];
  const tf: Counts[] = []; // weighted counts, a document each
  const empty: TopicGraph = { concepts: [], edges: [], topics: [], docTopics: docs.map(() => []), docConcepts: docs.map(() => new Map()), docTerms: tf, between: [], seed };
  if (!docs.length) return empty;
  const raw: Counts[] = []; // plain counts
  const boosted = new Set<string>(); // a term that was ever a title, keyword, section title, defined term or cited title
  let totalWords = 0;
  docs.forEach((d, di) => {
    const w: Counts = new Map();
    const r: Counts = new Map();
    const take = (text: string, boost: number, mark: boolean, section = -1) => {
      const g = grams(tokens(text));
      for (const t of g) {
        add(w, t, boost);
        add(r, t, 1);
        if (mark) boosted.add(t);
      }
      if (section >= 0) paras.push({ doc: di, section, grams: new Set(g) });
      return g.length;
    };
    const rd = d.read;
    take(rd.title, BOOST.title, true, -1);
    for (const k of rd.keywords) take(k, BOOST.keywords, true);
    rd.sections.forEach((s) => s && take(s, BOOST.section, true));
    for (const t of rd.terms) take(t, BOOST.term, true);
    for (const c of rd.cited) take(c, BOOST.cited, false);
    if (rd.abstract) take(rd.abstract, BOOST.abstract, false, 0);
    for (const p of rd.paragraphs) totalWords += take(p.text, BOOST.para, false, p.section);
    totalWords += rd.abstract ? rd.abstract.split(/\s+/).length : 0;
    tf.push(w);
    raw.push(r);
  });

  // ---- tf-idf ----
  const N = docs.length;
  const df: Counts = new Map();
  for (const r of raw) for (const t of r.keys()) add(df, t);
  const total: Counts = new Map();
  const score: Counts = new Map();
  raw.forEach((r) => r.forEach((n, t) => add(total, t, n)));
  tf.forEach((w) => {
    w.forEach((n, t) => {
      const idf = Math.log(1 + N / (df.get(t) ?? 1)) + (N === 1 ? 0.3 : 0);
      add(score, t, Math.log(1 + n) * idf);
    });
  });
  // what's kept: seen twice at least, or marked once (a title, a section, a defined term); a phrase twice at least
  const words = (t: string) => t.split(" ").length;
  const cands = [...score.keys()].filter((t) => {
    const n = total.get(t) ?? 0;
    if (words(t) === 1 && verbish(t) && !boosted.has(t)) return false; // ("supported", "came": doing, not a topic)
    return words(t) === 1 ? n >= 2 || boosted.has(t) : n >= 2;
  });
  const s = new Map<string, number>();
  for (const t of cands) {
    const n = words(t);
    let v = score.get(t)! * (n === 1 ? 1 : n === 2 ? 1.6 : 1.9);
    if (n === 1 && WEAK.has(t)) v *= 0.3;
    if (n > 1 && t.split(" ").every((x) => WEAK.has(x))) v *= 0.3;
    s.set(t, v);
  }
  // a phrase that's nearly always inside a longer one gives way to it; a word mostly said inside a phrase gives way too
  for (const t of cands) {
    const n = words(t);
    if (n === 1) continue;
    const tn = total.get(t) ?? 0;
    for (const part of n === 3 ? [t.split(" ").slice(0, 2).join(" "), t.split(" ").slice(1).join(" ")] : t.split(" ")) {
      const pn = total.get(part) ?? 0;
      if (!s.has(part) || pn === 0) continue;
      const inside = Math.min(1, tn / pn);
      if (inside >= 0.7) s.set(part, s.get(part)! * (1 - 0.85 * inside));
      else s.set(part, s.get(part)! * (1 - 0.4 * inside));
    }
  }
  const most = Math.max(4, Math.min(MOST_CONCEPTS, Math.round(totalWords / 22)));
  const kept = [...s.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, most);
  if (!kept.length) return empty;
  const index = new Map(kept.map(([t], i) => [t, i]));
  const concepts: Concept[] = kept.map(([term, v]) => ({ term, score: v, count: total.get(term) ?? 0, topic: -1, words: words(term), marked: boosted.has(term) }));
  const K = concepts.length;

  // ---- links ----
  const W = new Map<number, number>(); // a * K + b (a < b) → weight
  const link = (ids: number[], by: number) => {
    for (let x = 0; x < ids.length; x++)
      for (let y = x + 1; y < ids.length; y++) {
        const [a, b] = ids[x] < ids[y] ? [ids[x], ids[y]] : [ids[y], ids[x]];
        if (a !== b && !inside(concepts[a].term, concepts[b].term)) W.set(a * K + b, (W.get(a * K + b) ?? 0) + by);
      }
  };
  const ids = (g: Iterable<string>) => [...new Set([...g].map((t) => index.get(t)).filter((i): i is number => i !== undefined))].slice(0, 40);
  const bySection = new Map<string, Set<string>>();
  for (const p of paras) {
    link(ids(p.grams), 3);
    const key = `${p.doc}:${p.section}`;
    const set = bySection.get(key) ?? new Set<string>();
    p.grams.forEach((g) => index.has(g) && set.add(g));
    bySection.set(key, set);
  }
  for (const set of bySection.values()) link(ids(set), 1);
  const docConcepts: Map<number, number>[] = raw.map((r) => {
    const m = new Map<number, number>();
    r.forEach((n, t) => {
      const i = index.get(t);
      if (i !== undefined) m.set(i, n);
    });
    return m;
  });
  for (const m of docConcepts) {
    const top = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 30).map(([i]) => i);
    link(top, 0.3);
  }
  // drop weak edges: keep what's at least once in a paragraph (or often together otherwise), and each concept's 8 strongest
  const all = [...W.entries()].map(([k, w]) => ({ a: Math.floor(k / K), b: k % K, w })).sort((x, y) => y.w - x.w || x.a - y.a || x.b - y.b);
  const keepEdge = new Set<number>();
  const per = new Array(K).fill(0);
  for (const e of all) {
    const strong = e.w >= 2.5;
    if ((strong && (per[e.a] < 8 || per[e.b] < 8)) || per[e.a] === 0 || per[e.b] === 0) {
      keepEdge.add(e.a * K + e.b);
      per[e.a]++;
      per[e.b]++;
    }
  }
  const edges = all.filter((e) => keepEdge.has(e.a * K + e.b));

  // ---- topics ----
  const r = rng(seed ^ 0x9e3779b9);
  const community = louvain(K, edges, r);
  // fold groups of 1–2 into the group they're most joined to (or, joined to nothing, into the biggest)
  const groups = () => {
    const g = new Map<number, number[]>();
    community.forEach((c, i) => g.set(c, [...(g.get(c) ?? []), i]));
    return g;
  };
  const strength = (i: number, c: number) => edges.reduce((sum, e) => sum + (e.a === i && community[e.b] === c ? e.w : e.b === i && community[e.a] === c ? e.w : 0), 0);
  const fold = (small: number, only?: number) => {
    const g = groups();
    const sizes = [...g.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
    for (const [c, members] of sizes) {
      if (members.length > small || g.size <= 1 || (only !== undefined && c !== only)) continue;
      let best = -1;
      let bestW = 0;
      for (const [other] of sizes) {
        if (other === c) continue;
        const w = members.reduce((sum, i) => sum + strength(i, other), 0);
        if (w > bestW) [best, bestW] = [other, w];
      }
      if (best < 0) best = sizes[0][0] === c ? (sizes[1]?.[0] ?? c) : sizes[0][0];
      for (const i of members) community[i] = best;
      return true;
    }
    return false;
  };
  const smallest = K >= 24 ? 2 : 1;
  while (fold(smallest));
  // as many topics as there's writing for: one paper is one topic; a few are a few; never more than 12
  const written = docs.reduce((n, d) => n + (d.kind === "idea" ? 0.25 : 1), 0);
  const mostTopics = written <= 1 ? 1 : Math.max(1, Math.min(MOST_TOPICS, Math.round(Math.sqrt(2.6 * written))));
  while (groups().size > mostTopics) {
    const g = groups();
    const least = Math.min(...[...g.values()].map((m) => m.length));
    if (!fold(least)) break;
  }

  // a topic nothing is much about (no paper, idea or draft has a sixth of itself in it) is folded in too
  const mostIn = (c: number) =>
    docConcepts.reduce((best, m) => {
      let mine = 0;
      let all = 0;
      m.forEach((n, ci) => {
        const v = n * Math.sqrt(concepts[ci].score);
        all += v;
        if (community[ci] === c) mine += v;
      });
      return Math.max(best, all ? mine / all : 0);
    }, 0);
  for (let round = 0; round < 12 && groups().size > 1; round++) {
    const idle = [...groups().entries()].filter(([c]) => mostIn(c) < 0.16).sort((a, b) => a[1].length - b[1].length || a[0] - b[0])[0];
    if (!idle || !fold(idle[1].length, idle[0])) break;
  }

  // number the topics by weight; name each
  const g = groups();
  const raws = [...g.values()].map((members) => members.sort((a, b) => concepts[b].score - concepts[a].score || a - b));
  const docTopicsRaw: Map<number, number>[] = docConcepts.map(() => new Map());
  docConcepts.forEach((m, di) => {
    m.forEach((n, ci) => {
      const t = raws.findIndex((members) => members.includes(ci));
      docTopicsRaw[di].set(t, (docTopicsRaw[di].get(t) ?? 0) + n * Math.sqrt(concepts[ci].score));
    });
  });
  const weightOf = raws.map(
    (members, t) =>
      docTopicsRaw.reduce((sum, m, di) => {
        const all2 = [...m.values()].reduce((a, b) => a + b, 0) || 1;
        return sum + ((m.get(t) ?? 0) / all2) * (docs[di].kind === "idea" ? 0.3 : 1);
      }, 0) +
      members.length * 0.001,
  );
  const order = raws.map((_, i) => i).sort((a, b) => weightOf[b] - weightOf[a] || concepts[raws[b][0]].score - concepts[raws[a][0]].score);
  const renumber = new Map(order.map((old, i) => [old, i]));
  const topics: Topic[] = order.map((old, i) => {
    const members = raws[old];
    members.forEach((ci) => (concepts[ci].topic = i));
    return { index: i, name: nameOf(members.map((ci) => concepts[ci])), concepts: members, weight: weightOf[old], docs: [] };
  });
  const docTopics = docTopicsRaw.map((m, di) => {
    const sum = [...m.values()].reduce((a, b) => a + b, 0) || 1;
    const list = [...m.entries()]
      .map(([t, v]) => ({ topic: renumber.get(t)!, share: v / sum }))
      .filter((x) => x.share >= 0.04)
      .sort((a, b) => b.share - a.share || a.topic - b.topic);
    for (const x of list) topics[x.topic].docs.push({ doc: di, share: x.share });
    return list;
  });
  for (const t of topics) t.docs.sort((a, b) => b.share - a.share || a.doc - b.doc);
  const T = topics.length;
  const between = Array.from({ length: T }, () => new Array(T).fill(0));
  for (const e of edges) {
    const [x, y] = [concepts[e.a].topic, concepts[e.b].topic];
    if (x !== y && x >= 0 && y >= 0) {
      between[x][y] += e.w;
      between[y][x] += e.w;
    }
  }
  return { concepts, edges, topics, docTopics, docConcepts, docTerms: tf, between, seed };
}

// Is one term part of the other ("item response" in "item response theory")? Then they aren't linked: that's no news.
function inside(a: string, b: string) {
  return ` ${b} `.includes(` ${a} `) || ` ${a} `.includes(` ${b} `);
}

// A topic's name: its strongest phrase, if it's strong enough; else its strongest word, with the next if that's a
// word too ("reliability, validity").
export function nameOf(list: Concept[]): string {
  if (!list.length) return "";
  const top = list[0];
  const phrase = list.slice(0, 8).find((c) => c.words > 1 && c.marked && c.score >= top.score * 0.25) ?? list.slice(0, 6).find((c) => c.words > 1 && c.score >= top.score * 0.35);
  if (phrase) return phrase.term;
  const second = list[1];
  return second && second.words === 1 && second.score >= top.score * 0.45 ? `${top.term}, ${second.term}` : top.term;
}

// Louvain (resolution a little over 1: a field's topic doesn't swallow another's for a few shared words; one community a node to start; move each node, in a seeded order, to the neighbouring community that
// gains the most modularity; then fold communities into nodes and go again). Returns each node's community.
export function louvain(n: number, edges: { a: number; b: number; w: number }[], random: () => number, resolution = 1.4): number[] {
  let nodes = n;
  let adj: Map<number, number>[] = Array.from({ length: n }, () => new Map());
  for (const e of edges) {
    adj[e.a].set(e.b, (adj[e.a].get(e.b) ?? 0) + e.w);
    adj[e.b].set(e.a, (adj[e.b].get(e.a) ?? 0) + e.w);
  }
  let member = Array.from({ length: n }, (_, i) => i); // original node → current node
  for (let level = 0; level < 8; level++) {
    const k = adj.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
    const m2 = k.reduce((a, b) => a + b, 0);
    if (m2 === 0) break;
    const comm = Array.from({ length: nodes }, (_, i) => i);
    const tot = [...k];
    const order = Array.from({ length: nodes }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let moved = true;
    let passes = 0;
    let any = false;
    while (moved && passes++ < 30) {
      moved = false;
      for (const i of order) {
        const ci = comm[i];
        const links = new Map<number, number>();
        adj[i].forEach((w, j) => j !== i && links.set(comm[j], (links.get(comm[j]) ?? 0) + w));
        tot[ci] -= k[i];
        let best = ci;
        let bestGain = (links.get(ci) ?? 0) - (resolution * tot[ci] * k[i]) / m2;
        const cands = [...links.keys()].sort((a, b) => a - b);
        for (const c of cands) {
          const gain = (links.get(c) ?? 0) - (resolution * tot[c] * k[i]) / m2;
          if (gain > bestGain + 1e-12) [best, bestGain] = [c, gain];
        }
        tot[best] += k[i];
        if (best !== ci) {
          comm[i] = best;
          moved = true;
          any = true;
        }
      }
    }
    if (!any) break;
    // fold
    const ids = new Map<number, number>();
    comm.forEach((c) => ids.has(c) || ids.set(c, ids.size));
    const next: Map<number, number>[] = Array.from({ length: ids.size }, () => new Map());
    adj.forEach((m, i) =>
      m.forEach((w, j) => {
        const [a, b] = [ids.get(comm[i])!, ids.get(comm[j])!];
        next[a].set(b, (next[a].get(b) ?? 0) + w);
      }),
    );
    member = member.map((x) => ids.get(comm[x])!);
    adj = next;
    nodes = ids.size;
  }
  return member;
}
