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
  return read(source).nodes;
}

// What a \ref to each \label prints: a result's number ("2", "3.1") or a section's ("4", "4.2"). Labels on
// equations, figures and tables aren't here (nothing on the site counts those).
export function refNumbers(source: string): Map<string, string> {
  return read(source).places;
}

const BOXED = /^(equation|align|gather|multline|eqnarray|subequations|figure|table|tikzpicture|axis)\*?$/;

function read(source: string): { nodes: MapNode[]; places: Map<string, string> } {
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
  const places = new Map<string, string>(); // a \label → the number a \ref to it prints
  const counters: Record<string, number> = {};
  let section = 0;
  let numbered = 0; // sections that carry a number (\section* doesn't), and the parts of the one we're in
  let sub = 0;
  let subsub = 0;
  let boxed = 0; // inside an equation, a figure or a table: a label there counts something else
  let open: number | null = null; // the result whose statement we're inside
  let proving: number | null = null; // the result whose proof we're inside
  let last: number | null = null; // the result stated most recently (a proof belongs to it)

  const token = /\\(section|subsection|subsubsection|begin|end|label|ref|eqref|cref|Cref|autoref)(\*?)\s*\{([^}]*)\}(?:\[([^\]]*)\])?/g;
  for (const m of body.matchAll(token)) {
    const [, command, star, arg, option] = m;
    if (command === "subsection" || command === "subsubsection") {
      if (star) continue;
      if (command === "subsection") [sub, subsub] = [sub + 1, 0];
      else subsub++;
    } else if (command === "section") {
      section++;
      if (!star) [numbered, sub, subsub] = [numbered + 1, 0, 0];
      for (const [name, env] of Object.entries(envs)) if (env.counter === name && env.within === "section") counters[name] = 0;
    } else if (command === "begin") {
      if (BOXED.test(arg)) boxed++;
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
      if (BOXED.test(arg)) boxed = Math.max(0, boxed - 1);
      if (envs[arg] && open !== null) open = null;
      else if (arg === "proof") proving = null;
    } else if (command === "label") {
      const inside = open ?? proving;
      if (inside !== null && !owner.has(arg)) owner.set(arg, open ?? inside);
      if (boxed === 0 && !places.has(arg)) {
        const number = open !== null ? nodes[open].number : proving === null && numbered > 0 ? [numbered, sub, subsub].slice(0, subsub ? 3 : sub ? 2 : 1).join(".") : null;
        if (number) places.set(arg, number);
      }
    } else {
      const from = open ?? proving;
      if (from !== null) for (const label of arg.split(",")) cites.push({ from, label: label.trim() });
    }
  }
  for (const { from, label } of cites) {
    const to = owner.get(label);
    if (to !== undefined && to !== from && !nodes[from].uses.includes(to)) nodes[from].uses.push(to);
  }
  return { nodes: nodes.slice(0, 60), places };
}
