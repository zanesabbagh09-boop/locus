// Made-up writing, for the tests, for ?demo= in development and for /about's sample (never shown as anyone's, never
// saved). Each field has its own words, sections, defined terms, equations and cited works, so a field's papers read
// like that field. Papers are assembled from them by a seeded draw: the same n gives the same papers.
import { SUBJECTS } from "./dictionary.ts";
import { rng } from "./text.ts";
import type { Source, Writing } from "./sources.ts";

type Bank = { field: string; titles: string[]; sections: string[]; sentences: string[]; terms: string[]; equations: string[]; cited: string[]; ideas: string[] };

export const BANKS: Record<string, Bank> = {
  psychometrics: {
    field: "Psychology",
    titles: ["Reliability of short intelligence scales", "Item response theory for adaptive testing", "Measurement invariance across age groups", "A latent factor model of working memory", "Validity evidence for a new anxiety scale", "Test reliability under item response theory", "How many items a personality scale needs", "Rapid guessing on low stakes tests", "Factor loadings that do not replicate", "Norming a scale in two languages", "Differential item functioning, item by item", "What coefficient alpha does not say", "Stopping rules for adaptive tests", "Ten questions instead of sixty", "Faking good on a personality test", "Response styles in long questionnaires", "Practice effects over five retests", "Item difficulty, guessed by its author"],
    sections: ["Item response theory", "Reliability", "Factor structure", "Validity evidence", "Measurement invariance"],
    sentences: [
      "Item response theory models the probability of a correct response as a function of a latent trait and item parameters.",
      "The reliability of the scale was estimated with coefficient alpha and with the test information function.",
      "A confirmatory factor analysis supported a two factor structure with high factor loadings on each latent factor.",
      "Validity evidence came from correlations with an established intelligence test and from the factor structure.",
      "Measurement invariance was tested across groups by constraining factor loadings and item intercepts.",
      "The latent trait was estimated for each respondent from the item responses with a graded response model.",
      "Each item loads on one latent factor, and the factor loadings were above 0.6 for every item of the scale.",
      "Test reliability depends on item discrimination, and items with low discrimination lower the reliability of the scale.",
      "Construct validity was supported by convergent validity with related scales and discriminant validity with unrelated ones.",
      "The IQ scores followed the expected distribution, and the latent factor explained most of the variance in the items.",
      "Adaptive testing selects the next item that maximizes information at the current estimate of the latent trait.",
      "The measurement model separates item difficulty from the latent ability of the respondent.",
    ],
    terms: ["item response theory", "measurement invariance", "factor loading", "latent trait", "test reliability"],
    equations: ["P(X_{ij}=1 \\mid \\theta_j) = \\frac{1}{1 + e^{-a_i(\\theta_j - b_i)}}", "\\alpha = \\frac{k}{k-1}\\left(1 - \\frac{\\sum \\sigma_i^2}{\\sigma_X^2}\\right)", "x_i = \\lambda_i \\xi + \\delta_i"],
    cited: ["Statistical theories of mental test scores", "Item response theory for psychologists", "Coefficient alpha and the internal structure of tests", "Construct validity in psychological tests"],
    ideas: ["could the reliability estimate be improved with a bifactor model of the latent factor?", "a shorter scale with the same test reliability, chosen by item information", "check measurement invariance across languages before comparing latent means"],
  },
  physics: {
    field: "Physics",
    titles: ["Electric field lines around charged conductors", "Quantum tunnelling through a thin barrier", "The magnetic field of a rotating charge distribution", "Wave propagation in a dispersive medium", "Energy conservation in coupled oscillators"],
    sections: ["Electric field", "Charge distribution", "Quantum tunnelling", "Magnetic field", "Energy conservation"],
    sentences: [
      "The electric field of a point charge falls off with the square of the distance, and field lines begin on positive charge.",
      "A charge distribution on a conductor rearranges until the electric field inside the conductor vanishes.",
      "Quantum tunnelling lets a particle cross a potential barrier that it could not cross classically.",
      "The magnetic field produced by a moving charge circles the direction of its velocity.",
      "Energy conservation fixes the amplitude of the oscillators as energy flows between the coupled modes.",
      "The wave function decays exponentially inside the barrier, and the transmission probability depends on the barrier width.",
      "Maxwell's equations relate the electric field and the magnetic field to charge density and current density.",
      "The potential energy of the charge distribution is the work done to bring each charge from infinity.",
      "Field lines never cross, and their density measures the strength of the electric field.",
      "The wave propagation speed in the dispersive medium depends on frequency, so a pulse spreads as it travels.",
      "Gauss's law gives the electric field of a symmetric charge distribution from the enclosed charge.",
      "The quantum state of the particle is a superposition of the transmitted wave and the reflected wave.",
    ],
    terms: ["electric field", "charge distribution", "quantum tunnelling", "energy conservation"],
    equations: ["\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}", "T \\approx e^{-2\\kappa L}", "E = \\frac{1}{2} m v^2 + V(x)"],
    cited: ["Classical electrodynamics", "Introduction to quantum mechanics", "The Feynman lectures on physics"],
    ideas: ["the field lines of two equal charges could show the energy stored in the gap", "tunnelling time through the barrier is still an open question"],
  },
  cs: {
    field: "Computer Science",
    titles: ["Graph neural networks for program analysis", "A faster shortest path algorithm on sparse graphs", "Distributed consensus under network partitions", "Type inference for a gradual language", "Learning to rank with neural networks"],
    sections: ["Graph neural network", "Shortest path", "Distributed consensus", "Type inference", "Complexity analysis"],
    sentences: [
      "A graph neural network passes messages along the edges of the graph to learn node embeddings.",
      "The shortest path algorithm visits each node once and relaxes each edge with a priority queue.",
      "Distributed consensus requires a majority of nodes to agree before a value is committed.",
      "Type inference assigns a type to every expression of the program without annotations.",
      "The time complexity of the algorithm is linear in the number of edges of the sparse graph.",
      "The neural network was trained on program graphs, and the embeddings capture data flow between variables.",
      "Under a network partition, the consensus protocol stays safe but may lose liveness.",
      "Our compiler uses type inference to remove dynamic checks from the gradual language.",
      "Message passing between nodes is repeated for a fixed number of layers of the graph neural network.",
      "The priority queue keeps the frontier of the shortest path search ordered by distance.",
      "Learning to rank trains a neural network to order documents by relevance to a query.",
      "The complexity analysis shows that the distributed protocol needs two message rounds per decision.",
    ],
    terms: ["graph neural network", "shortest path", "distributed consensus", "type inference"],
    equations: ["h_v^{(k+1)} = \\sigma\\left(W \\sum_{u \\in N(v)} h_u^{(k)}\\right)", "T(n) = O(m + n \\log n)"],
    cited: ["Introduction to algorithms", "Paxos made simple", "Types and programming languages", "Semi-supervised classification with graph convolutional networks"],
    ideas: ["a graph neural network could guess the shortest path length before the search", "type inference for consensus protocols written in the gradual language"],
  },
  economics: {
    field: "Economics",
    titles: ["Market equilibrium with heterogeneous firms", "Supply and demand shocks in housing markets", "Price elasticity of demand for public transport", "Monetary policy and the interest rate", "Labor supply under a minimum wage"],
    sections: ["Market equilibrium", "Supply and demand", "Price elasticity", "Monetary policy", "Labor market"],
    sentences: [
      "Market equilibrium is reached where the supply curve crosses the demand curve at the equilibrium price.",
      "A demand shock shifts the demand curve and moves the market to a new equilibrium price and quantity.",
      "The price elasticity of demand measures how much quantity demanded responds to a change in price.",
      "Monetary policy moves the interest rate, which changes investment and aggregate demand.",
      "A minimum wage above the market equilibrium reduces labor demand and raises labor supply.",
      "Firms set prices to maximize profit given the demand curve they face and their marginal cost.",
      "The supply curve slopes upward because marginal cost rises with the quantity supplied.",
      "Consumer surplus is the area between the demand curve and the equilibrium price.",
      "Inflation expectations shape the response of the interest rate to monetary policy.",
      "Housing supply is inelastic in the short run, so demand shocks move prices more than quantities.",
      "The elasticity of labor supply determines how the minimum wage changes employment.",
      "Heterogeneous firms differ in productivity, and the market equilibrium selects which firms enter.",
    ],
    terms: ["market equilibrium", "price elasticity", "supply curve", "demand curve", "monetary policy"],
    equations: ["Q_d(p^*) = Q_s(p^*)", "\\varepsilon = \\frac{\\partial Q}{\\partial p} \\frac{p}{Q}"],
    cited: ["The theory of the firm", "Microeconomic theory", "A monetary history of the United States"],
    ideas: ["the equilibrium price could overshoot after a demand shock if supply is slow to adjust"],
  },
  biology: {
    field: "Biology",
    titles: ["Gene expression in developing neurons", "DNA replication fidelity in bacteria", "Protein folding pathways of a small enzyme", "Natural selection on gene regulatory networks", "The genome of a deep sea microbe"],
    sections: ["Gene expression", "DNA replication", "Protein folding", "Natural selection", "Genome sequencing"],
    sentences: [
      "Gene expression is regulated by transcription factors that bind to the promoter of each gene.",
      "DNA replication copies both strands of the double helix with a low error rate.",
      "Protein folding follows a pathway of intermediate states toward the native structure.",
      "Natural selection acts on variation in gene regulatory networks across populations.",
      "Genome sequencing revealed genes for metabolism under high pressure in the deep sea microbe.",
      "The double helix unwinds at the replication fork, and each strand serves as a template.",
      "Mutations in the promoter changed gene expression without changing the protein.",
      "Chaperone proteins assist protein folding and prevent aggregation in the cell.",
      "The genome contains thousands of genes, and many encode membrane transport proteins.",
      "Transcription and translation turn the DNA sequence into a functional protein.",
      "Natural selection favours mutations that raise fitness in the local environment.",
      "RNA polymerase reads the DNA sequence and produces messenger RNA for each gene.",
    ],
    terms: ["gene expression", "dna replication", "protein folding", "natural selection"],
    equations: ["\\frac{dN}{dt} = rN\\left(1 - \\frac{N}{K}\\right)"],
    cited: ["Molecular biology of the cell", "On the origin of species", "The selfish gene"],
    ideas: ["could protein folding errors explain the slow replication in the deep sea microbe?"],
  },
  philosophy: {
    field: "Philosophy",
    titles: ["Free will and moral responsibility", "Knowledge without certainty", "The argument from personal identity", "Moral realism and disagreement", "What makes an explanation good"],
    sections: ["Free will", "Moral responsibility", "Knowledge", "Personal identity", "Moral realism"],
    sentences: [
      "If determinism is true, it seems that no one has free will, and so no one is morally responsible.",
      "Compatibilists argue that free will is the ability to act on one's own reasons, which determinism allows.",
      "Knowledge requires justified true belief, but Gettier cases show that this is not sufficient.",
      "Personal identity over time may consist in psychological continuity rather than in the same body.",
      "Moral realism holds that there are moral facts that do not depend on what anyone believes.",
      "The argument from disagreement claims that persistent moral disagreement counts against moral realism.",
      "Moral responsibility requires that the agent could have done otherwise, or so the principle claims.",
      "A good explanation unifies many phenomena under a few principles.",
      "The premise that knowledge requires certainty leads to scepticism about the external world.",
      "If personal identity is psychological continuity, then a perfect copy would be the same person.",
      "The objection to the argument is that the first premise begs the question against the compatibilist.",
      "Reasons for action can be moral reasons even if no desire supports them.",
    ],
    terms: ["free will", "moral responsibility", "personal identity", "moral realism"],
    equations: [],
    cited: ["Freedom of the will and the concept of a person", "Is justified true belief knowledge", "Reasons and persons"],
    ideas: ["the copy objection works against psychological continuity only if identity matters"],
  },
  mathematics: {
    field: "Mathematics",
    titles: ["Growth of a logistic sequence", "The decay of an oscillating function", "Bounds on a power series", "A quadratic recurrence and its fixed points", "Convergence of an exponential series"],
    sections: ["Fixed points", "Convergence", "Growth rate", "Power series", "Bounds"],
    sentences: [
      "The function converges to its fixed point for every starting value in the unit interval.",
      "We bound the power series by a geometric series, which proves convergence inside the radius.",
      "The growth rate of the sequence is exponential at first and then slows near the fixed point.",
      "The oscillating function decays because its amplitude is multiplied by an exponential factor.",
      "The fixed points of the quadratic recurrence are the roots of a quadratic polynomial.",
      "Convergence is uniform on compact subsets, so the limit function is continuous.",
      "The derivative at the fixed point is less than one in absolute value, so the fixed point is stable.",
      "The power series has radius of convergence one, and it diverges on the boundary at one point.",
      "Each term of the series is bounded by the corresponding term of an exponential series.",
      "The growth of the function is polynomial, with degree equal to the number of fixed points.",
      "We prove the bound by induction on the degree of the polynomial.",
      "The sequence is monotone and bounded, so it converges by completeness.",
    ],
    terms: ["fixed point", "radius of convergence", "growth rate", "power series"],
    equations: ["y = e^{-x/4} \\cos(2x)", "f(x) = x^3 - 3x + 1", "z = \\sin(x) \\cos(y)", "x_{n+1} = r x_n (1 - x_n)"],
    cited: ["Principles of mathematical analysis", "An introduction to the theory of numbers", "Generatingfunctionology"],
    ideas: ["the decay rate of the oscillating function could be read off its power series"],
  },
  other: {
    field: "Other",
    titles: ["Rhythm and meter in early music", "The architecture of medieval cathedrals", "Map making in the age of exploration", "Color in impressionist painting"],
    sections: ["Rhythm", "Architecture", "Map making", "Color"],
    sentences: [
      "The rhythm of early music follows the meter of the text being sung.",
      "Medieval cathedrals used flying buttresses to carry the weight of tall stone walls.",
      "Map making in the age of exploration combined travellers' reports with astronomical measurement.",
      "Impressionist painters placed pure color side by side and let the eye mix it.",
      "The architecture of the cathedral reflects the liturgy it was built for.",
      "Meter organizes rhythm into regular groups of strong and weak beats.",
      "Early maps show coastlines with care and leave the interior of continents empty.",
      "Color in impressionist painting records light at a moment rather than the object itself.",
    ],
    terms: ["flying buttress", "meter", "impressionist painting"],
    equations: [],
    cited: ["A history of western music", "Gothic architecture and scholasticism"],
    ideas: ["the cathedral's rhythm of bays and the meter of chant may share an origin"],
  },
};

// …and for every other subject in the dictionary (dictionary.ts), titles; the rest of its papers is put together from the
// words the dictionary has for it.
const TITLES: Record<string, string[]> = {
  neuroscience: ["What a single neuron can count", "Spike trains in the sleeping hippocampus", "Synaptic plasticity after a week of practice", "How the visual cortex fills in a gap"],
  psychology: ["Why unfinished tasks stay in mind", "Attention is not a spotlight", "Habit formation in the first sixty days", "The recall of a familiar face"],
  probability: ["How often a random walk comes home", "A coin that remembers", "Markov chains with a long memory", "The last customer in a Poisson queue"],
  statistics: ["Regression with a missing column", "Sample size, honestly", "What a confidence interval does not say", "Correlation in very short time series"],
  networks: ["Small worlds with a few long links", "Which node to remove first", "Rumors on a scale-free network"],
  "computer science": ["A hash table that never grows", "Sorting almost sorted lists", "Consensus with one slow machine", "Caches that forget on purpose"],
  "number theory": ["Gaps between primes, by hand", "Twin primes in arithmetic progressions", "A sieve for very large numbers"],
  topology: ["A Klein bottle in four pieces", "Knots that look the same", "The fundamental group of a pretzel"],
  geometry: ["Tilings with one odd tile", "The curvature of a crumpled sheet", "Sphere packing in small boxes"],
  calculus: ["Where a surface stops rising", "A power series for the impatient", "Integrals with a moving limit"],
  mathematics: ["Fixed points of a quadratic recurrence", "Counting colorings of a graph", "An algebra of small matrices"],
  "machine learning": ["What a small language model forgets", "Gradient descent on a bad day", "A neural network that knows when it is lost"],
  astronomy: ["Weighing a galaxy by its light", "The last orbit of a comet", "Dark matter in small galaxies"],
  "waves and optics": ["Interference from two uneven slits", "How a lens bends a pulse", "Standing waves in a square room"],
  chemistry: ["A catalyst that wears out slowly", "Hydrogen bonds in cold water", "How a crystal starts"],
  engineering: ["A bridge that tells you it is tired", "Gears that do not need oil", "A feedback controller for a small drone"],
  "earth and climate": ["Sea level in a harbor town", "What a glacier leaves behind", "Rainfall over a growing city"],
  genetics: ["Gene expression in developing neurons", "Two copies of the same gene", "Reading a genome out of order"],
  evolution: ["Speciation on two small islands", "Natural selection with a short memory", "The common ancestor of nine finches"],
  ecology: ["Predators in a warming lake", "A food web with one weak link", "Counting trees in a rainforest"],
  medicine: ["Blood pressure in the first year of work", "A clinical trial with no placebo", "The slow recovery of a heart"],
  biology: ["How a cell decides to divide", "Bacteria that share a membrane", "Moths and street light"],
  finance: ["Volatility after the close", "A portfolio of two hundred small bets", "What a bond yield expects"],
  economics: ["Supply and demand in a small town", "The minimum wage, twenty years on", "An auction where nobody lies"],
  logic: ["A truth table with three values", "Paradoxes that go away", "Natural deduction without negation"],
  ethics: ["Blame without free will", "Duties to people who do not exist yet", "Is a promise a kind of debt"],
  "law and politics": ["Voting systems nobody likes", "What a constitution leaves out", "Judges who change their minds"],
  philosophy: ["Knowledge without certainty", "Personal identity after a perfect copy", "Plato on the best kind of doubt"],
  linguistics: ["Vowels that are going missing", "Word order in very short sentences", "How a dialect ends"],
  education: ["Spaced repetition in a real classroom", "What homework is for", "Teaching proof before algebra"],
  literature: ["The narrator who does not know", "Metaphor in late Shakespeare", "Short stories without an ending"],
  music: ["Rhythm and meter in early music", "A chord that will not resolve", "Tuning a piano by ear"],
  art: ["Color in impressionist painting", "The architecture of medieval cathedrals", "Drawing the same hand for a year"],
  history: ["Letters from a small empire", "The winter before the revolution", "What a medieval town threw away"],
};
// (…said with small words only, so that what a paper is about is all it says)
const SAYS = ["There is no A without B.", "A comes first, and B after it.", "What is A, if not B?", "Most of A is also B, though not all.", "We use A to show B.", "Some say that A is B, but it is not.", "B is often seen where A is.", "Where there is less A, there is more B.", "A may be like B, and still not be B.", "Neither A nor B will do on its own."];
export function bankOf(name: string): Bank {
  if (!TITLES[name]) return BANKS[name];
  const s = SUBJECTS.find((x) => x.name === name)!;
  const words = s.words.split(",").map((w) => w.trim()).filter((w) => !w.endsWith("?"));
  const r = rng(words.length * 7919 + name.length);
  const [phrases, single] = [words.filter((w) => w.includes(" ")), words.filter((w) => !w.includes(" "))];
  const pick = () => (r() < 0.65 && phrases.length ? phrases : single.length ? single : phrases)[Math.floor(r() * 997) % (phrases.length && single.length ? Math.min(phrases.length, single.length) : words.length)] ?? words[0];
  return {
    field: s.field,
    titles: TITLES[name],
    sections: [phrases[0] ?? words[0], phrases[1] ?? words[1] ?? words[0], phrases[2] ?? words[2] ?? words[0], "What it is not"].map((w) => w[0].toUpperCase() + w.slice(1)),
    sentences: Array.from({ length: 24 }, (_, i) => {
      const [a, b] = [pick(), pick()];
      const line = SAYS[i % SAYS.length].replace(/\bA\b/g, a).replace(/\bB\b/g, b);
      return line[0].toUpperCase() + line.slice(1);
    }),
    terms: (phrases.length ? phrases : words).slice(0, 5),
    equations: name === "calculus" ? BANKS.mathematics.equations : [],
    cited: [],
    ideas: SAYS.slice(3, 6).map((x) => x.replace(/\bA\b/, pick()).replace(/\bB\b/, pick())),
  };
}

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1);

// The nth title on a subject (one that has run out goes on with the first again: "…, part two").
const PARTS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const titleOf = ({ titles }: Bank, n: number) => titles[n % titles.length] + (n < titles.length ? "" : `, part ${PARTS[Math.floor(n / titles.length) - 1] ?? Math.floor(n / titles.length) + 1}`);

// A LaTeX paper from a field's bank.
export function paperFrom(bank: Bank, r: () => number, n: number, pages = 1): string {
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const title = titleOf(bank, n);
  const sections = [...bank.sections].sort(() => r() - 0.5).slice(0, 3 + Math.floor(r() * 2));
  const para = () =>
    Array.from({ length: 3 + Math.floor(r() * 3) }, () => pick(bank.sentences)).join(" ") + (r() < 0.3 ? ` We call this \\emph{${pick(bank.terms)}}.` : "");
  let body = "";
  sections.forEach((s, i) => {
    body += `\\section{${s}}\n`;
    if (i === 0) body += `\\begin{definition}[${pick(bank.terms)}]\n${pick(bank.sentences)}\n\\end{definition}\n\n`;
    for (let p = 0; p < 2 * pages; p++) body += `${para()}\n\n`;
    if (bank.equations.length && r() < 0.8) body += `\\begin{equation}\n${bank.equations[(n + i) % bank.equations.length]}\n\\label{eq:${i}}\n\\end{equation}\n\n`;
  });
  const sum = bank.equations.length && r() < 0.6 ? ` In short, $${bank.equations[n % bank.equations.length]}$.` : "";
  const bib = bank.cited.map((c, i) => `\\bibitem{b${i}} A. Author. \\emph{${c}}. Press, ${1950 + i * 7}.`).join("\n");
  return `\\documentclass{article}\n\\title{${title}}\n\\begin{document}\n\\maketitle\n\\begin{abstract}\n${para()}${sum}\n\\end{abstract}\n${body}\\begin{thebibliography}{9}\n${bib}\n\\end{thebibliography}\n\\end{document}\n`;
}

// n papers on the given subjects (in turn), over some years, with ideas on some of them, and (own) drafts.
export function writingOf(kinds: string[], n: number, seed = 7, { ideasPer = 0.4, drafts = 0, years = 0, long = false } = {}): Writing {
  const r = rng(seed ^ n);
  const nth = new Map<string, number>();
  const papers: Source[] = [];
  const of: Bank[] = [];
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % kinds.length];
    const bank = bankOf(kind);
    const k = nth.get(kind) ?? 0;
    nth.set(kind, k + 1);
    const latex = paperFrom(bank, r, k, long ? 1 + Math.floor(r() * r() * 9) : 1);
    const ago = years ? (n - i - r() * 0.8) * ((years * 365) / n) : (n - i) * 9;
    papers.push({ id: `paper:demo-${i}`, kind: "paper", title: titleOf(bank, k), field: bank.field, date: Math.round(NOW - ago * DAY), href: `/p/demo-${i}`, latex });
    of.push(bank);
  }
  const ideas: Source[] = [];
  papers.forEach((p, i) => {
    if (r() >= ideasPer) return;
    ideas.push({ id: `idea:demo-${i}`, kind: "idea", title: "", field: of[i].field, date: p.date + 3 * DAY, href: null, text: of[i].ideas[i % of[i].ideas.length], buildsOn: p.id });
  });
  const draftList: Source[] = Array.from({ length: drafts }, (_, i) => {
    const bank = bankOf(kinds[(i + 1) % kinds.length]);
    return { id: `draft:demo-${i}`, kind: "draft", title: `Draft: ${bank.titles[bank.titles.length - 1]}`, field: bank.field, date: NOW - i * DAY, href: null, latex: paperFrom(bank, r, i) };
  });
  return { papers, ideas, drafts: draftList };
}

// The ?demo= presets (development only: the page asks for them only outside production).
export function demoWriting(name: string): Writing | null {
  // someone who mostly writes psychometrics
  if (name === "psychometrics") {
    const p = "psychometrics";
    return writingOf([p, p, "statistics", p, p, "philosophy", p, "education", p, p, "mathematics", p], 34, 11, { drafts: 1, years: 6, long: true });
  }
  // /about's: six subjects, each about half as much written in as the last, so how one grows can be seen
  if (name === "sample") {
    const many: [string, number][] = [["mathematics", 20], ["physics", 11], ["psychology", 6], ["computer science", 4], ["genetics", 2], ["economics", 1]];
    return writingOf(many.flatMap(([kind, n]) => Array.from({ length: n }, () => kind)), 44, 23, { ideasPer: 0, years: 4 });
  }
  // every subject in the dictionary, some of them more than others
  if (name === "mixed") {
    const all = SUBJECTS.map((s) => s.name);
    const more = ["psychology", "physics", "genetics", "mathematics", "machine learning", "history", "astronomy", "music", "economics", "medicine"];
    return writingOf([...all, ...more, ...more.slice(0, 5)], all.length + 45, 13, { drafts: 2, years: 5, long: true });
  }
  const n = Number(name);
  if (!Number.isFinite(n) || n < 0) return null;
  const some = ["psychometrics", "physics", "machine learning", "economics", "genetics", "philosophy", "mathematics", "art", "history", "computer science", "statistics", "astronomy", "ecology", "linguistics"];
  return writingOf(some, Math.min(400, Math.round(n)), 17, { drafts: n > 0 ? 1 : 0, years: n > 1 ? 7 : 0, long: true });
}
