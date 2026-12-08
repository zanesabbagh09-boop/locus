// The proof map: a paper's results (theorems, lemmas, definitions…) and which ones lean on which.
// Read from the source: every theorem-like environment is a result; a \ref inside a result's statement or
// its proof to another result's \label is a dependency. Numbers follow the paper's own \newtheorem lines
// (shared counters, numbering within sections), so "Lemma 2.3" here is "Lemma 2.3" on the page.

export type MapNode = {
  id: number; // its place in the paper, from 0
  kind: string; // "Theorem", "Lemma"…
  number: string | null; // "2", "3.1"; null when the environment isn't numbered
  title: string; // the optional [name], as LaTeX
  uses: number[]; // the results it cites (by id)
};

const KNOWN: Record<string, string> = {
  theorem: "Theorem", thm: "Theorem", lemma: "Lemma", lem: "Lemma", proposition: "Proposition", prop: "Proposition",
  corollary: "Corollary", cor: "Corollary", definition: "Definition", defn: "Definition", def: "Definition",
  conjecture: "Conjecture", conj: "Conjecture", claim: "Claim", axiom: "Axiom", postulate: "Postulate", principle: "Principle", law: "Law",
};
export const MAP_COLORS: Record<string, string> = { Theorem: "#b58900", Lemma: "#268bd2", Proposition: "#6c71c4", Corollary: "#2aa198", Definition: "#859900", Conjecture: "#d33682", Claim: "#cb4b16" };
export const mapColor = (kind: string) => MAP_COLORS[kind] ?? "#93a1a1";
// "Lemma 2.3" (or just "Lemma" when it has no number).
export const mapName = (n: MapNode) => (n.number ? `${n.kind} ${n.number}` : n.kind);

type Env = { title: string; counter: string; within: string | null; numbered: boolean };
const uncomment = (s: string) => s.replace(/(^|[^\\])%.*$/gm, "$1");

export function proofMap(source: string): MapNode[] {
  const text = uncomment(source);
  const start = text.indexOf("\\begin{document}");
  const preamble = start >= 0 ? text.slice(0, start) : "";
  const body = start >= 0 ? text.slice(start) : text;

  // The environments: the usual names, then the paper's own \newtheorem{name}[shares]{Title}[within].
  const envs: Record<string, Env> = {};
  for (const [name, title] of Object.entries(KNOWN)) envs[name] = { title, counter: name, within: null, numbered: true };
  for (const m of preamble.matchAll(/\\newtheorem(\*?)\s*\{([a-zA-Z]+)\}(?:\[([a-zA-Z]+)\])?\s*\{([^}]+)\}(?:\[([a-zA-Z]+)\])?/g)) {
    envs[m[2]] = { title: m[4].trim(), counter: m[3] ?? m[2], within: m[5] ?? null, numbered: m[1] !== "*" };
  }
  // A shared counter is numbered within whatever its owner is.
  const withinOf = (counter: string) => envs[counter]?.within ?? null;

  const nodes: MapNode[] = [];
  const owner = new Map<string, number>(); // a \label → the result it sits in
  const cites: { from: number; label: string }[] = [];
  const counters: Record<string, number> = {};
  let section = 0;
  let open: number | null = null; // the result whose statement we're inside
  let proving: number | null = null; // the result whose proof we're inside
  let last: number | null = null; // the result stated most recently (a proof belongs to it)

  const token = /\\(section|begin|end|label|ref|eqref|cref|Cref|autoref)\*?\s*\{([^}]*)\}(?:\[([^\]]*)\])?/g;
  for (const m of body.matchAll(token)) {
    const [, command, arg, option] = m;
    if (command === "section") {
      section++;
      for (const [name, env] of Object.entries(envs)) if (env.counter === name && env.within === "section") counters[name] = 0;
    } else if (command === "begin") {
      const env = envs[arg];
      if (env && open === null) {
        let number: string | null = null;
        if (env.numbered) {
          counters[env.counter] = (counters[env.counter] ?? 0) + 1;
          number = withinOf(env.counter) === "section" ? `${section}.${counters[env.counter]}` : String(counters[env.counter]);
        }
        nodes.push({ id: nodes.length, kind: env.title, number, title: (option ?? "").trim(), uses: [] });
        open = last = nodes.length - 1;
      } else if (arg === "proof" && last !== null) proving = last;
    } else if (command === "end") {
      if (envs[arg] && open !== null) open = null;
      else if (arg === "proof") proving = null;
    } else if (command === "label") {
      const inside = open ?? proving;
      if (inside !== null && !owner.has(arg)) owner.set(arg, open ?? inside);
    } else {
      const from = open ?? proving;
      if (from !== null) for (const label of arg.split(",")) cites.push({ from, label: label.trim() });
    }
  }
  for (const { from, label } of cites) {
    const to = owner.get(label);
    if (to !== undefined && to !== from && !nodes[from].uses.includes(to)) nodes[from].uses.push(to);
  }
  return nodes.slice(0, 60);
}
