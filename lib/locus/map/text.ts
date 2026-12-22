// Words, as a world is read from them: lowercase, accents kept (any script reads), simple plurals made singular, the
// words that carry no topic dropped (English, and what LaTeX leaves behind: "let", "then", "section", "proof").
// Pure: no imports, so the tests run it as it is (lib/locus/map/map.test.mjs).

const STOP = new Set(
  (
    "a about above across after again against all almost alone along already also although always am among an and another any anyone anything are " +
    // (counting words, the web's leftovers, and the sections every paper has)
    "one two three four five six seven eight nine ten twenty hundred thousand million first second third fourth fifth once twice half " +
    "http https www html htm com org net pdf doi arxiv url email " +
    "introduction conclusion conclusions discussion acknowledgment acknowledgments acknowledgement references appendix article untitled " +
    "around as at away back be became because become becomes been before being below between beyond both but by can cannot come comes could did do does doing " +
    "done down during each either else enough even ever every few for from further get gets given gives go goes going got had has have having he her " +
    "here hers herself him himself his how however i if in into is it its itself just keep kept last least less like likely made make makes many may " +
    "me might more most mostly much must my myself near need needs neither never next no nor not nothing now of off often on once one only onto or " +
    "other others otherwise our ours out over own per perhaps put quite rather really said same say says see seen seem seems several shall she should show " +
    "shown shows since so some something sometimes still such than that the their theirs them themselves then there therefore these they this those " +
    "though through thus to together too toward towards under until up upon us use used uses using very via was we well were what whatever when " +
    "whenever where whereas whether which while who whole whom whose why will with within without would yet you your yours yourself " +
    // writing and LaTeX left over
    "let section subsection paragraph figure fig table proof theorem lemma corollary proposition definition remark example equation eq eqs " +
    "appendix chapter page pp et al ie eg cf etc vs hence follows following follow define defined denote denotes denoted note notice consider " +
    "considered obtain obtained write written paper papers result results work works section sections case cases way ways first second third " +
    "new also give take takes taken call called show prove proved holds hold true false assume assumed suppose given section text left right " +
    "begin end label ref cite thm def eqref textbf emph mathbf mathrm frac sqrt sum int lim log exp sin cos tan max min arg sup inf " +
    "the de la le les des et du un une el los las y en del die der und das von zu mit il di che per al"
  ).split(/\s+/),
);
// Words too common in any paper to say what one is about: kept, but count for little.
export const WEAK = new Set(
  "approach method methods model models analysis data study studies number value values point points set sets form forms term terms part parts kind type types time times order level levels example problem problems question questions general specific simple different important main small large high low large great good better best well discussion introduction conclusion conclusions background overview summary preliminaries appendix acknowledgment acknowledgments separate various several overall novel current present certain particular".split(
    " ",
  ),
);
// Ends in s, and isn't a plural.
const KEEP_S = new Set(
  "bayes analysis basis thesis hypothesis axis axes physics mathematics economics statistics psychometrics ethics genetics dynamics mechanics optics linguistics politics bias gas lens news series species process access class mass glass less loss cross status consensus corpus nexus virus campus census focus radius modulus calculus stimulus apparatus chaos cosmos ethos pathos logos atlas canvas bonus plus minus gauss jones lewis thus yes this its his has was does is us as".split(
    " ",
  ),
);
const SHORT_OK = new Set(["iq", "ai", "ml", "rl", "dna", "rna", "gdp"]);

// Set phrases with a small word in them that means something there ("free will", "tree of life", "truth table"), or one
// that looks like a verb ("working memory", "operating system"): each is kept whole, as one word.
const WHOLE = new Map<string, string[][]>();
for (const phrase of (
  "free will, differential equation, ordinary differential equation, partial differential equation, integral equation, diophantine equation, wave equation, heat equation, " +
  "truth table, hash table, periodic table, completeness theorem, incompleteness theorem, bayes theorem, central limit theorem, law of large number, least square, riemann sum, true score, big five, " +
  "supply and demand, division of labor, division of labour, cost of living, standard of living, rule of law, human right, civil right, separation of power, balance of power, freedom of speech, social contract, " +
  "tree of life, origin of life, milky way, speed of light, arrow of time, rate of change, center of mass, centre of mass, law of motion, law of thermodynamics, " +
  "theory of mind, philosophy of mind, meaning of life, justified true belief, problem of evil, problem of induction, ship of theseus, burden of proof, work of art, point of view, " +
  "compass and straightedge, age of exploration, 3d printing, game of life, sense of self, state of nature, " +
  "factor loading, test reliability, intelligence test, test score, test information, differential item functioning, spike train, brain imaging, working memory, unfinished task, flow state, " +
  "expected value, unbiased estimator, hypothesis test, supervised learning, training set, test set, sorting algorithm, operating system, distributed system, distributed consensus, turing machine, halting problem, " +
  "continued fraction, open set, closed set, covering space, set theory, diffraction grating, standing wave, coupled oscillator, climate change, map making, carrying capacity, thought experiment, word order, speech act, " +
  "spaced repetition, blood test, turing test, state machine, rate limiting, mixed state, bounded operator, weighted graph, directed graph, ordered set, applied mathematics, opening move, driving force, playing card"
).split(", ")) {
  const words = phrase.split(" ");
  WHOLE.set(words[0], [...(WHOLE.get(words[0]) ?? []), words].sort((a, b) => b.length - a.length));
}

export function singular(w: string): string {
  if (w.length < 4 || KEEP_S.has(w) || !w.endsWith("s")) return w;
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith("sses") || w.endsWith("shes") || w.endsWith("ches") || w.endsWith("xes") || w.endsWith("zzes")) return w.slice(0, -2);
  if (w.endsWith("ss") || w.endsWith("us") || w.endsWith("is") || w.endsWith("ous")) return w;
  return w.slice(0, -1);
}

// The words of a stretch of plain text, in order; null where a stop word (or punctuation that ends a phrase) was, so a
// phrase never runs across it.
export function tokens(text: string): (string | null)[] {
  const out: (string | null)[] = [];
  const all = text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*|[.,;:!?()[\]{}"“”]/gu) ?? [];
  const bare = (i: number) => (all[i] ?? "").replace(/['’]s$/, "").replace(/^[-']+|[-']+$/g, "");
  for (let i = 0; i < all.length; i++) {
    const w = bare(i);
    const one = singular(w);
    const phrase = WHOLE.get(one)?.find((words) => words.every((x, k) => k === 0 || singular(bare(i + k)) === x));
    if (phrase) {
      out.push(phrase.join(" "));
      i += phrase.length - 1;
      continue;
    }
    if (!w || /^[.,;:!?()[\]{}"“”]$/.test(w)) {
      out.push(null);
      continue;
    }
    // (a number, or a word with digits in it that isn't a short name like "h2o" or "3d": an id, a hash, a version)
    if (/^\p{N}+$/u.test(w) || (/\p{N}/u.test(w) && (w.length > 5 || /\p{N}.*\p{L}.*\p{N}/u.test(w))) || (w.length < 3 && !SHORT_OK.has(w)) || w.length > 40 || STOP.has(w)) {
      out.push(null);
      continue;
    }
    out.push(STOP.has(one) ? null : one);
  }
  return out;
}

// Words that are doing, not naming: a phrase doesn't start or end on one ("supported", "depend", "spreading").
const VERBS = new Set(
  "depend separate distinguish estimate predict explain describe show give make follow lead mean need allow require support reduce raise change measure travel spread circle pass find act move include contain increase decrease produce cross become help seem provide remain explain record carry leave select favour favor shape differ rise fall order lower set reach estimate test copy prevent assist cause apply relate fix turn bring obtain build let place read argue claim hold count organize combine stay lose agree commit learn train capture mix flow decay bind unwind serve encode assign remove visit relax trained revealed came went took gave made found led held kept left began became grew known told thought brought sought".split(
    " ",
  ),
);
// …though some of what ends in -ing is a thing ("machine learning", "protein folding", "dynamic programming").
const THINGS = new Set(
  "learning testing programming processing engineering computing reasoning modeling modelling training painting teaching tutoring banking trading hearing understanding meaning clustering sequencing sampling forecasting folding tunnelling tunneling scattering spreading rendering planning scheduling tiling packing coloring colouring pricing warming housing marketing manufacturing voting reading writing drawing printing storytelling debugging grading wellbeing embedding routing ceiling building feeling morning evening offspring sibling lightning".split(" "),
);
export const verbish = (w: string) => VERBS.has(w) || (w.length > 5 && !THINGS.has(w) && (w.endsWith("ed") || (w.endsWith("ing") && !w.endsWith("thing"))));

// The candidate concepts in a run of words: each word, and each 2- and 3-word phrase that no stop word breaks.
export function grams(words: (string | null)[], most = 3): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    out.push(w);
    if (verbish(w)) continue;
    let phrase = w;
    for (let n = 2; n <= most && i + n - 1 < words.length; n++) {
      const next = words[i + n - 1];
      if (!next) break;
      phrase += ` ${next}`;
      if (verbish(next)) break;
      out.push(phrase);
    }
  }
  return out;
}

// A fixed hash of a string (FNV-1a): seeds every random step from what was written.
export function hashOf(text: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// A small seeded random source (mulberry32).
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
