// What a subject looks like: the dictionary, and the sculptures in it. Every subject someone writes about stands in
// their world (\locus) as a sculpture made of dots, shaped like what it's about. All of it is made here, in code.
//
// To add a subject: a line in SUBJECTS. To add a sculpture: a function in SCULPTURES that puts parts on the clay
// (lib/locus/map/sculpt.ts), then see it from three sides on /dev/sculptures.
import { evaluate } from "../../graphs/expr.ts";
import type { FieldName } from "./classify.ts";
import type { Plot } from "./equation.ts";
import { add, between, caster, clamp, Clay, far, mix, noise, smooth, stood, through, turned, type Cast, type Dab, type Rand, type Stand, type Turn, type V3 } from "./sculpt.ts";
import { hashOf, rng } from "./text.ts";

// ---- the dictionary -------------------------------------------------------------------------------------------------
// A line for each subject: its name, its field (whose colors it has), the sculpture that stands for it, and the words
// that say it, with commas between. (lib/locus/map/subjects.ts reads it: plurals and capitals don't matter.) A phrase
// says more than a word does; a word with ? after it says it only weakly. The more specific subject stands first, and
// wins when two fit as well; `general` ones (a whole field) win only when nothing more specific fits half as well.
export type Subject = { name: string; field: FieldName; is: SculptureKey; general?: true; words: string };
export const SUBJECTS: Subject[] = [
  // the mind
  { name: "psychometrics", field: "Psychology", is: "brain", words: "psychometrics, psychometric, item response theory, item response, item difficulty, item discrimination, factor analysis, factor loading, latent trait, latent factor, latent variable, latent ability, reliability, test reliability, validity, construct validity, convergent validity, measurement invariance, measurement model, coefficient alpha, cronbach, rasch, likert, iq, iq score, intelligence test, general intelligence, test score, true score, test information, adaptive testing, differential item functioning, norming, questionnaire?, item?, scale?, construct?, trait?" },
  { name: "neuroscience", field: "Biology", is: "brain", words: "neuroscience, neuron, neuronal, synapse, synaptic, cortex, cortical, prefrontal cortex, visual cortex, hippocampus, amygdala, axon, dendrite, dopamine, serotonin, neurotransmitter, action potential, spike train, neural circuit, neural activity, neural code, brain, brain region, brain imaging, fmri, eeg, connectome, plasticity, synaptic plasticity, nervous system, cerebellum, optogenetics" },
  { name: "psychology", field: "Psychology", is: "brain", general: true, words: "psychology, psychological, psychologist, cognition, cognitive, cognitive load, cognitive bias, working memory, episodic memory, memory, recall, forgetting, attention, perception, executive function, metacognition, mental model, dual process, heuristic?, reaction time, personality, big five, behavior?, behaviour?, emotion, emotional, motivation, intrinsic motivation, anxiety, depression, therapy, psychotherapy, habit, habit formation, willpower, self-control, procrastination, stress, attachment, well-being, happiness, social psychology, intelligence?, zeigarnik effect, zeigarnik, unfinished task, open loop, rumination, flow state, mindfulness, mind?, participant?, feeling?" },
  // chance and data
  { name: "probability", field: "Mathematics", is: "bell", words: "probability, probability theory, probabilistic, central limit theorem, random variable, random walk, normal distribution, gaussian, distribution?, probability distribution, expected value, expectation?, conditional probability, bayes theorem, markov chain, brownian motion, martingale, central limit, law of large numbers, stochastic, stochastic process, poisson, poisson process, binomial, coin flip, dice, percolation, monte carlo, tail bound, concentration inequality" },
  { name: "statistics", field: "Mathematics", is: "scatter", words: "statistics, statistical, regression, linear regression, logistic regression, regression line, least square, estimator, unbiased estimator, confidence interval, hypothesis test, p-value, statistical power, sample size, sample?, variance?, standard deviation, standard error, correlation, covariance, covariate, bayesian, bayesian inference, prior distribution, posterior, likelihood, maximum likelihood, effect size, meta-analysis, anova, causal inference, instrumental variable, outlier, residual, scatter plot, time series, bootstrap, data?" },
  // machines
  { name: "machine learning", field: "Computer Science", is: "net", words: "machine learning, deep learning, reinforcement learning, supervised learning, representation learning, neural network, graph neural network, artificial intelligence, ai, ml, rl, llm, language model, large language model, transformer, attention head, embedding, node embedding, gradient descent, backpropagation, training data, training set, loss function, overfitting, generalization?, classifier, convolutional, generative model, diffusion model, reward model, alignment problem, prompt?, benchmark?, perceptron, activation function, hidden layer, fine-tuning" },
  { name: "networks", field: "Computer Science", is: "net", words: "network, network science, social network, complex network, small world, scale-free, graph theory, random graph, node?, edge?, degree distribution, centrality, betweenness, community detection, clustering coefficient, routing, peer-to-peer, internet, epidemic spreading, connectivity?, shortest path, hub?" },
  { name: "computer science", field: "Computer Science", is: "chip", general: true, words: "computer science, computer, computing, algorithm, sorting algorithm, data structure, time complexity, computational complexity, np-complete, np-hard, polynomial time, hash table, binary search, dynamic programming, priority queue, compiler, programming, programming language, type system, type inference, gradual language, parser, interpreter, operating system, distributed system, distributed consensus, consensus protocol, byzantine, database, query?, concurrency, thread?, cpu, gpu, processor, cache, memory allocation, microchip, transistor, logic gate, software, software engineering, source code, cryptography, cryptographic, encryption, public key, blockchain, turing machine, automaton, finite automaton, halting problem, computation, computable, bit?, byte, program?, code?, protocol?, debugging" },
  // mathematics
  { name: "number theory", field: "Mathematics", is: "primes", words: "number theory, prime, prime number, twin prime, prime gap, prime factor, primality, divisibility, divisor, modular arithmetic, congruence, diophantine, diophantine equation, zeta function, riemann hypothesis, riemann zeta, factorization, integer?, fermat, goldbach, arithmetic progression, quadratic residue, sieve, totient, coprime, gcd, collatz, continued fraction, p-adic, perfect number, fibonacci" },
  { name: "topology", field: "Mathematics", is: "klein", words: "topology, topological, topological space, homotopy, homology, cohomology, manifold, klein bottle, mobius strip, möbius strip, knot, knot theory, knot invariant, fundamental group, euler characteristic, compactness, compact space, simplicial, simplicial complex, open set, covering space, genus?, homeomorphism, orientable" },
  { name: "geometry", field: "Mathematics", is: "torus", words: "geometry, geometric, euclidean, euclidean geometry, hyperbolic geometry, triangle, polygon, polyhedron, circle?, sphere packing, symmetry?, tessellation, tiling, curvature, gaussian curvature, angle?, projective, conic, ellipse, torus, convex, convex hull, lattice point, fractal, geodesic, parallel postulate, pythagorean, compass and straightedge" },
  { name: "calculus", field: "Mathematics", is: "surface", words: "calculus, derivative, partial derivative, integral, integration, differential equation, differential, ordinary differential equation, vector field, vector calculus, gradient?, taylor series, power series, infinite series, series?, convergence?, continuity?, real analysis, laplace transform, fourier series, riemann sum, multivariable, critical point, saddle point, limit?, optimization?, integral equation, antiderivative" },
  { name: "mathematics", field: "Mathematics", is: "rose", general: true, words: "mathematics, mathematical, math, mathematician, algebra, algebraic, abstract algebra, linear algebra, polynomial, matrix, eigenvalue, eigenvector, vector space, group theory, finite group, ring theory, galois, set theory, combinatorics, combinatorial, permutation, conjecture, category theory, recurrence, quadratic recurrence, fixed point, cardinality, bijection, axiom, sequence?, function?, bound?, graph coloring" },
  // matter, and what it's made of
  { name: "astronomy", field: "Physics", is: "galaxy", words: "astronomy, astronomer, astrophysics, cosmology, cosmological, cosmic, galaxy, spiral galaxy, star, stellar, planet, planetary, exoplanet, black hole, neutron star, supernova, dark matter, dark energy, big bang, inflationary, microwave background, telescope, hubble, universe, redshift, nebula, milky way, solar system, orbit?, asteroid, comet, moon?, sun?, light-year, spacecraft" },
  { name: "waves and optics", field: "Physics", is: "waves", words: "optics, optical, wave?, wave equation, wave interference, interference pattern, interference?, diffraction, diffraction grating, refraction, lens, laser, double slit, wavelength, polarization, standing wave, sound wave, acoustics, photonic, prism, light wave, electromagnetic wave, dispersive medium, wave propagation, superposition?, resonance?, frequency?, light?, holography" },
  { name: "chemistry", field: "Physics", is: "molecule", words: "chemistry, chemical, chemist, molecule, molecular, chemical reaction, reaction rate, reaction?, catalyst, catalysis, acid, base?, covalent, covalent bond, ionic, hydrogen, hydrogen bond, carbon atom, oxygen, organic chemistry, polymer, solvent, solution?, oxidation, periodic table, stoichiometry, crystal, crystallization, compound, electrochemistry, electrolyte, spectroscopy, titration, synthesis?, benzene" },
  { name: "physics", field: "Physics", is: "atom", general: true, words: "physics, physicist, physical?, quantum, quantum mechanics, quantum state, quantum tunnelling, quantum tunneling, quantum field, wave function, particle, particle physics, electron, proton, atom, atomic, nucleus, nuclear, energy?, energy conservation, kinetic energy, potential energy, momentum, angular momentum, relativity, special relativity, general relativity, spacetime, force?, gravity, gravitational, electric field, magnetic field, electromagnetism, electromagnetic, electric charge, charge distribution, charge?, photon, thermodynamics, thermodynamic, entropy, statistical mechanics, classical mechanics, spin?, mass?, velocity, acceleration, oscillator, coupled oscillator, pendulum, hamiltonian, lagrangian, schrödinger, boson, fermion, superconductivity, uncertainty principle, conductor, field line, heat?" },
  { name: "engineering", field: "Other", is: "gear", words: "engineering, engineer, mechanical, mechanical engineering, civil engineering, electrical engineering, machine?, machinery, robot, robotics, control system, control theory, feedback controller, bridge, load-bearing, torque, motor, engine, gear, gearbox, sensor, actuator, manufacturing, turbine, drone, autopilot, hydraulic, steel, prototype, aerodynamics, aircraft, 3d printing" },
  { name: "earth and climate", field: "Other", is: "globe", words: "climate, climate change, climate model, earth, earth science, ocean, atmosphere, atmospheric, geology, geological, geography, weather, weather forecast, carbon emission, greenhouse gas, global warming, plate tectonics, tectonic, earthquake, sea level, glacier, volcano, volcanic, hydrology, soil, mineral, rainfall, drought, continent, coastline, map making, latitude" },
  // living things
  { name: "genetics", field: "Biology", is: "helix", words: "genetics, genetic, gene, gene expression, gene regulatory, dna, dna replication, rna, messenger rna, genome, genome sequencing, genomic, crispr, chromosome, mutation, transcription, transcription factor, promoter, heredity, allele, genotype, phenotype, epigenetic, double helix, nucleotide, sequencing" },
  { name: "evolution", field: "Biology", is: "tree", words: "evolution, evolutionary, evolutionary biology, natural selection, sexual selection, species, speciation, phylogenetic, phylogeny, common ancestor, tree of life, fitness landscape, adaptation, darwin, extinction, fossil, mutation rate, kin selection" },
  { name: "ecology", field: "Biology", is: "tree", words: "ecology, ecological, ecosystem, biodiversity, habitat, predator, prey, food web, population dynamics, carrying capacity, invasive species, keystone species, coral reef, forest, rainforest, conservation?, pollinator, wetland, biomass, niche" },
  { name: "medicine", field: "Biology", is: "heart", words: "medicine, medical, clinical, clinical trial, patient, disease, heart, heart disease, cardiac, cardiovascular, blood, blood pressure, anatomy, anatomical, surgery, surgical, hospital, diagnosis, symptom, physician, doctor, drug, dose, vaccine, infection, cancer, tumor, tumour, epidemiology, public health, diabetes, immune system, antibody, pharmacology, health, treatment?, lung, artery" },
  { name: "biology", field: "Biology", is: "helix", general: true, words: "biology, biological, biologist, molecular biology, cell, cell division, cell membrane, stem cell, protein, protein folding, enzyme, organism, membrane, metabolism, metabolic, bacteria, bacterial, microbe, microbial, virus, photosynthesis, mitochondria, tissue, insect, moth, plant?, animal?, chaperone protein, amino acid, fitness?" },
  // people
  { name: "finance", field: "Economics", is: "candles", words: "finance, financial, financial market, stock, stock market, stock price, share price, portfolio, option pricing, black-scholes, hedge, hedge fund, volatility, asset, asset pricing, investor, investment, trading, trader, bond, bond yield, risk premium, bank, banking, credit, debt, arbitrage, dividend, capital market, cryptocurrency, bitcoin, market crash, efficient market" },
  { name: "economics", field: "Economics", is: "crossing", general: true, words: "economics, economic, economist, economy, supply and demand, supply curve, demand curve, demand shock, supply?, demand, market?, market equilibrium, equilibrium price, price?, price elasticity, elasticity, inflation, inflation expectation, monetary policy, interest rate, fiscal policy, central bank, gdp, labor market, labour market, labor supply, minimum wage, wage, tax, tariff, trade?, consumer, consumer surplus, marginal cost, firm, utility function, welfare, game theory, nash equilibrium, auction, externality, public good, unemployment, monopoly, incentive, productivity, inequality?" },
  // thought
  { name: "logic", field: "Philosophy", is: "truth", words: "logic, logical, propositional logic, first-order logic, predicate logic, modal logic, formal logic, truth table, truth value, truth tree, syllogism, deduction, deductive, inference rule, satisfiability, tautology, formal system, completeness theorem, incompleteness, incompleteness theorem, gödel, godel, paradox, liar paradox, natural deduction, sequent calculus, contradiction, quantifier, negation" },
  { name: "ethics", field: "Philosophy", is: "labyrinth", words: "ethics, ethical, moral, morality, moral responsibility, moral realism, moral fact, moral reason, utilitarianism, utilitarian, deontology, consequentialism, kantian, categorical imperative, virtue, virtue ethics, trolley problem, metaethics, duty, altruism, wrongdoing, blame, animal welfare" },
  { name: "law and politics", field: "Philosophy", is: "scales", words: "law?, legal, court, supreme court, constitution, constitutional, justice, democracy, democratic, election, vote, voter, voting, voting system, government, political, politics, political philosophy, human rights, legislation, legislature, parliament, international relations, judge, citizen, citizenship, statute, contract?, liberty, sovereignty, policy?, state power" },
  { name: "philosophy", field: "Philosophy", is: "column", general: true, words: "philosophy, philosophical, philosopher, epistemology, epistemic, metaphysics, metaphysical, free will, determinism, compatibilist, compatibilism, consciousness, qualia, knowledge?, justified true belief, belief?, gettier, ontology, existence, phenomenology, kant, plato, aristotle, socrates, descartes, nietzsche, stoicism, stoic, existentialism, personal identity, psychological continuity, philosophy of mind, realism, skepticism, scepticism, thought experiment, meaning of life, premise, argument?" },
  // what people make, and keep
  { name: "linguistics", field: "Other", is: "speech", words: "linguistics, linguistic, linguist, language, natural language, grammar, grammatical, syntax, syntactic, phonology, phoneme, phonetics, morphology, semantics, pragmatics, vowel, consonant, dialect, accent, word order, speech, speech act, translation, bilingual, pronunciation, lexicon, vocabulary, etymology, writing system, alphabet, noun, verb, sign language, sentence?" },
  { name: "education", field: "Other", is: "book", words: "education, educational, teaching, teacher, student, classroom, curriculum, school, pedagogy, learning?, learner, spaced repetition, retrieval practice, tutoring, tutor, homework, exam, grading, university, literacy, instruction, lecture, textbook, study habit, mastery learning, growth mindset, class size" },
  { name: "literature", field: "Other", is: "book", words: "literature, literary, literary theory, novel, novelist, poem, poetry, poet, fiction, science fiction, narrative, narrator, shakespeare, author?, reader?, prose, metaphor, tragedy, epic, short story, character?, plot?, book?, storytelling" },
  { name: "music", field: "Other", is: "ring", words: "music, musical, musician, melody, harmony, chord, rhythm, meter?, song, composer, tuning, pitch, timbre, guitar, piano, violin, octave, jazz, orchestra, symphony, music theory, polyrhythm, chant, audio, sound?" },
  { name: "art", field: "Other", is: "ring", words: "art, artist, artwork, painting, painter, impressionist, impressionist painting, aesthetic, aesthetics, color theory, drawing, sculpture, museum, photography, film, cinema, architecture, architectural, cathedral, typography, visual art, perspective?, design?, color?, dance, theatre, theater" },
  { name: "history", field: "Other", is: "hourglass", general: true, words: "history, historical, historian, historiography, century, ancient, antiquity, medieval, middle ages, empire, roman, roman empire, rome, war, world war, cold war, civil war, revolution, french revolution, industrial revolution, civilization, archaeology, archaeological, colonial, colonialism, renaissance, dynasty, treaty, monarchy, king, archive?, age of exploration, silk road, bronze age" },
];
// What stands for a field, for a subject of someone's own that the dictionary hasn't got ("skill ceiling", in
// mathematics): in turn, so two of them don't look the same.
export const OF_FIELD: Record<FieldName, SculptureKey[]> = {
  Mathematics: ["rose", "torus", "surface", "klein"],
  Physics: ["atom", "waves"],
  "Computer Science": ["chip", "net"],
  Economics: ["crossing", "candles"],
  Biology: ["helix", "tree"],
  Psychology: ["brain"],
  Philosophy: ["column", "labyrinth"],
  Other: ["sphere"],
};

// ---- the sculptures -------------------------------------------------------------------------------------------------
// What a sculpture may ask for: a seeded draw, the subtopics of its subject (strongest first), an equation from its
// papers. What it gives back: where its middle is and how far it reaches, how it's turned at rest, places its papers
// may sit (none given: on its own points), and where each subtopic's branch ends.
export type Ask = { r: Rand; parts: string[]; plot: Plot | null };
export type Made = Stand & { seats?: V3[]; tips?: V3[] };
type Sculptor = (c: Clay, ask: Ask) => Made;

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const line = (n: number, f: (t: number) => V3): V3[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const spin = (a: number, r: number, y = 0): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];

// Waves of one length in every direction, added up: the lines where they cancel wind and fork like the furrows of a
// brain. How far a place is from the nearest furrow (about: the value there over how fast it changes).
function furrows(r: Rand, length: number, n = 13) {
  const k = TAU / length;
  const W = new Float64Array(n * 4);
  for (let i = 0; i < n; i++) {
    const h = 2 * r() - 1;
    const a = TAU * r();
    const s = Math.sqrt(1 - h * h);
    W.set([s * Math.cos(a) * k, h * k, s * Math.sin(a) * k, TAU * r()], i * 4);
  }
  const least = k * Math.sqrt(n) * 0.16;
  return (x: number, y: number, z: number) => {
    let [v, gx, gy, gz] = [0, 0, 0, 0];
    for (let i = 0; i < n * 4; i += 4) {
      const t = W[i] * x + W[i + 1] * y + W[i + 2] * z + W[i + 3];
      const s = Math.sin(t);
      v += Math.cos(t);
      gx += W[i] * s;
      gy += W[i + 1] * s;
      gz += W[i + 2] * s;
    }
    return Math.abs(v) / (Math.sqrt(gx * gx + gy * gy + gz * gz) + least);
  };
}
// How far (x, y) is from a line of places.
function near(x: number, y: number, path: [number, number][]) {
  let best = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [[ax, ay], [bx, by]] = [path[i], path[i + 1]];
    const [dx, dy] = [bx - ax, by - ay];
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}
// A value that goes round: given every 360/n degrees, eased between.
function round(values: number[]) {
  const n = values.length;
  return (a: number) => {
    const s = ((((a / TAU) * n) % n) + n) % n;
    const i = Math.floor(s);
    const t = s - i;
    return mix(values[i], values[(i + 1) % n], t * t * (3 - 2 * t));
  };
}

// A brain, seen from its left side, and the nerves that hang from it: one main branch for each subtopic.
const brain: Sculptor = (c, { r, parts }) => {
  const furrow = furrows(r, 0.26);
  const outline = round([1, 1.03, 1.02, 1, 1.03, 1.07, 1.03, 0.86, 0.66, 0.62, 0.7, 0.88]); // (from the back, over the top, to the front)
  const central: [number, number][] = [[0.12, 0.6], [0.05, 0.4], [-0.03, 0.22], [-0.09, 0.08]];
  const lateral: [number, number][] = [[-0.5, -0.17], [-0.24, -0.06], [0.06, 0.0], [0.3, 0.12]];
  const behind: [number, number][] = [[0.42, 0.5], [0.5, 0.28], [0.52, 0.1]];
  const lobe = { at: [-0.08, -0.215] as [number, number], out: 0.335, r: [0.47, 0.2, 0.215] as V3, turn: 0.24 }; // the temporal lobe
  const [tc, ts] = [Math.cos(lobe.turn), Math.sin(lobe.turn)];
  const groove = (x: number, y: number, z: number) => smooth(0.001, 0.03, furrow(x, y, z)); // (0 where two folds meet, 1 on top of one)
  // each lobe its own color, in patches that run into each other: warm in front, cool behind, violet below
  const paint = (d: Dab, rand: Rand, low: boolean) => {
    const front = d.x < mix(-0.11, 0.11, smooth(0.05, 0.6, d.y));
    let h = low ? mix(-0.52, -0.2, smooth(-0.5, 0.3, d.x)) : front ? mix(0.95, 0.42, smooth(-0.75, 0.05, d.x)) : mix(0.12, -1, smooth(0.14, 0.66, d.x));
    if (!low) h = mix(h, front ? 0.5 : -0.75, smooth(0.0, -0.2, d.y));
    h += 0.75 * noise(d.x * 3.1 + 9, d.y * 3.1, d.z * 3.1) * noise(d.x * 7, d.y * 7 + 3, d.z * 7) + 0.28 * noise(d.x * 5, d.y * 5, d.z * 5 + 8);
    const odd = rand();
    d.hue = odd < 0.15 ? rand() * 2 - 1 : h + (rand() - 0.5) * 0.42;
    d.white = odd > 0.84 ? 0.75 : 0.42 * rand() * rand();
    d.lum = (0.2 + 1.2 * d.w * d.w) * (0.75 + 0.5 * rand());
    if (rand() < 0.36) {
      // its edge is soft: some points stand off it
      const off = 0.065 * rand() * rand();
      d.off = true;
      d.x += d.nx * off;
      d.y += d.ny * off;
      d.z += d.nz * off;
    }
  };
  for (const s of [1, -1]) {
    c.sheet(
      (u, v) => {
        const [th, a] = [Math.PI * mix(0.006, 0.994, u), TAU * v];
        const [ct, st] = [Math.cos(th), Math.sin(th)];
        const k = outline(a) * Math.pow(st, 0.84);
        const [x, y] = [0.77 * k * Math.cos(a), 0.56 * k * Math.sin(a)];
        const wide = 0.4 * (1 - 0.26 * smooth(0, -0.8, x) - 0.16 * smooth(0.3, 0.8, x)) * (1 - 0.16 * smooth(0, -0.35, y));
        const z = ct > 0 ? 0.175 + wide * Math.pow(ct, 0.9) : 0.175 - 0.162 * Math.pow(-ct, 0.5);
        const out = ct > 0 ? wide : 0.16;
        const [nx, ny, nz] = [x / 0.6, y / 0.31, (z - 0.175) / (out * out) / 1.6];
        const l = Math.hypot(nx, ny, nz) || 1;
        let ridge = groove(x, y, z * s + s * 2);
        if (ct > -0.2) ridge = Math.min(ridge, smooth(0.004, 0.045, near(x, y, central)), smooth(0.006, 0.05, near(x, y, lateral)), smooth(0.002, 0.035, near(x, y, behind)));
        const dip = 0.075 * (ridge - 1);
        return [x + (nx / l) * dip, y + (ny / l) * dip, s * (z + (nz / l) * dip), ridge];
      },
      { grid: [100, 230], from: [0, 0, 0.175 * s], dense: 1.7, weigh: (u) => (u > 0.56 ? 0.16 : 1), fuzz: 0.004, paint: (d, rand) => {
        // (what's under the temporal lobe isn't seen)
        const [x, y] = [d.x - lobe.at[0], d.y - lobe.at[1]];
        const [lx, ly] = [x * tc + y * ts, y * tc - x * ts];
        if ((lx / lobe.r[0]) ** 2 + (ly / lobe.r[1]) ** 2 + ((d.z * s - lobe.out) / lobe.r[2]) ** 2 < 0.82) return false;
        paint(d, rand, false);
      } },
    );
    c.sheet(
      (u, v) => {
        const [th, a] = [Math.PI * mix(0.01, 0.99, u), TAU * v];
        const p: V3 = [-Math.cos(th), Math.sin(th) * Math.cos(a), Math.sin(th) * Math.sin(a)];
        const taper = 1 - 0.14 * p[0];
        const [x, y, z] = [p[0] * lobe.r[0], p[1] * lobe.r[1] * taper, p[2] * lobe.r[2] * taper];
        const ridge = groove(x, y + 3, z * s);
        const k = 1 + 0.2 * (ridge - 1);
        return [lobe.at[0] + (x * tc - y * ts) * mix(1, k, 0.3), lobe.at[1] + (x * ts + y * tc) * k, s * (lobe.out + z * k), ridge];
      },
      { grid: [90, 90], from: [lobe.at[0], lobe.at[1], lobe.out * s], dense: 1.7, fuzz: 0.004, paint: (d, rand) => {
        if (d.nz * s < -0.35) return false; // (its inner side is against the rest)
        paint(d, rand, true);
      } },
    );
    // the cerebellum, tucked under the back: finely lined, paler
    c.sheet(
      (u, v) => {
        const [th, a] = [Math.PI * mix(0.02, 0.98, u), TAU * v];
        const leaf = 0.5 + 0.5 * Math.cos(th * 30 + 1.5 * Math.sin(a * 2 + 0.6));
        const k = 1 + 0.08 * (leaf - 1);
        const p = turned([Math.sin(th) * Math.cos(a) * 0.29 * k, Math.cos(th) * 0.175 * k, Math.sin(th) * Math.sin(a) * 0.25 * k], [0, 0, -0.32]);
        return [0.45 + p[0], -0.36 + p[1], s * 0.16 + p[2], leaf];
      },
      { grid: [110, 40], from: [0.45, -0.36, 0.16 * s], dense: 1.5, fuzz: 0.004, paint: (d, rand) => {
        if (d.z * s < 0.02) return false;
        d.lum = (0.12 + 1.0 * d.w) * (0.7 + 0.6 * rand());
        d.white = 0.34 + 0.3 * rand();
        d.hue = -0.7 + 0.9 * noise(d.x * 5, d.y * 5, d.z * 5) + 0.4 * (rand() - 0.5) + (rand() < 0.1 ? 0.9 : 0);
      } },
    );
  }
  // the stem, the cord with its segments, and the roots that leave it
  const down = through([[0.1, -0.12, 0], [0.12, -0.36, 0], [0.19, -0.62, 0], [0.16, -0.98, 0.03], [0.04, -1.5, 0.02], [-0.01, -2.0, -0.03], [0.03, -2.5, 0]], 120);
  const cord = down.slice(38);
  c.tube(down.slice(0, 44), (t) => mix(0.15, 0.068, smooth(0.1, 0.95, t)) + 0.055 * Math.exp(-(((t - 0.42) / 0.15) ** 2)), { dense: 1.6, hue: 0, spread: 0.12, lum: 1.25, white: 0.04, fuzz: 0.008, inside: 0.12, deep: 0.08 });
  const seg = 26;
  const hues = Array.from({ length: seg }, () => (r() < 0.4 ? (r() * 2 - 1) * 0.95 : (r() - 0.5) * 0.6));
  c.tube(cord, (t) => mix(0.064, 0.02, t) * (0.84 + 0.34 * Math.abs(Math.sin(t * seg * Math.PI))), { dense: 2.2, fuzz: 0.006, inside: 0.2, deep: 0.05, paint: (d, rand) => {
    const k = Math.min(seg - 1, Math.floor(d.u * seg));
    d.hue = hues[k] + (rand() - 0.5) * 0.35;
    d.white = rand() < 0.25 ? 0.85 : 0.1;
    d.lum = 0.8 + 0.6 * rand();
  } });
  // the nerves: strings of single dots, most of them white, some of the way in color
  const tips: V3[] = [];
  const nerve = (path: V3[], hue: number, lum = 1, every = 0.024) => {
    const [from, to] = [r(), 0.12 + 0.2 * r()];
    c.string(path, { every, bead: 0.0016, hue, spread: 0.12, size: 0.95, paint: (d, rand) => {
      const lit = Math.abs(d.u - from) < to;
      d.white = lit ? 0.12 : 0.82;
      d.lum = lum * (0.45 + 0.75 * Math.abs(Math.sin(d.u * 57 + hue * 9))) * (0.8 + 0.4 * rand());
    } });
  };
  const n = Math.max(7, Math.min(12, parts.length));
  c.group(0.1, () => {
    for (let i = 0; i < seg; i++) {
      const at = cord[Math.round(((i + 0.5) / seg) * (cord.length - 1))];
      const len = 0.17 * (1 - (0.55 * i) / seg);
      for (const s of [1, -1]) {
        const a = (i % 2 ? 0.5 : -0.4) + (s > 0 ? 0 : Math.PI);
        nerve(line(6, (t) => [at[0] + Math.cos(a) * len * t, at[1] - 0.09 * t * t, at[2] + Math.sin(a) * len * t]), hues[i], 1.1, 0.016);
      }
    }
    // a branch goes out, bends over and hangs; it forks on the way, and its forks fork
    const grow = (from: V3, a: number, reach: number, drop: number, hue: number, level: number): V3 => {
      const [w1, w2, w3] = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.6, (r() - 0.5) * 0.5];
      const out = (k: number, w: number, y: number): V3 => add(from, [Math.cos(a + w) * reach * k, y, Math.sin(a + w) * reach * k]);
      const path = through([from, out(0.3, w1 * 0.4, level ? -drop * 0.08 : 0.02), out(0.66, w1, -drop * 0.24), out(0.9, w2, -drop * 0.6), out(0.94 + 0.1 * r(), w3, -drop)], 36);
      nerve(path, hue, level ? 0.85 : 1.15);
      if (level === 0) nerve(path.map((p, k) => add(p, [0.016 * Math.sin(k * 0.5), 0.018 + 0.01 * Math.cos(k * 0.4), 0.016 * Math.cos(k * 0.6)])), hue, 0.8);
      const forks = level === 0 ? 7 : level === 1 ? 3 : 0;
      for (let k = 0; k < forks; k++) {
        const t = level ? 0.35 + 0.22 * k : 0.16 + 0.115 * k;
        const p = path[Math.round(t * 36)];
        grow(p, a + (k % 2 ? 1 : -1) * (0.35 + 0.8 * r()), reach * (0.5 - 0.04 * k) * (0.7 + 0.5 * r()), drop * (0.62 - 0.05 * k) * (0.8 + 0.5 * r()), hue, level + 1);
      }
      return path[36];
    };
    for (let i = 0; i < n; i++) {
      const t0 = 0.04 + (0.8 * i) / n;
      const from = cord[Math.round(t0 * (cord.length - 1))];
      const end = grow(from, i * GOLDEN + 0.3, (1.05 - 0.05 * i) * (0.85 + 0.25 * r()), 1.0 * (1 - t0 * 0.55), (r() * 2 - 1) * 0.9, 0);
      if (i < parts.length) tips.push(end);
    }
    // down the neck, beside the cord
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4;
      const [w, x] = [0.09 + 0.05 * r(), 0.17];
      nerve(through([[x + Math.cos(a) * 0.24, -0.4, Math.sin(a) * 0.22], [x + Math.cos(a) * (w + 0.09), -0.6, Math.sin(a) * (w + 0.07)], [x + Math.cos(a) * (w + 0.05), -0.85, Math.sin(a) * (w + 0.05)], [x - 0.03 + Math.cos(a) * (w + 0.2), -1.15, Math.sin(a) * (w + 0.18)]], 26), -0.4 + 0.8 * r());
    }
  });
  const seats: V3[] = [];
  while (seats.length < 500) {
    const p: V3 = [(r() * 2 - 1) * 0.7, (r() * 2 - 1) * 0.5, (r() * 2 - 1) * 0.5];
    const d = Math.hypot(p[0] / 0.7, p[1] / 0.5, p[2] / 0.5);
    if (d < 1 && d > 0.55 && p[1] > -0.3) seats.push(p);
  }
  return { centre: [0, -0.88, 0], reach: 1.24, seats, tips };
};

// The normal curve as a hill, its rings a standard deviation apart, and the sample it came from scattered below.
const bell: Sculptor = (c) => {
  const s = 0.4;
  const h = (x: number, z: number) => 1.35 * Math.exp(-(x * x + z * z) / (2 * s * s));
  c.sheet(
    (u, v) => {
      const d = 1.25 * u;
      const p = spin(TAU * v, d);
      return [p[0], h(p[0], p[2]), p[2], d / s];
    },
    { grid: [60, 72], from: [0, -4, 0], fuzz: 0.005, paint: (d, r) => {
      const ring = d.w > 0.5 && Math.abs(d.w - Math.round(d.w)) < 0.03;
      const mesh = Math.abs(((d.v * 36) % 1) - 0.5) > 0.46 || Math.abs(((d.u * 26) % 1) - 0.5) > 0.45;
      d.hue = mix(-0.8, 0.75, smooth(0, 1.3, d.y)) + (r() - 0.5) * 0.26;
      d.lum = ring ? 1.5 : mesh ? 1.1 : 0.55 + 0.25 * smooth(0, 1, d.y);
      d.white = ring ? 0.45 : r() < 0.07 ? 0.8 : 0.05;
    } },
  );
  c.disc([0, -0.012, 0], 0, 1.25, { thin: false, flip: true, dense: 0.5, hue: -0.8, lum: 0.55 });
  const across = (t: number, k: number): V3 => { const x = mix(-1.4, 1.4, t); return k ? [x, h(x, 0) + 0.008, 0] : [0, h(0, x) + 0.008, x]; };
  c.group(0.055, () => {
    c.tube(line(90, (t) => across(t, 1)), 0.009, { white: 0.6, lum: 1.2, hue: 0.4 });
    c.tube(line(90, (t) => across(t, 0)), 0.007, { white: 0.4, lum: 1, hue: 0.4 });
  });
  c.group(0.16, () =>
    c.mist(1, (d, _u, _v, r) => {
      const k = Math.min(1.5, s * Math.sqrt(-2 * Math.log(Math.max(1e-4, r()))));
      const p = spin(TAU * r(), k);
      [d.x, d.y, d.z] = [p[0], -0.1 - 0.5 * r() * Math.exp(-(k * k) / 0.5), p[2]];
      d.hue = -0.5 + 0.9 * r();
      d.lum = 0.85;
      d.white = r() < 0.2 ? 0.8 : 0.1;
    }),
  );
  return { centre: [0, 0.4, 0], reach: 1.3, seats: line(300, (t) => { const p = spin(t * 300 * GOLDEN, 1.05 * Math.sqrt(t)); return [p[0], h(p[0], p[2]) + 0.03, p[2]]; }) };
};

// Data, each a small ball, round the plane that fits it, and how far each falls from it.
const scatter: Sculptor = (c, { r }) => {
  const fit = (x: number, z: number) => 0.62 * x + 0.2 * z;
  const seats: V3[] = [];
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-6, r()))) * Math.cos(TAU * r());
  c.sheet((u, v) => { const [x, z] = [mix(-1, 1, u), mix(-0.75, 0.75, v)]; return [x, fit(x, z), z]; }, { grid: [40, 30], thin: true, dense: 0.55, from: [0, -9, 0], paint: (d, rand) => {
    const mesh = Math.max(Math.abs(((d.u * 12) % 1) - 0.5), Math.abs(((d.v * 9) % 1) - 0.5)) > 0.46;
    d.lum = mesh ? 1.1 : 0.3;
    d.hue = mix(-0.5, 0.3, d.u) + (rand() - 0.5) * 0.2;
  } });
  for (let i = 0; i < 90; i++) {
    const [x, z] = [clamp(gauss() * 0.5, -1, 1), clamp(gauss() * 0.42, -0.8, 0.8)];
    const off = gauss() * 0.2;
    const p: V3 = [x, fit(x, z) + off, z];
    seats.push(p);
    c.ball(p, 0.034 + 0.02 * r(), { dense: 2.6, hue: clamp(off * 2.6, -0.9, 0.9), lum: 1.3, white: 0.12 });
    c.string([p, [x, fit(x, z), z]], { every: 0.022, dense: 1.6, hue: clamp(off * 2.6, -0.9, 0.9), lum: 0.8, white: 0.3 });
  }
  c.group(0.08, () => {
    const o: V3 = [-1.08, -0.92, 0.82];
    for (const to of [[1.12, -0.92, 0.82], [-1.08, 0.95, 0.82], [-1.08, -0.92, -0.85]] as V3[]) c.wire(line(20, (t) => between(o, to, t)), { white: 0.7, lum: 1.1 });
    for (let i = 1; i <= 8; i++) {
      c.wire([[-1.08 + i * 0.26, -0.92, 0.82], [-1.08 + i * 0.26, -0.96, 0.82]], { white: 0.7, dense: 3 });
      c.wire([[-1.08, -0.92 + i * 0.22, 0.82], [-1.12, -0.92 + i * 0.22, 0.82]], { white: 0.7, dense: 3 });
    }
  });
  return { centre: [0, 0, 0], reach: 1.2, rest: [-0.35, 0, 0], seats };
};

// A processor on its board: the die in the middle, its pins, the traces fanning out to vias and parts, the layers under.
const chip: Sculptor = (c, { r }) => {
  const seats: V3[] = [];
  c.box([0, 0, 0], [1, 0.03, 1], { edge: 0.12, lum: 0.42, hue: 0.12, spread: 0.12, dense: 0.62 });
  c.box([0, 0.1, 0], [0.4, 0.05, 0.4], { edge: 0.22, lum: 0.75, hue: -0.25, spread: 0.1, dense: 1.1 });
  c.box([0, 0.175, 0], [0.25, 0.028, 0.25], { edge: 0.3, lum: 0.7, hue: 0.3, dense: 1.2 });
  // the die: a floor plan of lit cells
  const plan = Array.from({ length: 100 }, () => r());
  c.sheet((u, v) => [mix(-0.235, 0.235, u), 0.206, mix(-0.235, 0.235, v)], { grid: [4, 4], dense: 5, from: [0, -3, 0], fuzz: 0.002, paint: (d, rand) => {
    const [i, j] = [Math.floor(d.u * 10), Math.floor(d.v * 10)];
    const [a, b] = [(d.u * 10) % 1, (d.v * 10) % 1];
    if (Math.min(a, b, 1 - a, 1 - b) < 0.12) return false;
    const p = plan[i * 10 + j];
    d.hue = p < 0.5 ? 0.65 * (p * 4 - 1) : -0.5 + p * 0.3;
    d.lum = 0.5 + 1.3 * p;
    d.white = p > 0.82 ? 0.7 : 0.1 * rand();
  } });
  const pins = 15;
  c.group(0.33, () => {
    for (let side = 0; side < 4; side++) {
      const at = (along: number, out: number, y: number): V3 => turned([along, y, -out], [(side * Math.PI) / 2, 0, 0]);
      for (let k = 0; k < pins; k++) {
        const m = k - (pins - 1) / 2;
        const a0 = m * 0.05;
        const hue = 0.75 * Math.sin(k * 1.7 + side * 2.1);
        // its leg
        c.tube([at(a0, 0.4, 0.1), at(a0, 0.445, 0.095), at(a0, 0.46, 0.045), at(a0, 0.5, 0.036)], 0.0085, { dense: 3.4, white: 0.55, lum: 1.3 });
        // its trace: out, off at an angle, and out again
        const fan = m * 0.118;
        const bend = 0.53 + 0.016 * (pins / 2 - Math.abs(m));
        const turnAt = bend + Math.abs(fan - a0);
        const end = Math.max(turnAt + 0.03, r() < 0.45 ? 0.965 : 0.72 + 0.2 * r());
        if (Math.abs(fan) > 0.95) continue;
        const path = [at(a0, 0.5, 0.036), at(a0, bend, 0.036), at(fan, Math.min(0.97, turnAt), 0.036), at(fan, Math.min(0.97, end), 0.036)];
        c.wire(path, { dense: 1.6, hue, spread: 0.08, lum: 1.25, white: 0.12, size: 1.05 });
        const tip = path[3];
        if (end > 0.95) c.box(at(fan, 0.965, 0.036), side % 2 ? [0.03, 0.006, 0.017] : [0.017, 0.006, 0.03], { edge: 0.2, dense: 5, white: 0.5, hue: 0.8, lum: 1.2 });
        else {
          c.wire(line(16, (t) => add(tip, spin(t * TAU, 0.02))), { dense: 4, white: 0.6, lum: 1.3 });
          c.string([tip, add(tip, [0, -0.44, 0])], { every: 0.02, dense: 1.1, hue, lum: 0.75, white: 0.3 });
          seats.push(add(tip, [0, 0.02, 0]));
        }
      }
    }
  });
  // the parts round it
  const spots: [number, number][] = [[0.72, 0.72], [-0.72, 0.72], [0.72, -0.72], [-0.72, -0.72]];
  spots.forEach(([x, z], i) => {
    if (i % 2) {
      for (const [dx, dz] of [[-0.08, 0], [0.09, 0.05], [0.0, -0.13]]) c.can([x + dx, 0.13, z + dz], 0.055, 0.1, { dense: 1.7, hue: -0.6, lum: 1, white: 0.1 });
    } else {
      c.box([x, 0.07, z], [0.16, 0.035, 0.1], { edge: 0.3, dense: 1.4, hue: 0.55, lum: 0.9 });
      for (let k = -3; k <= 3; k++) for (const s of [1, -1]) c.tube([[x + k * 0.042, 0.06, z + s * 0.1], [x + k * 0.042, 0.035, z + s * 0.135]], 0.007, { dense: 4, white: 0.6, lum: 1.2 });
    }
    seats.push([x, 0.16, z]);
  });
  // the layers underneath
  for (const [y, h] of [[-0.22, -0.4], [-0.42, 0.45]]) {
    c.box([0, y, 0], [1, 0.012, 1], { edge: 0.3, lum: 0.5, hue: h, dense: 0.42 });
    c.group(0.05, () => {
      for (let i = 0; i < 26; i++) {
        const [x, z] = [mix(-0.9, 0.9, r()), mix(-0.9, 0.9, r())];
        const [dx, dz] = r() < 0.5 ? [0.35 * (r() - 0.5) * 3, 0] : [0, 0.35 * (r() - 0.5) * 3];
        const e: V3 = [clamp(x + dx, -0.95, 0.95), y - 0.014, clamp(z + dz, -0.95, 0.95)];
        c.wire([[x, y - 0.014, z], e, [clamp(e[0] + 0.1, -0.95, 0.95), y - 0.014, clamp(e[2] + 0.1, -0.95, 0.95)]], { hue: h + (r() - 0.5) * 0.6, lum: 0.9 });
      }
    });
  }
  return { centre: [0, -0.08, 0], reach: 1.3, rest: [0.42, -0.86, 0], seats };
};

// Layers of nodes, every node a ball of dots, wired to the layer after it; some of the paths are lit.
const net: Sculptor = (c, { r }) => {
  const sizes: [number, number][] = [[4, 2], [7, 3], [7, 3], [5, 2], [3, 1]];
  const layers = sizes.map(([ny, nz], l) => {
    const x = mix(-1.14, 1.14, l / (sizes.length - 1));
    return Array.from({ length: ny * nz }, (_, i): V3 => [x, ((i % ny) - (ny - 1) / 2) * 0.27, (Math.floor(i / ny) - (nz - 1) / 2) * 0.4]);
  });
  const hueAt = (x: number) => mix(-0.85, 0.85, (x + 1.14) / 2.28);
  const seats: V3[] = layers.flat();
  // the paths a signal takes: from the left, one node to the next
  const lit = new Set<string>();
  for (let i = 0; i < 9; i++) {
    let at = Math.floor(r() * layers[0].length);
    for (let l = 0; l + 1 < layers.length; l++) {
      const to = Math.floor(r() * layers[l + 1].length);
      lit.add(`${l}:${at}:${to}`).add(`${l}:${at}`).add(`${l + 1}:${to}`);
      at = to;
    }
  }
  layers.forEach((layer, l) =>
    layer.forEach((p, i) => {
      const on = lit.has(`${l}:${i}`);
      c.ball(p, on ? 0.088 : 0.066, { dense: 1.7, hue: hueAt(p[0]), spread: 0.12, lum: on ? 1.3 : 0.75, white: on ? 0.22 : 0.03 });
    }),
  );
  c.group(0.46, () => {
    for (let l = 0; l + 1 < layers.length; l++)
      layers[l].forEach((p, i) =>
        layers[l + 1].forEach((q, j) => {
          const on = lit.has(`${l}:${i}:${j}`);
          if (!on && (far(p, q) > 1.02 || r() < 0.35)) return;
          c.wire([p, q], { spread: 0.14, dense: on ? 4 : 1, lum: on ? 1.4 : 0.42, white: on ? 0.35 : 0.04, fuzz: on ? 0.004 : 0.0015, paint: (d) => { d.hue += hueAt(d.x); } });
        }),
      );
  });
  return { centre: [0, 0, 0], reach: 1.3, rest: [-0.38, -0.1, 0], seats };
};

// r = cos 5θ, the locus mark, opened like a flower: its line drawn thick in dots, each petal a cupped sheet.
const rose: Sculptor = (c) => {
  const at = (q: number, a: number, k: number, lift: number, bow: number): V3 => [q * k * Math.sin(a), q * k * Math.cos(a), lift - bow * (1 - Math.pow(Math.abs(q), 1.7))];
  const petal = (p: number, k: number, lift: number, bow: number, turn: number, dense: number, hue: number) => {
    const mid = (TAU * p) / 5 + turn;
    const curl = (v: number, q: number) => 0.13 * Math.cos(v * TAU) * q * q;
    c.sheet(
      (u, v) => {
        const w = (v - 0.5) * (Math.PI / 5) * 0.998;
        return at(Math.cos(5 * w) * u, mid + w, k, lift + curl(v, u), bow);
      },
      { grid: [28, 22], thin: true, dense, fuzz: 0.006, weigh: (u) => 0.25 + u, paint: (d, r) => {
        const vein = Math.abs(((d.v * 11) % 1) - 0.5) > 0.42;
        d.hue = hue + mix(-0.5, 0.42, d.u) + (r() - 0.5) * 0.2;
        d.lum = (vein ? 1.05 : 0.5) * mix(0.7, 1.15, d.u);
        d.white = r() < 0.06 ? 0.8 : 0.03;
      } },
    );
    const edge = line(80, (t) => { const w = (t - 0.5) * (Math.PI / 5); const q = Math.cos(5 * w); return at(q, mid + w, k, lift + curl(t, q), bow); });
    c.tube(edge, 0.017 * Math.sqrt(k), { dense: 1.5 * dense, fuzz: 0.006, paint: (d, r) => { const q = Math.sin(Math.PI * d.u); d.hue = hue + mix(-0.4, 0.25, q) + (r() - 0.5) * 0.3; d.lum = mix(0.2, 1.25, q); d.white = 0.1 + (r() < 0.2 ? 0.6 : 0); } });
    return edge;
  };
  const seats: V3[] = [];
  for (let p = 0; p < 5; p++) seats.push(...petal(p, 1.14, 0.34, 0.66, 0, 1, 0.1 * Math.sin(p * 2.5)));
  for (let p = 0; p < 5; p++) seats.push(...petal(p, 0.7, 0.1, 0.46, Math.PI / 5, 1.2, 0.42));
  c.ball([0, 0, -0.36], 0.075, { dense: 2.4, hue: 0.95, white: 0.25, lum: 1.2 });
  return { centre: [0, -0.06, 0.02], reach: 1.2, rest: [0, -0.16, 0], seats: seats.filter((p) => Math.hypot(p[0], p[1]) > 0.3) };
};

// A torus, and the knot that winds round it.
const torus: Sculptor = (c) => {
  const [R, q] = [0.8, 0.34];
  const at = (a: number, b: number, k = q): V3 => [(R + k * Math.cos(b)) * Math.cos(a), k * Math.sin(b), (R + k * Math.cos(b)) * Math.sin(a)];
  c.sheet((u, v) => at(TAU * u, TAU * v), { grid: [90, 40], flip: true, inside: 0.06, deep: 0.3, paint: (d, r) => {
    const lines = Math.max(Math.abs(((d.u * 36) % 1) - 0.5), Math.abs(((d.v * 14) % 1) - 0.5)) > 0.43;
    d.hue = 0.75 * Math.sin(TAU * d.u) + 0.25 * Math.cos(TAU * d.v) + (r() - 0.5) * 0.2;
    d.lum = lines ? 1.25 : 0.62;
    d.white = r() < 0.07 ? 0.8 : 0.03;
  } });
  const knot = line(420, (t) => at(TAU * 3 * t, TAU * 7 * t, q + 0.02));
  c.tube(knot, 0.0105, { dense: 1.5, white: 0.4, lum: 1.25, hue: 0.4 });
  return { centre: [0, 0, 0], reach: 1.16, rest: [0.2, -0.75, 0.15], seats: knot };
};

// A Klein bottle: its neck goes back in through its own side. The dots let you see it do it.
const klein: Sculptor = (c) => {
  const at = (u: number, v: number): V3 => {
    const [cu, su, cv, sv] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)];
    const x = (-2 / 15) * cu * (3 * cv - 30 * su + 90 * cu ** 4 * su - 60 * cu ** 6 * su + 5 * cu * cv * su);
    const y = (-1 / 15) * su * (3 * cv - 3 * cu ** 2 * cv - 48 * cu ** 4 * cv + 48 * cu ** 6 * cv - 60 * su + 5 * cu * cv * su - 5 * cu ** 3 * cv * su - 80 * cu ** 5 * cv * su + 80 * cu ** 7 * cv * su);
    return [x * 0.55, y * 0.55, (2 / 15) * (3 + 5 * cu * su) * sv * 0.55];
  };
  c.sheet((u, v) => at(Math.PI * u, TAU * v), { grid: [110, 44], thin: true, fuzz: 0.004, paint: (d, r) => {
    const ring = Math.abs(((d.u * 46) % 1) - 0.5) > 0.4;
    const along = Math.abs(((d.v * 16) % 1) - 0.5) > 0.44;
    d.hue = mix(-0.85, 0.85, d.u) + (r() - 0.5) * 0.22;
    d.lum = ring ? 1.15 : along ? 0.85 : 0.4;
    d.white = r() < 0.07 ? 0.8 : ring ? 0.15 : 0.03;
  } });
  const seats: V3[] = [];
  for (let i = 0; i < 400; i++) seats.push(at(Math.PI * ((i * 0.618034) % 1), i * GOLDEN));
  return { centre: [0, 1.08, 0], reach: 1.22, rest: [-0.5, 0.1, 0.35], seats };
};

// A landscape with its mesh, and its level curves on the ground below.
const surface: Sculptor = (c) => {
  const bump = (x: number, z: number, a: number, b: number, w: number) => Math.exp(-((x - a) ** 2 + (z - b) ** 2) / w);
  const f = (x: number, z: number) => 0.78 * bump(x, z, 0.32, 0.22, 0.1) - 0.55 * bump(x, z, -0.38, -0.3, 0.11) + 0.42 * bump(x, z, -0.42, 0.48, 0.09) - 0.3 * bump(x, z, 0.5, -0.5, 0.08) + 0.05 * Math.sin(3 * x) * Math.cos(3 * z);
  const n = 26;
  c.sheet((u, v) => { const [x, z] = [mix(-1, 1, u), mix(-1, 1, v)]; return [x, f(x, z), z]; }, { grid: [64, 64], thin: true, from: [0, -9, 0], fuzz: 0.004, paint: (d, r) => {
    const mesh = Math.max(Math.abs(((d.u * n) % 1) - 0.5), Math.abs(((d.v * n) % 1) - 0.5)) > 0.44;
    d.hue = clamp(d.y * 1.5, -0.9, 0.9) + (r() - 0.5) * 0.18;
    d.lum = mesh ? 1.25 : 0.4;
    d.white = mesh ? 0.16 : r() < 0.05 ? 0.8 : 0.02;
  } });
  c.group(0.2, () =>
    c.mist(1, (d, u, v, r) => {
      // (the level curves: a point is let fall where the height is a round number)
      let [x, z] = [mix(-1, 1, u), mix(-1, 1, v)];
      for (let k = 0; k < 12; k++) {
        const h = f(x, z);
        const to = Math.round(h * 9 - 0.5) / 9 + 0.5 / 9;
        const [gx, gz] = [(f(x + 0.01, z) - h) / 0.01, (f(x, z + 0.01) - h) / 0.01];
        const g = gx * gx + gz * gz;
        if (g < 0.002) break;
        const step = clamp((to - h) / g, -0.2, 0.2);
        [x, z] = [x + gx * step, z + gz * step];
      }
      [d.x, d.y, d.z] = [clamp(x, -1, 1), -0.86, clamp(z, -1, 1)];
      d.hue = clamp(f(x, z) * 1.5, -0.9, 0.9);
      d.lum = 0.95;
      d.white = 0.1 + 0.2 * r();
    }),
  );
  c.group(0.05, () => {
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.string([[x, f(x, z), z], [x, -0.86, z]], { every: 0.03, white: 0.6, lum: 0.9 });
    c.wire([[-1, -0.86, -1], [1, -0.86, -1], [1, -0.86, 1], [-1, -0.86, 1], [-1, -0.86, -1]], { white: 0.5, lum: 0.9 });
  });
  return { centre: [0, -0.12, 0], reach: 1.42, rest: [0.62, -0.1, 0], seats: line(400, (t) => { const [x, z] = [mix(-0.9, 0.9, (t * 400 * 0.7548) % 1), mix(-0.9, 0.9, (t * 400 * 0.5698) % 1)]; return [x, f(x, z) + 0.03, z]; }) };
};

// The whole numbers wound up in a spiral, equally far apart; the primes are lit, each as tall as the way to the next.
const primes: Sculptor = (c) => {
  const N = 330;
  const turns = 8.5;
  const a = 1.12 / (turns * TAU);
  const at = (n: number): V3 => {
    const th = Math.sqrt((n / N) * (turns * TAU) ** 2);
    return [Math.cos(th) * a * th, 0.42 - 0.8 * Math.pow(n / N, 0.8), Math.sin(th) * a * th];
  };
  const sieve = new Uint8Array(N + 120);
  const prime: number[] = [];
  for (let n = 2; n < sieve.length; n++) {
    if (sieve[n]) continue;
    prime.push(n);
    for (let m = n * n; m < sieve.length; m += n) sieve[m] = 1;
  }
  const hue = (n: number) => mix(0.9, -0.85, Math.sqrt(n / N));
  const seats: V3[] = [];
  c.group(0.2, () => c.tube(line(700, (t) => at(t * N)), 0.012, { lum: 0.62, spread: 0.16, white: 0.05, fuzz: 0.004, paint: (d) => { d.hue += hue(d.u * N); } }));
  for (let n = 1; n <= N; n++) if (n === 1 || sieve[n]) c.ball(at(n), 0.017, { dense: 3, hue: hue(n), lum: 0.7, white: 0.15 });
  prime.forEach((n, i) => {
    if (n > N) return;
    const p = at(n);
    const tall = 0.035 + 0.028 * (prime[i + 1] - n);
    const top = add(p, [0, tall, 0]);
    seats.push(add(top, [0, 0.05, 0]));
    c.tube([p, top], 0.0135, { dense: 2.2, hue: hue(n), lum: 0.95, white: 0.05 });
    c.ball(top, 0.036, { dense: 2.8, hue: hue(n), spread: 0.1, lum: 1.35, white: 0.22 });
  });
  return { centre: [0, 0.0, 0], reach: 1.2, rest: [0.2, -0.62, 0.08], seats };
};

// An equation of their own (y = f(x) drawn out as a ridge, z = f(x, y) as it is), over its axes.
const plot: Sculptor = (c, ask) => {
  const own = ask.plot;
  const [lo, hi] = own?.range ?? [-4, 4];
  const f = (x: number, z: number) => (own ? evaluate(own.node, x, z) : Math.sin(x) * Math.cos(z));
  const n = 72;
  const seen: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= (own?.surface ? n : 0); j++) {
    const v = f(mix(lo, hi, i / n), own?.surface ? mix(lo, hi, j / n) : 0);
    if (Number.isFinite(v)) seen.push(v);
  }
  seen.sort((a, b) => a - b);
  // (a curve that runs off to the sky is cut where most of it still is)
  const [low, high] = [seen[Math.floor(seen.length * 0.02)] ?? -1, seen[Math.floor(seen.length * 0.97)] ?? 1];
  const span = high - low || 1;
  const height = (x: number, z: number) => {
    const v = f(x, z);
    return Number.isFinite(v) ? clamp((v - low) / span, -0.04, 1.06) * 1.3 - 0.65 : NaN;
  };
  const flat = (v: number) => (Number.isFinite(v) ? v : -0.65); // (where it has no value: left out, below)
  const swell = (v: number) => 1 - 0.32 * (2 * v - 1) ** 2; // a curve's ridge stands highest in the middle
  c.sheet(
    (u, v) => {
      const x = mix(lo, hi, u);
      if (own?.surface) return [mix(-1, 1, u), flat(height(x, mix(lo, hi, v))), mix(-1, 1, v)];
      return [mix(-1.15, 1.15, u), (flat(height(x, 0)) + 0.65) * swell(v) - 0.65, mix(-0.62, 0.62, v)];
    },
    { grid: [96, 40], thin: true, from: [0, -9, 0], fuzz: 0.004, paint: (d, r) => {
      // (a net you can see through: most of its points are on its lines)
      const mesh = Math.max(Math.abs(((d.u * 26) % 1) - 0.5), Math.abs(((d.v * 14) % 1) - 0.5)) > 0.44;
      if ((!mesh && r() < 0.6) || !Number.isFinite(f(mix(lo, hi, d.u), own?.surface ? mix(lo, hi, d.v) : 0))) return false;
      d.hue = mix(-0.75, 0.75, smooth(-0.65, 0.65, d.y)) + (r() - 0.5) * 0.18;
      d.lum = mesh ? 1.15 : 0.5;
      d.white = mesh ? 0.12 : r() < 0.07 ? 0.8 : 0.02;
    } },
  );
  const wide = own?.surface ? 1 : 1.15;
  const ridge = line(150, (t) => [mix(-wide, wide, t), height(mix(lo, hi, t), 0), 0] as V3).filter((p) => Number.isFinite(p[1]));
  c.tube(ridge, 0.0125, { dense: 2.2, white: 0.5, lum: 1.35, hue: 0.3 });
  c.group(0.07, () => {
    const [x, z] = own?.surface ? [1, 1] : [1.15, 0.62];
    c.wire([[-x, -0.66, -z], [x, -0.66, -z], [x, -0.66, z], [-x, -0.66, z], [-x, -0.66, -z]], { white: 0.5, lum: 0.8 });
    c.wire([[-x, -0.66, z], [-x, 0.8, z]], { white: 0.6 });
    for (let i = 0; i <= 8; i++) c.string([[mix(-x, x, i / 8), -0.66, -z], [mix(-x, x, i / 8), -0.66, z]], { every: 0.03, white: 0.35, lum: 0.6 });
  });
  return { centre: [0, 0.02, 0], reach: 1.32, rest: [0.42, -0.12, 0], seats: ridge };
};

// An atom: its nucleus, the shells round it, and the electrons on their orbits.
const atom: Sculptor = (c, { r }) => {
  c.group(0.17, () => {
    for (let i = 0; i < 20; i++) {
      const y = 1 - (2 * (i + 0.5)) / 20;
      const p = spin(i * GOLDEN, Math.sqrt(1 - y * y) * 0.135, y * 0.135);
      c.ball(p, 0.078, { hue: i % 2 ? 0.85 : -0.5, spread: 0.1, lum: 1.15, white: 0.08 });
    }
  });
  const seats: V3[] = [];
  const shells: [number, number, Turn][] = [[0.48, 2, [0.4, 1.15, 0.2]], [0.48, 2, [0.4, -0.65, 0.9]], [0.8, 3, [1.4, 0.95, -0.5]], [0.8, 3, [0.1, -1.05, 0.35]], [1.12, 4, [0.6, 0.62, 0.25]], [1.12, 4, [2.2, -0.78, -0.2]], [1.12, 3, [1.2, 1.4, 0.7]]];
  shells.forEach(([R, n, turn], k) => {
    const hue = [-0.8, -0.6, -0.1, 0.1, 0.5, 0.8, 0.3][k];
    const phase = r() * TAU;
    c.group(0.065, () =>
      c.wire(line(180, (t) => turned(spin(t * TAU, R), turn)), { hue, spread: 0.1, fuzz: 0.0045, paint: (d) => {
        // brightest just behind each electron
        const t = ((((d.u * TAU - phase) / TAU) * n) % 1 + 1) % 1;
        d.lum = 0.4 + 1.3 * Math.pow(t, 3);
        d.white = 0.4 * Math.pow(t, 6);
      } }),
    );
    for (let e = 0; e < n; e++) {
      const p = turned(spin(phase + (TAU * e) / n, R), turn);
      seats.push(p);
      c.ball(p, 0.044, { hue, white: 0.25, lum: 1.5 });
    }
  });
  // where they might be: the cloud, thickest at each shell
  c.group(0.3, () =>
    c.mist(1, (d, u, v, rand) => {
      const k = Math.floor(rand() * 3);
      const R = [0.48, 0.8, 1.12][k] + 0.1 * (rand() + rand() + rand() - 1.5);
      const h = 2 * u - 1;
      const s = Math.sqrt(1 - h * h);
      [d.x, d.y, d.z] = [R * s * Math.cos(TAU * v), R * h, R * s * Math.sin(TAU * v)];
      const band = noise(d.x * 3, d.y * 3, d.z * 3);
      d.hue = [-0.75, -0.1, 0.55][k] + band * 0.3;
      d.lum = 0.25 + 0.5 * smooth(-0.2, 0.6, band);
    }),
  );
  return { centre: [0, 0, 0], reach: 1.17, rest: [0, 0, 0.12], seats };
};

// A spiral galaxy: the bulge, two great arms and two faint ones, young stars in knots along them, the halo round it all.
const galaxy: Sculptor = (c, { r }) => {
  const gauss = (rand: Rand) => Math.sqrt(-2 * Math.log(Math.max(1e-6, rand()))) * Math.cos(TAU * rand());
  const wind = (R: number) => Math.log(R / 0.09) / 0.3;
  const knots = Array.from({ length: 64 }, () => ({ arm: Math.floor(r() * 2), R: 0.26 + 0.86 * Math.pow(r(), 0.8), off: (r() - 0.5) * 0.09, hue: r() < 0.6 ? 0.85 : -0.95, w: 0.012 + 0.02 * r() }));
  const star = (d: Dab, rand: Rand) => { const k = rand(); d.size = k > 0.985 ? 2.4 : k > 0.9 ? 1.4 : 0.8; };
  c.mist(0.5, (d, u, v, rand) => {
    const R = 0.13 + 1.03 * Math.pow(u, 0.66);
    const faint = rand() < 0.3;
    const arm = Math.floor(v * 2) * Math.PI + (faint ? Math.PI / 2 : 0);
    // (a lane of dust runs along the inside of each arm: the stars pile up sharply there and trail off behind it)
    const lag = (faint ? 0.34 : 0.27) * -Math.log(1 - 0.98 * rand()) * (0.35 + 0.65 * R);
    const p = spin(arm + wind(R) - lag / R, R + gauss(rand) * 0.026, gauss(rand) * 0.03 * (1.15 - 0.5 * R));
    [d.x, d.y, d.z] = p;
    // (blue where the stars are young, along the edge; redder behind it, and toward the middle)
    const edge = Math.exp(-lag * 7);
    d.hue = mix(0.85, mix(0.12, -0.95, edge), smooth(0.12, 0.42, R)) + gauss(rand) * 0.1;
    d.lum = (0.12 + 1.05 * edge * edge) * (faint ? 0.6 : 1) * (0.45 + rand());
    d.white = rand() < 0.3 * edge ? 0.75 : 0;
    star(d, rand);
  }, { fuzz: 0.004 });
  c.mist(0.12, (d, u, _v, rand) => {
    const k = knots[Math.floor(u * knots.length)];
    const p = spin(k.arm * Math.PI + wind(k.R) - k.off, k.R);
    [d.x, d.y, d.z] = [p[0] + gauss(rand) * k.w, gauss(rand) * k.w * 0.7, p[2] + gauss(rand) * k.w];
    d.hue = k.hue + gauss(rand) * 0.1;
    d.lum = 1.15;
    d.white = rand() < 0.3 ? 0.7 : 0.05;
  }, { fuzz: 0.002 });
  c.mist(0.13, (d, _u, _v, rand) => {
    const k = Math.pow(rand(), 0.55);
    [d.x, d.y, d.z] = [gauss(rand) * 0.2 * k, gauss(rand) * 0.13 * k, gauss(rand) * 0.2 * k];
    const out = Math.hypot(d.x, d.y * 1.5, d.z);
    d.hue = mix(1, 0.55, smooth(0, 0.4, out)) + gauss(rand) * 0.08;
    d.white = 0.75 * Math.exp(-out * 9) + (rand() < 0.08 ? 0.6 : 0);
    d.lum = mix(1.3, 0.4, smooth(0, 0.34, out));
  });
  c.mist(0.13, (d, _u, _v, rand) => {
    const p = spin(TAU * rand(), 1.22 * Math.sqrt(rand()), gauss(rand) * 0.045);
    [d.x, d.y, d.z] = p;
    d.lum = 0.22;
    d.hue = 0.1 + gauss(rand) * 0.4;
    star(d, rand);
  });
  c.mist(0.07, (d, u, v, rand) => {
    // the halo: old stars, and the tight clusters they keep to
    const h = 2 * u - 1;
    const R = 0.35 + 0.75 * rand();
    const s = Math.sqrt(1 - h * h);
    const cluster = rand() < 0.5 ? Math.floor(rand() * 26) : -1;
    if (cluster >= 0) {
      const y = 1 - (2 * (cluster + 0.5)) / 26;
      const q = spin(cluster * GOLDEN, Math.sqrt(1 - y * y) * (0.45 + 0.45 * ((cluster * 0.37) % 1)), y * 0.66);
      [d.x, d.y, d.z] = [q[0] + gauss(rand) * 0.011, q[1] + gauss(rand) * 0.011, q[2] + gauss(rand) * 0.011];
      d.white = 0.35;
    } else [d.x, d.y, d.z] = [R * s * Math.cos(TAU * v), R * h * 0.75, R * s * Math.sin(TAU * v)];
    d.hue = 0.6;
    d.lum = 0.7;
  });
  const seats = line(260, (t) => { const R = 0.2 + 0.9 * t; return spin(Math.floor((t * 260) % 2) * Math.PI + wind(R), R, 0.01); });
  return { centre: [0, 0, 0], reach: 1.18, rest: [0.3, -0.92, 0.28], seats };
};

// Two sources, the rings they send out, and the bright and dark bands where the rings meet a wall.
const waves: Sculptor = (c) => {
  const S: [number, number][] = [[-0.36, -0.55], [0.36, -0.55]];
  const k = 27;
  const at = (x: number, z: number) => S.reduce((s, [a, b]) => { const d = Math.hypot(x - a, z - b); return s + Math.cos(k * d) / (1 + 2.6 * d); }, 0);
  c.sheet((u, v) => { const [x, z] = [mix(-1.1, 1.1, u), mix(-0.95, 0.95, v)]; return [x, 0.12 * at(x, z), z]; }, { grid: [150, 130], thin: true, from: [0, -9, 0], fuzz: 0.003, paint: (d, r) => {
    const h = clamp(d.y / 0.13, -1, 1);
    d.hue = h * 0.75 + (r() - 0.5) * 0.2;
    d.lum = 0.18 + 1.15 * smooth(-0.35, 0.8, h);
    d.white = h > 0.6 ? 0.35 : 0.03;
  } });
  // the wall: brightest where the two arrive in step
  c.sheet((u, v) => [mix(-1.1, 1.1, u), mix(-0.12, 0.82, v), 0.97 + 0.05 * Math.sin(u * Math.PI)], { grid: [60, 12], thin: true, from: [0, 0, 9], dense: 0.75, fuzz: 0.004, paint: (d, r) => {
    const gap = Math.hypot(d.x + 0.36, 1.52) - Math.hypot(d.x - 0.36, 1.52);
    const light = Math.cos((k * gap) / 2) ** 2;
    if (r() > 0.1 + light) return false;
    d.lum = 0.3 + 1.1 * light;
    d.hue = mix(-0.6, 0.55, Math.abs(d.x) / 1.1) + (r() - 0.5) * 0.15;
    d.white = 0.3 * light;
  } });
  const seats: V3[] = [];
  for (const [x, z] of S) {
    c.ball([x, 0.2, z], 0.075, { dense: 3, hue: 0.8, white: 0.3, lum: 1.5 });
    c.string([[x, 0.2, z], [x, 0.02, z]], { every: 0.016, dense: 6, white: 0.6 });
    seats.push([x, 0.3, z]);
  }
  for (let i = 0; i < 300; i++) { const [x, z] = [mix(-1, 1, (i * 0.7548) % 1), mix(-0.9, 0.9, (i * 0.5698) % 1)]; seats.push([x, 0.12 * at(x, z) + 0.05, z]); }
  return { centre: [0, 0.18, 0.02], reach: 1.24, rest: [0.38, -0.34, 0], seats };
};

// Prices: rows of candles, each a day's open, close, high and low, climbing; the average through them, and what was traded.
const candles: Sculptor = (c, { r }) => {
  const seats: V3[] = [];
  const [cols, rows] = [10, 3];
  for (let j = 0; j < rows; j++) {
    const z = (j - 1) * 0.48;
    let p = -0.6 + 0.12 * j;
    const mids: V3[] = [];
    for (let i = 0; i < cols; i++) {
      const up = i % 4 !== 2 || r() < 0.2;
      const size = 0.13 + 0.15 * r();
      const [a, b] = up ? [p, p + size] : [p, p - size * 0.8];
      p = b - (up ? 0.02 : -0.03);
      const x = mix(-1.08, 1.08, i / (cols - 1));
      const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
      const hue = up ? 0.6 : -0.72;
      c.box([x, (lo + hi) / 2, z], [0.078, (hi - lo) / 2, 0.078], { edge: 0.34, hue, spread: 0.1, lum: up ? 1 : 0.9, dense: 1.2, white: 0.03, fuzz: 0.003 });
      c.tube([[x, lo - 0.05 - 0.08 * r(), z], [x, hi + 0.05 + 0.1 * r(), z]], 0.0085, { dense: 3, hue, white: 0.3, lum: 1.15 });
      const v = 0.05 + 0.13 * r();
      c.box([x, -1 + v, z], [0.078, v, 0.078], { edge: 0.4, hue: up ? 0.12 : -0.35, spread: 0.1, lum: 0.62, dense: 0.9, fuzz: 0.003 });
      mids.push([x, (lo + hi) / 2, z]);
      seats.push([x, hi + 0.06, z]);
    }
    const mean = mids.map((_, i): V3 => { const by = mids.slice(Math.max(0, i - 2), i + 2); return [mids[i][0], by.reduce((s, q) => s + q[1], 0) / by.length + 0.02, z - 0.1]; });
    c.tube(through(mean, 90), 0.008, { dense: 3, white: 0.55, lum: 1.3, hue: 0.2 });
  }
  c.group(0.05, () => {
    for (let i = 0; i <= 10; i++) c.wire([[mix(-1.2, 1.2, i / 10), -1, -0.72], [mix(-1.2, 1.2, i / 10), -1, 0.72]], { lum: 0.6, hue: 0.05 });
    for (let j = 0; j <= 6; j++) c.wire([[-1.2, -1, mix(-0.72, 0.72, j / 6)], [1.2, -1, mix(-0.72, 0.72, j / 6)]], { lum: 0.6, hue: 0.05 });
  });
  return { centre: [0, -0.04, 0], reach: 1.34, rest: [0.42, -0.08, 0], seats };
};

// Supply and demand as two sheets, and the line where they cross.
const crossing: Sculptor = (c) => {
  const supply = (x: number, z: number) => -0.72 + 0.34 * Math.pow(x + 1.05, 1.75) + 0.06 * Math.sin(z * 3);
  const demand = (x: number, z: number) => -1.02 + 1.02 / (x + 1.55 - 0.1 * Math.cos(z * 2.4));
  const seats: V3[] = [];
  for (const [f, h] of [[supply, 0.62], [demand, -0.62]] as const) {
    c.sheet((u, v) => { const [x, z] = [mix(-0.98, 1.02, u), mix(-0.66, 0.66, v)]; return [x, f(x, z), z]; }, { grid: [60, 36], thin: true, from: [0, -9, 0], fuzz: 0.004, paint: (d, r) => {
      const mesh = Math.max(Math.abs(((d.u * 22) % 1) - 0.5), Math.abs(((d.v * 13) % 1) - 0.5)) > 0.44;
      d.hue = h + (r() - 0.5) * 0.35 + 0.25 * (d.v - 0.5);
      d.lum = mesh ? 1.2 : 0.42;
      d.white = r() < 0.06 ? 0.8 : 0.05;
    } });
    for (const z of [-0.66, 0.66]) c.tube(line(60, (t) => { const x = mix(-0.98, 1.02, t); return [x, f(x, z), z]; }), 0.014, { dense: 2.4, hue: h, white: 0.35, lum: 1.4 });
  }
  const meet = line(50, (t) => {
    const z = mix(-0.66, 0.66, t);
    let [a, b] = [-0.9, 1];
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (supply(m, z) < demand(m, z)) a = m; else b = m; }
    return [a, supply(a, z), z];
  });
  c.tube(meet, 0.024, { dense: 3.2, white: 0.8, lum: 1.8 });
  const e = meet[0];
  c.ball(e, 0.062, { dense: 4, white: 0.6, lum: 1.8 });
  c.group(0.06, () => {
    c.tube([[-1.08, -1.0, -0.66], [1.15, -1.0, -0.66]], 0.009, { white: 0.7 });
    c.tube([[-1.08, -1.0, -0.66], [-1.08, 1.02, -0.66]], 0.009, { white: 0.7 });
    c.string([e, [e[0], -1, e[2]]], { every: 0.03, white: 0.8, dense: 2 });
    c.string([e, [-1.08, e[1], e[2]]], { every: 0.03, white: 0.8, dense: 2 });
  });
  seats.push(...meet, ...line(120, (t) => { const [x, z] = [mix(-0.9, 0.95, (t * 120 * 0.7548) % 1), mix(-0.6, 0.6, (t * 120 * 0.5698) % 1)]; return [x, (Math.floor(t * 120) % 2 ? supply : demand)(x, z), z]; }));
  return { centre: [0, -0.1, 0], reach: 1.3, rest: [0.5, -0.1, 0], seats };
};

// DNA: two strands, and the bases that pair across them.
const helix: Sculptor = (c, { r }) => {
  const [R, turns, H] = [0.4, 2.25, 1.24];
  const at = (t: number, side: number, k = 1): V3 => spin(t * turns * TAU + side * 2.35, R * k, mix(-H, H, t));
  const seats: V3[] = [];
  for (const s of [0, 1]) {
    c.tube(line(170, (t) => at(t, s)), 0.052, { dense: 1.25, hue: s ? 0.72 : -0.72, spread: 0.14, lum: 0.95, fuzz: 0.007, inside: 0.12, deep: 0.05, paint: (d, rand) => { d.white = rand() < 0.1 ? 0.8 : 0.05; } });
    for (let i = 0; i <= 46; i++) c.ball(at(i / 46, s), 0.072, { dense: 1.05, hue: s ? 0.5 : -0.5, lum: 1.15, white: 0.14 });
  }
  const pairs = 24;
  for (let i = 0; i < pairs; i++) {
    const t = (i + 0.5) / pairs;
    const [a, b] = [at(t, 0), at(t, 1)];
    const mid = between(a, b, 0.5);
    const kind = Math.floor(r() * 4);
    const [h1, h2] = [[-0.25, 0.35], [0.35, -0.25], [0.05, 0.95], [0.95, 0.05]][kind];
    c.tube(line(6, (q) => between(a, between(a, b, 0.49), q)), 0.027, { dense: 1.6, hue: h1, spread: 0.1, lum: 1.05, white: 0.1 });
    c.tube(line(6, (q) => between(b, between(b, a, 0.49), q)), 0.027, { dense: 1.6, hue: h2, spread: 0.1, lum: 1.05, white: 0.1 });
    seats.push(a, mid, b);
  }
  return { centre: [0, 0, 0], reach: 1.3, rest: [0.5, 0, -0.42], seats };
};

// The tree of life: one trunk, a limb for each subtopic, forking until every tip is a kind of its own.
const tree: Sculptor = (c, { r, parts }) => {
  const limbs = Math.max(5, Math.min(8, parts.length));
  const tips: V3[] = [];
  const seats: V3[] = [];
  const top: V3 = [0.02, -0.42, 0];
  c.tube(through([[0.0, -1.12, 0], [0.03, -0.8, 0.02], top], 20), (t) => mix(0.12, 0.075, t), { dense: 1.5, hue: 0.55, spread: 0.12, lum: 0.95, fuzz: 0.008, inside: 0.1, deep: 0.08, paint: (d) => { d.lum = 0.55 + 0.6 * Math.abs(Math.sin(d.v * 22 + d.u * 3)); } });
  for (let i = 0; i < 9; i++) {
    const a = i * GOLDEN;
    const L = 0.34 + 0.24 * r();
    c.tube(through([[0, -1.06, 0], add([0, -1.12, 0], spin(a, L * 0.4)), add([0, -1.2 - 0.1 * r(), 0], spin(a + 0.4 * (r() - 0.5), L))], 12), (t) => mix(0.05, 0.008, t), { dense: 1.6, hue: 0.6, lum: 0.75 });
  }
  const grow = (from: V3, dir: V3, len: number, level: number, hue: number, wide: number) => {
    const l = Math.hypot(...dir) || 1;
    const d: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
    const bend: V3 = [(r() - 0.5) * 0.24 * len, 0.1 * len, (r() - 0.5) * 0.24 * len];
    const to = add(from, d, len);
    const path = through([from, add(between(from, to, 0.5), bend), to], 10);
    c.tube(path, (t) => mix(wide, wide * 0.68, t), { dense: level < 2 ? 1.5 : 2.2, hue: mix(0.5, hue, Math.min(1, level / 2.2)), spread: 0.12, lum: 0.95, white: 0.06, fuzz: 0.005 });
    if (level === 5) {
      c.ball(to, 0.042 + 0.02 * r(), { dense: 2, hue, spread: 0.2, lum: 1.25, white: 0.14, fuzz: 0.014 });
      return to;
    }
    if (level > 1) seats.push(to);
    let last = to;
    const spread = level === 0 ? 0.62 : 0.56;
    // two ways on, across the way it was going (each fork turned from the last)
    const side = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0];
    const m = Math.hypot(side[0], side[2]) || 1;
    const across: V3 = [side[0] / m, 0, side[2] / m];
    const other: V3 = [d[1] * across[2] - d[2] * across[1], d[2] * across[0] - d[0] * across[2], d[0] * across[1] - d[1] * across[0]];
    const q = level * 1.35 + r();
    const w: V3 = [across[0] * Math.cos(q) + other[0] * Math.sin(q), across[1] * Math.cos(q) + other[1] * Math.sin(q), across[2] * Math.cos(q) + other[2] * Math.sin(q)];
    for (const s of [1, -1]) last = grow(to, add(add(d, w, s * spread * (0.8 + 0.4 * r())), [0, 0.1, 0]), len * (0.76 + 0.1 * r()), level + 1, hue + s * 0.07, wide * 0.68);
    return last;
  };
  for (let i = 0; i < limbs; i++) {
    const a = i * GOLDEN + 0.4;
    const up = i === 0 ? 2.6 : 0.75 + 0.35 * (i % 3);
    const end = grow(top, [Math.cos(a), up, Math.sin(a)], 0.4, 0, mix(-0.95, 0.95, limbs > 1 ? i / (limbs - 1) : 0.5), 0.055);
    if (i < parts.length) tips.push(end);
  }
  return { centre: [0, 0.1, 0], reach: 1.32, seats, tips };
};

// A heart as it is, not as it's drawn: the two chambers' muscle in its winding fibres, the great vessels, the arteries on it.
const heart: Sculptor = (c) => {
  const lean: Turn = [0, 0.1, 0.52];
  const o: V3 = [0.06, -0.24, 0];
  const wide = (t: number) => 0.56 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.0005, 0.9995), 0.62)), 0.72) * mix(1, 0.92, t); // t: 0 the top, 1 the tip
  const wall = (t: number, a: number, k = 1): V3 => {
    const groove = 1 - 0.07 * Math.exp(-((Math.sin((a - 1.15) / 2) / 0.09) ** 2)) - 0.05 * Math.exp(-((Math.sin((a + 1.7) / 2) / 0.1) ** 2));
    const w = wide(t) * groove * k;
    return add(o, turned([w * Math.cos(a), mix(0.5, -0.74, t), -w * 0.84 * Math.sin(a)], lean));
  };
  c.sheet((u, v) => { const p = wall(u, TAU * v); return [...p, 0]; }, { grid: [60, 64], from: o, fuzz: 0.006, inside: 0.1, deep: 0.2, paint: (d, rand) => {
    const fibre = 0.5 + 0.5 * Math.sin(d.v * TAU * 9 + d.u * 34 + 1.6 * noise(d.x * 5, d.y * 5, d.z * 5));
    d.lum = 0.32 + 0.8 * fibre * fibre;
    d.hue = -0.78 + 0.34 * noise(d.x * 2.4, d.y * 2.4, d.z * 2.4 + 4) + (rand() - 0.5) * 0.24 + 0.14 * d.u;
    d.white = rand() < 0.08 ? 0.75 : 0.05;
  } });
  // the chambers above
  const lump = (at: V3, k: V3, turn: Turn, hue: number) =>
    c.sheet((u, v) => {
      const [th, a] = [Math.PI * mix(0.01, 0.99, u), TAU * v];
      const p: V3 = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)];
      const q = 1 + 0.05 * noise(p[0] * 3 + 5, p[1] * 3, p[2] * 3);
      return [...add(at, turned([p[0] * k[0] * q, p[1] * k[1] * q, p[2] * k[2] * q], turn)), q] as [number, number, number, number];
    }, { grid: [30, 36], from: at, inside: 0.08, deep: 0.12, paint: (d, rand) => { d.hue = hue + (rand() - 0.5) * 0.3; d.lum = 0.45 + 6 * Math.max(0, d.w - 0.95); d.white = rand() < 0.07 ? 0.75 : 0.05; } });
  lump([-0.45, 0.24, 0.02], [0.25, 0.34, 0.27], [0, 0, 0.1], 0.35);
  lump([0.3, 0.36, 0.2], [0.3, 0.2, 0.22], [0, 0, -0.2], -0.45);
  const vessel = (places: V3[], w: number | ((t: number) => number), hue: number, n = 60) => {
    const path = through(places, n);
    c.tube(path, w, { dense: 1.25, hue, spread: 0.12, fuzz: 0.006, paint: (d, rand) => { d.lum = 0.5 + 0.65 * (Math.abs(((d.u * n * 0.8) % 1) - 0.5) * 2); d.white = rand() < 0.08 ? 0.8 : 0.06; } });
    return path;
  };
  // the aorta and what branches from its arch; the pulmonary artery across it; the veins
  const aorta = vessel([[-0.04, 0.14, -0.04], [-0.1, 0.5, -0.06], [-0.08, 0.82, -0.02], [0.1, 1.02, 0.08], [0.32, 0.9, 0.2], [0.38, 0.6, 0.3], [0.36, 0.1, 0.38], [0.3, -0.5, 0.36]], (t) => mix(0.145, 0.095, t), -0.98, 90);
  for (const [k, dx, dy] of [[30, -0.12, 0.36], [36, 0.0, 0.42], [42, 0.12, 0.38]]) vessel([aorta[k], add(aorta[k], [dx * 0.5, dy * 0.5, 0]), add(aorta[k], [dx, dy, 0.02])], (t) => mix(0.055, 0.04, t), -0.9, 20);
  vessel([[0.16, 0.12, -0.34], [0.17, 0.42, -0.3], [0.2, 0.62, -0.14], [0.42, 0.72, 0.06], [0.74, 0.74, 0.14]], (t) => mix(0.14, 0.075, t), 0.85, 50);
  vessel([[0.2, 0.62, -0.1], [0.0, 0.66, 0.16], [-0.36, 0.62, 0.22], [-0.72, 0.6, 0.2]], (t) => mix(0.1, 0.07, t), 0.85, 40);
  vessel([[-0.46, 0.3, 0.04], [-0.46, 0.7, 0.04], [-0.42, 1.18, 0.02]], 0.1, 0.72, 34);
  vessel([[-0.42, 0.1, 0.12], [-0.4, -0.3, 0.16], [-0.4, -0.62, 0.16]], 0.095, 0.72, 30);
  for (const [y, z] of [[0.42, 0.34], [0.26, 0.36]]) vessel([[0.42, y, z - 0.1], [0.62, y + 0.02, z], [0.84, y + 0.06, z + 0.02]], (t) => mix(0.055, 0.042, t), -0.8, 14);
  // the arteries over the muscle
  const seats: V3[] = [];
  c.group(0.075, () => {
    const run = (a0: number, da: number, t0: number, t1: number, w: number, forks: number, hue: number) => {
      const path = line(36, (t) => wall(mix(t0, t1, t), a0 + da * t + 0.1 * Math.sin(t * 9 + a0), 1.03));
      c.tube(path, (t) => mix(w, w * 0.45, t), { dense: 3.4, hue, white: 0.35, lum: 1.45 });
      seats.push(...path);
      for (let k = 1; k <= forks; k++) {
        const t = k / (forks + 1);
        const s = k % 2 ? 1 : -1;
        const start = [mix(t0, t1, t), a0 + da * t + 0.1 * Math.sin(t * 9 + a0)];
        c.tube(line(16, (q) => wall(Math.min(0.97, start[0] + 0.2 * q), start[1] + s * (0.75 * q + 0.1 * Math.sin(q * 7)), 1.025)), (q) => mix(w * 0.55, w * 0.2, q), { dense: 4, hue, white: 0.3, lum: 1.2 });
      }
    };
    run(1.15, 0.12, 0.16, 0.97, 0.02, 7, -1);
    run(2.35, 0.9, 0.2, 0.7, 0.016, 4, 0.75);
    run(0.2, -0.7, 0.18, 0.72, 0.016, 4, -1);
    run(-1.7, 0.1, 0.18, 0.95, 0.017, 6, 0.75);
    run(4.0, 0.5, 0.2, 0.8, 0.014, 4, -1);
  });
  return { centre: [0.06, 0.12, 0.02], reach: 1.22, rest: [0.22, -0.06, 0], seats };
};

// A molecule of sugar, balls and bonds: a ring that isn't flat, and what hangs off it.
const molecule: Sculptor = (c) => {
  type Atom = { at: V3; kind: "C" | "O" | "H" };
  const atoms: Atom[] = [];
  const bonds: [number, number][] = [];
  const put = (kind: Atom["kind"], at: V3, to?: number) => {
    atoms.push({ kind, at });
    if (to !== undefined) bonds.push([to, atoms.length - 1]);
    return atoms.length - 1;
  };
  const ring = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU + 0.3;
    return put(i === 5 ? "O" : "C", [Math.cos(a) * 0.42, (i % 2 ? 0.075 : -0.075), Math.sin(a) * 0.42]);
  });
  ring.forEach((k, i) => bonds.push([k, ring[(i + 1) % 6]]));
  for (let i = 0; i < 5; i++) {
    const p = atoms[ring[i]].at;
    const up = i % 2 ? 1 : -1;
    const l = Math.hypot(p[0], p[2]);
    const out: V3 = [p[0] / l, -up * 0.32, p[2] / l];
    // one way out of the ring: a hydroxyl (or, on the last, a carbon with its own); one straight up or down: a hydrogen
    put("H", add(p, [0, up * 0.34, 0]), ring[i]);
    if (i < 4) {
      const o = put("O", add(p, out, 0.4), ring[i]);
      const a = Math.atan2(p[2], p[0]) + 0.75;
      put("H", add(atoms[o].at, [Math.cos(a) * 0.23, up * 0.12, Math.sin(a) * 0.23]), o);
    } else {
      const c6 = put("C", add(p, out, 0.44), ring[i]);
      const a = Math.atan2(p[2], p[0]);
      const o = put("O", add(atoms[c6].at, [Math.cos(a - 0.7) * 0.32, 0.26, Math.sin(a - 0.7) * 0.32]), c6);
      put("H", add(atoms[o].at, [Math.cos(a) * 0.24, 0.06, Math.sin(a) * 0.24]), o);
      put("H", add(atoms[c6].at, [Math.cos(a + 1) * 0.24, 0.17, Math.sin(a + 1) * 0.24]), c6);
      put("H", add(atoms[c6].at, [Math.cos(a) * 0.12, -0.32, Math.sin(a) * 0.12]), c6);
    }
  }
  const look = { C: { r: 0.135, hue: 0, white: 0.08 }, O: { r: 0.15, hue: -0.92, white: 0.05 }, H: { r: 0.088, hue: 0.7, white: 0.45 } };
  for (const a of atoms) c.ball(a.at, look[a.kind].r, { dense: 1.4, hue: look[a.kind].hue, white: look[a.kind].white, spread: 0.14, lum: 1.05, inside: 0.12, deep: 0.12 });
  for (const [i, j] of bonds) {
    const [a, b] = [atoms[i], atoms[j]];
    c.tube(line(8, (t) => between(a.at, b.at, t)), 0.036, { dense: 1.2, lum: 0.9, spread: 0.1, paint: (d) => { const k = d.u < 0.5 ? a.kind : b.kind; d.hue += look[k].hue; d.white = look[k].white; } });
  }
  return { centre: [0.12, 0.02, 0.0], reach: 1.2, rest: [0.4, -0.55, 0.1], seats: atoms.map((a) => a.at) };
};

// A column: its steps, its fluted shaft, the scrolls at its head.
const column: Sculptor = (c) => {
  const flutes = 20;
  c.lathe([[0.27, -0.92], [0.268, -0.5], [0.258, 0.0], [0.24, 0.45], [0.225, 0.78]], { around: 200, ripple: (a) => 1 - 0.085 * Math.pow(Math.abs(Math.sin((a * flutes) / 2)), 0.8), dense: 1.1, fuzz: 0.004, inside: 0.05, deep: 0.2, paint: (d, r) => {
    const groove = Math.abs(Math.sin(d.v * Math.PI * flutes));
    const drum = Math.abs(((d.u * 5) % 1) - 0.5) > 0.485;
    d.lum = (1.25 - 0.95 * groove) * (drum ? 0.35 : 1);
    d.hue = mix(-0.6, 0.6, d.u) + 0.3 * noise(d.x * 4, d.y * 3, d.z * 4) + (r() - 0.5) * 0.2;
    d.white = groove < 0.25 ? 0.3 : 0.04;
  } });
  // rounds and steps at its foot
  for (const [y, R, q] of [[-0.95, 0.31, 0.045], [-1.03, 0.29, 0.03], [-1.12, 0.35, 0.055]]) c.tube(line(64, (t) => spin(t * TAU, R, y)), q, { dense: 1.1, hue: -0.5, lum: 0.95, white: 0.1 });
  [[-1.21, 0.46], [-1.3, 0.56]].forEach(([y, w], i) => c.box([0, y, 0], [w, 0.04, w], { edge: 0.35, hue: -0.65 + i * 0.1, lum: 0.75, dense: 0.9 }));
  // its head: a round, the scrolls either side, the slab they carry
  c.tube(line(64, (t) => spin(t * TAU, 0.24, 0.81)), 0.035, { dense: 1.3, hue: 0.5, lum: 1.1, white: 0.15 });
  const scroll = (s: number, z: number) =>
    line(120, (t) => {
      const a = t * TAU * 2.4;
      const R = 0.15 * Math.pow(1 - t, 0.85) + 0.012;
      return [s * (0.29 + Math.sin(a) * R), 0.89 + Math.cos(a) * R, z] as V3;
    });
  for (const s of [1, -1]) {
    for (const z of [-0.255, 0.255]) c.tube(scroll(s, z), 0.018, { dense: 2.5, hue: 0.75, lum: 1.35, white: 0.3 });
    c.can([s * 0.29, 0.89, 0], 0.13, 0.25, { turn: [0, Math.PI / 2, 0], dense: 0.9, hue: 0.55, lum: 0.65 });
  }
  for (const z of [-0.255, 0.255]) c.tube(line(20, (t) => [mix(-0.29, 0.29, t), 1.04 - 0.03 * Math.sin(t * Math.PI), z]), 0.018, { dense: 2.5, hue: 0.75, lum: 1.35, white: 0.3 });
  c.box([0, 0.96, 0], [0.24, 0.07, 0.25], { edge: 0.1, hue: 0.45, lum: 0.6, dense: 0.9 });
  c.box([0, 1.1, 0], [0.4, 0.035, 0.32], { edge: 0.4, hue: 0.7, lum: 0.95, dense: 1.1, white: 0.1 });
  c.box([0, 1.2, 0], [0.47, 0.055, 0.39], { edge: 0.35, hue: 0.8, lum: 0.9, dense: 1 });
  return { centre: [0, -0.03, 0], reach: 1.32, rest: [0.5, 0, 0], seats: line(200, (t) => spin(t * 200 * GOLDEN, 0.29, mix(-0.85, 1.1, t))) };
};

// A labyrinth, walls and all, and the light in the middle of it.
const labyrinth: Sculptor = (c, { r }) => {
  const rings = 7;
  const tall = 0.31;
  const at = (k: number) => 0.2 + (0.95 * k) / rings;
  const gaps: number[] = [];
  const wall = (path: V3[], hue: number) => {
    c.sheet((u, v) => { const s = u * (path.length - 1); const i = Math.min(path.length - 2, Math.floor(s)); const p = between(path[i], path[i + 1], s - i); return [p[0], mix(0, tall, v), p[2]]; }, { grid: [Math.max(4, path.length - 1), 6], thin: true, dense: 0.7, hue, lum: 0.5, spread: 0.15 });
    c.tube(path.map((p) => [p[0], tall, p[2]] as V3), 0.011, { dense: 3.4, hue, lum: 1.45, white: 0.25 });
  };
  for (let k = 0; k <= rings; k++) {
    const gap = k * 2.399 + r() * 0.8;
    gaps.push(gap);
    const half = 0.075 / at(k);
    const hue = mix(0.8, -0.75, k / rings);
    wall(line(Math.round(40 + 60 * at(k)), (t) => spin(gap + half + (TAU - 2 * half) * t, at(k))), hue);
    // walls across, between this ring and the next
    if (k < rings) for (let j = 0; j < 1 + Math.floor(k / 2); j++) {
      const a = gap + 0.5 + ((j + 0.5) / (1 + Math.floor(k / 2))) * (TAU - 1);
      wall([spin(a, at(k)), spin(a, at(k + 1))], hue);
    }
  }
  c.disc([0, 0, 0], 0, 1.2, { lum: 0.24, hue: -0.2, dense: 0.35 });
  c.ball([0, 0.17, 0], 0.1, { dense: 4, white: 0.55, lum: 1.7, hue: 0.8 });
  // the way in: ring by ring, through every gap
  const way: V3[] = [];
  for (let k = rings; k >= 0; k--) {
    way.push(spin(gaps[k], at(k) + 0.068, 0.15), spin(gaps[k], Math.max(0.05, at(k) - 0.068), 0.15));
    if (k > 0) {
      const d = Math.atan2(Math.sin(gaps[k - 1] - gaps[k]), Math.cos(gaps[k - 1] - gaps[k]));
      for (let i = 1; i < 14; i++) way.push(spin(gaps[k] + (d * i) / 14, at(k) - 0.068, 0.15));
    }
  }
  c.group(0.05, () => c.string(way, { every: 0.03, white: 0.85, lum: 1.4, bead: 0.004, size: 1.2 }));
  return { centre: [0, 0.02, 0], reach: 1.22, rest: [0, -0.88, 0.1], seats: way };
};

// A truth tree: a statement taken apart, line by line; its branches close with a cross or stay open.
const truth: Sculptor = (c, { r }) => {
  const seats: V3[] = [];
  const node = (p: V3, w: number, hue: number, lum = 1) => {
    c.box(p, [w, 0.05, 0.045], { edge: 0.45, dense: 1.7, hue, lum });
    // (a line of signs on it)
    const n = Math.max(2, Math.round(w / 0.035));
    for (let i = 0; i < n; i++) c.ball([p[0] + mix(-w * 0.78, w * 0.78, i / (n - 1)), p[1], p[2] - 0.055], 0.012, { dense: 9, white: 0.8, lum: 1.7 });
    seats.push(p);
  };
  const go = (p: V3, level: number, width: number, hue: number, deep: boolean) => {
    node(p, 0.17 - 0.018 * level, hue);
    const s = add(p, [0, -0.17, 0]);
    c.tube([add(p, [0, -0.05, 0]), add(s, [0, 0.05, 0])], 0.008, { dense: 4, white: 0.5, lum: 1.2 });
    node(s, 0.12 - 0.012 * level, hue * 0.8, 0.85);
    if (level === 3) {
      const e = add(s, [0, -0.2, 0]);
      c.tube([add(s, [0, -0.05, 0]), add(e, [0, 0.07, 0])], 0.007, { dense: 4, white: 0.4 });
      if (r() < 0.6) for (const q of [1, -1]) c.tube([add(e, [-0.055, -0.055 * q, 0]), add(e, [0.055, 0.055 * q, 0])], 0.013, { dense: 4, hue: 0.95, white: 0.15, lum: 1.6 });
      else c.tube(line(30, (t) => add(e, [Math.cos(t * TAU) * 0.06, Math.sin(t * TAU) * 0.06, 0])), 0.013, { dense: 4, hue: -0.8, white: 0.35, lum: 1.6 });
      return;
    }
    for (const q of [1, -1]) {
      // (each fork goes across the one before it, so the tree has depth)
      const to = add(s, deep ? [q * width * 0.35, -0.26, q * width] : [q * width, -0.26, q * width * 0.3]);
      c.tube([add(s, [0, -0.05, 0]), add(to, [0, 0.05, 0])], 0.0095, { dense: 3.4, hue, white: 0.4, lum: 1.25 });
      go(to, level + 1, width * 0.56, hue + q * (0.42 - 0.1 * level), !deep);
    }
  };
  go([0, 1.0, 0], 0, 0.62, 0, false);
  return { centre: [0, 0.02, 0], reach: 1.2, rest: [0.35, 0.05, 0], seats };
};

// An hourglass, some of it already fallen.
const hourglass: Sculptor = (c) => {
  const glass = (y: number) => {
    const t = Math.abs(y) / 0.86;
    return 0.03 + 0.5 * Math.pow(smooth(0, 0.72, t), 0.8) - 0.09 * smooth(0.72, 1, t);
  };
  c.sheet((u, v) => { const y = mix(-0.86, 0.86, u); return spin(TAU * v, glass(y), y); }, { grid: [70, 60], dense: 0.62, fuzz: 0.003, paint: (d, r) => {
    const rib = Math.abs(((d.u * 30) % 1) - 0.5) > 0.42;
    d.hue = mix(0.95, 0.6, d.u) + (r() - 0.5) * 0.2;
    d.lum = rib ? 1.05 : 0.42;
    d.white = rib ? 0.35 : 0.1;
  } });
  const sand = { dense: 1.9, hue: 0.05, spread: 0.14, lum: 1.2, fuzz: 0.008, paint: (d: Dab, r: Rand) => { d.white = r() < 0.16 ? 0.8 : 0.12; } };
  // what's left above, dipping to the neck; what has fallen, heaped below
  const [hi, lo] = [0.38, -0.36];
  c.lathe(Array.from({ length: 26 }, (_, i): [number, number] => { const y = mix(0.02, hi, i / 25); return [glass(y) * 0.94, y]; }), sand);
  c.sheet((u, v) => { const k = glass(hi) * 0.94 * u; return spin(TAU * v, k, hi - 0.17 * (1 - u) ** 1.3); }, { grid: [16, 40], from: [0, -5, 0], ...sand });
  c.sheet((u, v) => { const R = glass(-0.7) * 0.94; return spin(TAU * v, R * u, mix(lo, -0.66, Math.pow(u, 0.9))); }, { grid: [20, 48], from: [0, -5, 0], ...sand });
  c.lathe([[glass(-0.86) * 0.94, -0.85], [glass(-0.76) * 0.94, -0.76], [glass(-0.66) * 0.94, -0.66]], sand);
  c.group(0.025, () => c.mist(1, (d, u, _v, r) => { [d.x, d.y, d.z] = [(r() - 0.5) * 0.018, mix(lo, 0.06, u), (r() - 0.5) * 0.018]; d.hue = 0.05; d.white = 0.4; d.lum = 1.5; }));
  c.group(0.06, () => c.mist(1, (d, _u, _v, r) => { const y = mix(-0.8, hi - 0.1, r()); const k = y > 0 ? glass(y) * 0.9 : y > lo ? 0 : (glass(y) * 0.9 * clamp((lo - y) / 0.3)); const p = spin(TAU * r(), k * Math.sqrt(r()), y); [d.x, d.y, d.z] = p; d.hue = 0.1; d.lum = 0.7; }));
  // its frame
  for (const s of [1, -1]) {
    c.can([0, s * 0.92, 0], 0.62, 0.035, { dense: 1.05, hue: -0.8, lum: 0.75, white: 0.05 });
    c.tube(line(72, (t) => spin(t * TAU, 0.62, s * 0.92)), 0.034, { dense: 1.6, hue: -0.6, lum: 1.1, white: 0.15 });
    c.can([0, s, 0], 0.5, 0.03, { dense: 0.9, hue: -0.95, lum: 0.7 });
  }
  const seats: V3[] = [];
  for (let i = 0; i < 4; i++) {
    const p = spin((i / 4) * TAU + 0.5, 0.55);
    c.lathe(Array.from({ length: 41 }, (_, k): [number, number] => { const t = k / 40; return [0.026 + 0.018 * Math.abs(Math.sin(t * Math.PI * 5)) + 0.02 * Math.exp(-(((t - 0.5) / 0.06) ** 2)), mix(-0.89, 0.89, t)]; }), { at: p, around: 20, dense: 1.5, hue: -0.6, lum: 1.05, white: 0.1 });
  }
  for (let i = 0; i < 200; i++) { const y = mix(-0.8, 0.35, (i * 0.618) % 1); seats.push(spin(i * GOLDEN, glass(y) * 0.8, y)); }
  return { centre: [0, 0, 0], reach: 1.14, rest: [0.2, -0.12, 0], seats };
};

// A sentence, as a sound: how loud it is, moment by moment, each moment a thin disc on its line.
const speech: Sculptor = (c, { r }) => {
  const words = [[-0.98, 0.15, 0.62], [-0.62, 0.12, 1], [-0.3, 0.13, 0.7], [0.06, 0.1, 0.9], [0.32, 0.09, 0.45], [0.66, 0.14, 1], [1.02, 0.1, 0.5]];
  const loud = (x: number) => words.reduce((s, [m, w, a]) => Math.max(s, a * Math.exp(-(((x - m) / w) ** 2))), 0);
  const n = 58;
  const seats: V3[] = [];
  for (let i = 0; i < n; i++) {
    const x = mix(-1.26, 1.26, i / (n - 1));
    const R = 0.03 + 0.66 * loud(x) * (0.42 + 0.58 * Math.abs(Math.sin(i * 1.9 + 1.4 * Math.sin(i * 0.61)))) * (0.82 + 0.18 * r());
    const hue = mix(-0.95, 0.95, i / (n - 1));
    c.can([x, 0, 0], R, 0.0115, { turn: [0, 0, Math.PI / 2], dense: 0.75, spread: 0.1, fuzz: 0.002, paint: (d, rand) => {
      const out = Math.hypot(d.y, d.z) / R;
      d.hue += hue;
      d.lum = out > 0.985 ? 1.5 : 0.3 + 0.45 * out * out;
      d.white = out > 0.985 ? 0.18 : rand() < 0.05 ? 0.7 : 0.02;
    } });
    c.wire(line(40, (t) => [x, Math.cos(t * TAU) * R, Math.sin(t * TAU) * R]), { dense: 7 * (0.4 + R), hue, lum: 1.25, white: 0.14, fuzz: 0.003 });
    seats.push([x, R + 0.04, 0], [x, -R - 0.04, 0]);
  }
  c.tube([[-1.4, 0, 0], [1.4, 0, 0]], 0.007, { dense: 4, white: 0.6, lum: 1.2 });
  return { centre: [0, 0, 0], reach: 1.34, rest: [-0.42, 0.08, 0], seats };
};

// An open book: the pages in two curves, lines of words on them, a few pages still turning.
const book: Sculptor = (c, { r }) => {
  const [W, D] = [1.02, 0.72];
  const rise = (t: number, k: number) => k * (0.62 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 1.1) + 0.12 * (1 - t));
  const seats: V3[] = [];
  for (const s of [1, -1]) {
    for (let p = 0; p < 9; p++) {
      const k = 0.4 - 0.036 * p;
      const lift = -0.028 * p;
      const top = p === 0;
      c.sheet((u, v) => [s * (0.012 + W * u * (1 - 0.006 * p)), rise(u, k) + lift, mix(-D, D, v)], { grid: [30, 8], from: [0, -9, 0], thin: !top, dense: top ? 0.62 : 0.12, hue: 0.1, spread: 0.12, lum: top ? 0.32 : 0.6, white: 0.35, fuzz: 0.003, weigh: top ? undefined : (u, v) => (u > 0.93 || v < 0.05 || v > 0.95 ? 9 : 0.1) });
      for (const z of [-D, D]) c.wire(line(30, (t) => [s * (0.012 + W * t), rise(t, k) + lift, z]), { dense: top ? 3 : 1.6, white: 0.5, hue: s * 0.3, lum: top ? 1.4 : 0.75 });
      c.wire([[s * (0.012 + W), rise(1, k) + lift, -D], [s * (0.012 + W), rise(1, k) + lift, D]], { dense: top ? 3 : 1.6, white: 0.5, hue: s * 0.3, lum: top ? 1.4 : 0.75 });
    }
    // the words: lines of dots, short at the end of a paragraph; and on the right a figure, the mark
    const rows = 19;
    for (let i = 0; i < rows; i++) {
      const z = mix(D * 0.84, -D * 0.84, i / (rows - 1)); // (the top of a page is away from the reader)
      if (s > 0 && i > 5 && i < 13) continue;
      if (i % 7 === 6) continue;
      const end = i % 7 === 5 ? 0.45 + 0.2 * r() : 0.9;
      const [a, b] = s > 0 ? [0.12, end] : [0.9, 1.02 - end];
      const at = (t: number): V3 => { const q = mix(a, b, t); return [s * (0.012 + W * q), rise(q, 0.4) + 0.012, z]; };
      c.string(line(24, at), { every: 0.019, bead: 0.004, dense: i % 7 === 0 ? 5 : 3.4, hue: i % 7 === 0 ? 0.85 : -0.35, white: 0.45, lum: 1.5, size: 1.1 });
      seats.push(at(0.5));
    }
    if (s > 0) {
      const mark = line(150, (t) => { const a = t * Math.PI; const q = Math.cos(5 * a) * 0.23; const [x, z] = [0.52 + q * Math.sin(a), 0.03 + q * Math.cos(a)]; return [0.012 + W * x, rise(x, 0.4) + 0.016, z] as V3; });
      c.tube(mark, 0.009, { dense: 5, hue: 0.9, white: 0.15, lum: 1.6 });
    }
    // the cover
    c.sheet((u, v) => [s * 1.09 * u, -0.27 + 0.055 * u, mix(-D * 1.06, D * 1.06, v)], { grid: [6, 6], thin: true, from: [0, 9, 0], dense: 0.5, hue: -0.75, lum: 0.65 });
    c.wire([[0, -0.27, -D * 1.06], [s * 1.09, -0.215, -D * 1.06], [s * 1.09, -0.215, D * 1.06], [0, -0.27, D * 1.06]], { dense: 4, hue: -0.75, lum: 1.2, white: 0.2 });
  }
  // the pages turning
  for (const [a, h] of [[0.62, 0.5], [1.12, -0.1], [1.75, -0.55]]) {
    c.sheet((u, v) => { const q = a + 0.5 * (u - 0.35) * Math.sin(a * 1.4 + 0.4); return [Math.cos(q) * W * u, 0.05 + Math.sin(q) * W * u * 0.92, mix(-D, D, v)]; }, { grid: [24, 8], thin: true, dense: 0.34, hue: h, lum: 0.5, white: 0.2, fuzz: 0.004 });
    c.wire([-D, D].flatMap((z, k) => { const e = line(20, (t) => { const u = k ? 1 - t : t; const q = a + 0.5 * (u - 0.35) * Math.sin(a * 1.4 + 0.4); return [Math.cos(q) * W * u, 0.05 + Math.sin(q) * W * u * 0.92, z] as V3; }); return e; }), { dense: 2.6, hue: h, white: 0.4, lum: 1.3 });
  }
  return { centre: [0, 0.16, 0], reach: 1.26, rest: [0.24, -0.62, 0], seats };
};

// A chord, as its sound: the loudness at every pitch, standing out round a ring, and how it dies away from one moment
// to the next (the rings above and below).
const ring: Sculptor = (c, { r }) => {
  const [n, moments] = [80, 3];
  const seats: V3[] = [];
  const peaks = [3, 10, 15, 23, 29, 39, 46, 54, 61, 67].map((at) => ({ at, a: 0.45 + 0.55 * r(), w: 1.1 + 1.3 * r(), dies: 0.5 + r() }));
  for (let m = 0; m < moments; m++) {
    const y = (m - (moments - 1) / 2) * 0.13;
    const late = Math.abs(m - (moments - 1) / 2) / ((moments - 1) / 2);
    c.tube(line(120, (t) => spin(t * TAU, 0.46, y)), 0.011, { dense: 2.2, white: 0.2, lum: 1, paint: (d) => { d.hue = 0.95 * Math.sin(d.u * TAU); } });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const loud = Math.max(...peaks.map((p) => { const d = Math.min(Math.abs(i - p.at), n - Math.abs(i - p.at)); return p.a * Math.exp(-((d / p.w) ** 2)) * Math.exp(-late * p.dies * 0.8); }));
      const h = 0.04 + 0.7 * loud + 0.04 * r();
      const hue = 0.95 * Math.sin(a);
      c.tube([spin(a, 0.47, y), spin(a, 0.47 + h, y)], 0.0155, { dense: 1.4, hue, spread: 0.1, lum: 0.62 + 0.7 * loud, white: 0.04, fuzz: 0.003 });
      c.ball(spin(a, 0.47 + h, y), 0.024, { dense: 2.2, hue, spread: 0.08, lum: 1.1 + 0.5 * loud, white: 0.1 + 0.4 * loud });
      if (m === (moments - 1) / 2) seats.push(spin(a, 0.53 + h));
    }
  }
  // the note itself, trembling in the middle
  const string = (k: number, amp: number) => line(80, (t) => { const s = Math.sin(t * Math.PI * k) * Math.sin(Math.PI * t) * amp; return [mix(-0.38, 0.38, t), s, 0.5 * s * Math.cos(t * 9)] as V3; });
  for (const [k, amp, h] of [[3, 0.2, 0.7], [5, 0.14, -0.2], [7, 0.1, -0.8]]) c.tube(string(k, amp), 0.0095, { dense: 3.2, hue: h, white: 0.25, lum: 1.4 });
  return { centre: [0, 0, 0], reach: 1.16, rest: [0.2, -0.98, 0.16], seats };
};

// The earth, turning on its stand: land in relief, seas between the lines of a map, cloud over both.
const globe: Sculptor = (c) => {
  const land = (x: number, y: number, z: number) => noise(x * 1.5 + 11, y * 1.5 + 2, z * 1.5) + 0.5 * noise(x * 3.1, y * 3.1 + 5, z * 3.1) + 0.24 * noise(x * 7, y * 7, z * 7 + 3);
  const lean: Turn = [0, 0, -0.41];
  c.sheet(
    (u, v) => {
      const [th, a] = [Math.PI * u, TAU * v];
      const p: V3 = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)];
      const h = land(...p);
      const k = 0.86 * (1 + 0.05 * smooth(0.02, 0.35, h));
      const q = turned([p[0] * k, p[1] * k, p[2] * k], lean);
      return [q[0], q[1], q[2], h];
    },
    { grid: [90, 150], from: [0, 0, 0], fuzz: 0.004, paint: (d, r) => {
      const map = Math.max(Math.abs(((d.u * 12) % 1) - 0.5), Math.abs(((d.v * 24) % 1) - 0.5)) > 0.475;
      if (d.w > 0.05) {
        d.hue = mix(0.42, -0.45, smooth(0.05, 0.62, d.w)) + (r() - 0.5) * 0.25;
        d.lum = 0.95 + 0.5 * smooth(0.2, 0.6, d.w);
        d.white = d.u < 0.09 || d.u > 0.92 ? 0.7 : r() < 0.05 ? 0.7 : 0.03;
      } else {
        const shore = smooth(-0.1, 0.05, d.w);
        d.hue = 1 - 0.3 * shore + (r() - 0.5) * 0.12;
        d.lum = map ? 1.1 : 0.42 + 0.5 * shore * shore;
      }
    } },
  );
  c.group(0.05, () => c.mist(1, (d, u, v, r) => { const h = 2 * u - 1; const s = Math.sqrt(1 - h * h); const w: V3 = [s * Math.cos(TAU * v), h, s * Math.sin(TAU * v)]; const on = noise(w[0] * 2.2, w[1] * 5.5 + 9, w[2] * 2.2); [d.x, d.y, d.z] = [w[0] * 0.95, w[1] * 0.95, w[2] * 0.95]; [d.nx, d.ny, d.nz] = w; d.white = 0.85; d.lum = on > 0.12 ? 0.7 : 0.05 * r(); }));
  // the ring that holds it, and its foot
  c.tube(line(110, (t) => turned([0, Math.cos(mix(-0.12, Math.PI + 0.12, t)) * 1.03, Math.sin(mix(-0.12, Math.PI + 0.12, t)) * 1.03], lean)), 0.026, { dense: 1.3, hue: -0.55, lum: 1.1, white: 0.12 });
  for (const s of [1, -1]) c.ball(turned([0, 1.0 * s, 0], lean), 0.045, { dense: 2.4, hue: -0.3, lum: 1.3, white: 0.3 });
  c.lathe([[0.42, -1.32], [0.42, -1.27], [0.16, -1.22], [0.05, -1.14], [0.045, -1.03]], { dense: 1.1, hue: -0.6, lum: 0.95, white: 0.06 });
  const seats: V3[] = [];
  for (let i = 0; i < 500; i++) { const y = 1 - (2 * (i + 0.5)) / 500; const p = spin(i * GOLDEN, Math.sqrt(1 - y * y), y); if (land(...p) > 0.05) seats.push(turned([p[0] * 0.95, p[1] * 0.95, p[2] * 0.95], lean)); }
  return { centre: [0, -0.12, 0], reach: 1.2, rest: [0.3, -0.05, 0], seats };
};

// A balance, one pan a little lower than the other.
const scales: Sculptor = (c) => {
  const lean = 0.13;
  c.lathe([[0.5, -1.12], [0.5, -1.06], [0.44, -1.04], [0.4, -0.98], [0.16, -0.95], [0.075, -0.86], [0.05, -0.7], [0.075, -0.56], [0.045, -0.46], [0.038, 0.2], [0.07, 0.32], [0.042, 0.42], [0.036, 0.72]], { dense: 1.25, fuzz: 0.004, paint: (d, r) => { d.hue = mix(-0.6, 0.25, d.u) + (r() - 0.5) * 0.2; d.lum = 0.95; d.white = r() < 0.08 ? 0.7 : 0.05; } });
  c.ball([0, 0.86, 0], 0.09, { dense: 1.6, hue: 0.6, lum: 1.2, white: 0.15 });
  const beam = (t: number): V3 => turned([mix(-0.98, 0.98, t), 0.69 + 0.1 * Math.cos((t - 0.5) * Math.PI), 0], [0, 0, lean]);
  c.tube(line(60, beam), (t) => 0.018 + 0.03 * Math.sin(Math.PI * t), { dense: 2, hue: 0.45, lum: 1.15, white: 0.12 });
  // the needle that says which way
  c.tube([turned([0, 0.7, -0.05], [0, 0, lean]), turned([0, 0.24, -0.06], [0, 0, lean])], (t) => mix(0.014, 0.004, t), { dense: 4, white: 0.5, lum: 1.4 });
  const seats: V3[] = [];
  for (const s of [0, 1]) {
    const hook = beam(s);
    const pan: V3 = [hook[0], hook[1] - 1.0, 0];
    c.ball(hook, 0.038, { dense: 3, hue: 0.7, lum: 1.3, white: 0.3 });
    c.lathe(Array.from({ length: 13 }, (_, i): [number, number] => { const t = i / 12; return [0.4 * Math.sin((t * Math.PI) / 2), pan[1] - 0.15 * Math.cos((t * Math.PI) / 2)]; }), { at: [pan[0], 0, 0], thin: true, dense: 1.1, hue: s ? 0.75 : -0.7, spread: 0.14, lum: 0.75 });
    c.tube(line(64, (t) => add(pan, spin(t * TAU, 0.4))), 0.014, { dense: 2.6, hue: s ? 0.75 : -0.7, lum: 1.3, white: 0.2 });
    for (let k = 0; k < 4; k++) c.string([hook, add(pan, spin((k / 4) * TAU + 0.5, 0.4))], { every: 0.028, bead: 0.003, dense: 1.9, hue: 0.3, white: 0.4, lum: 1.05 });
    // what's weighed: a heap on one, a cube on the other
    if (s) for (let k = 0; k < 9; k++) c.ball(add(pan, [...spin(k * GOLDEN, k ? 0.13 + 0.05 * (k % 3) : 0)].map((v, i) => (i === 1 ? -0.02 + (k ? 0 : 0.12) : v)) as V3), 0.08, { dense: 1.4, hue: 0.45 + 0.12 * (k % 4), lum: 1, white: 0.06 });
    else c.box(add(pan, [0, 0.05, 0]), [0.14, 0.14, 0.14], { turn: [0.5, 0, 0], dense: 1.4, hue: -0.95, lum: 1, edge: 0.35 });
    for (let k = 0; k < 60; k++) seats.push(add(pan, spin(k * GOLDEN, 0.38 * Math.sqrt(k / 60), 0.03)));
  }
  return { centre: [0, -0.1, 0], reach: 1.24, rest: [0.3, -0.04, 0], seats };
};

// Three gears at right angles to each other, their teeth meeting: whichever way you come, one of them faces you.
const gear: Sculptor = (c) => {
  const seats: V3[] = [];
  // (each is made facing you, then turned and set in its place)
  const cog = (at: V3, turn: Turn, R: number, teeth: number, half: number, phase: number, hue: number) => {
    const step = TAU / teeth;
    const to = (p: V3): V3 => add(at, turned(p, turn));
    const out = (a: number) => { const t = ((((a - phase) / step) % 1) + 1) % 1; const k = smooth(0.12, 0.26, t) * (1 - smooth(0.58, 0.72, t)); return R - 0.075 + k * 0.15; };
    const look = { hue, spread: 0.13, white: 0.04, fuzz: 0.003 };
    // its rim, tooth by tooth; its two faces, cut through between the spokes; its hub
    c.sheet((u, v) => { const a = TAU * u; const q = out(a); return to([Math.cos(a) * q, Math.sin(a) * q, mix(-half, half, v)]); }, { grid: [teeth * 18, 3], from: at, ...look, dense: 1.1, lum: 1.05 });
    for (const s of [-1, 1])
      c.sheet((u, v) => { const a = TAU * u; const q = mix(0.05, out(a), v); return [...to([Math.cos(a) * q, Math.sin(a) * q, s * half]), q] as [number, number, number, number]; }, { grid: [teeth * 14, 12], from: to([0, 0, -s]), ...look, paint: (d, r) => {
        const q = d.w;
        const spoke = Math.abs(Math.sin(((d.u * TAU - phase) * 5) / 2)) * q * 0.4;
        if (q > R * 0.3 && q < R * 0.68 && spoke > 0.045) return false;
        d.lum = Math.abs(q - R * 0.77) < 0.013 || Math.abs(q - R * 0.24) < 0.013 ? 1.5 : 0.8;
        d.white = r() < 0.06 ? 0.75 : 0.04;
      } });
    for (const q of [R * 0.3, R * 0.68]) c.sheet((u, v) => to([Math.cos(TAU * u) * q, Math.sin(TAU * u) * q, mix(-half, half, v)]), { grid: [60, 3], from: q > R * 0.5 ? undefined : at, thin: q > R * 0.5, ...look, dense: 0.8, lum: 0.75 });
    c.tube([to([0, 0, -half * 2]), to([0, 0, half * 2])], 0.07, { dense: 2, hue: hue + 0.4, lum: 1.3, white: 0.2 });
    for (const s of [-1, 1]) c.disc(to([0, 0, s * half * 2]), 0, 0.07, { turn: [turn[0], turn[1] + Math.PI / 2, turn[2]], dense: 2.4, hue: hue + 0.4, lum: 1.4, white: 0.3 });
    for (let i = 0; i < teeth; i++) { const a = phase + (i + 0.42) * step; seats.push(to([Math.cos(a) * (R + 0.09), Math.sin(a) * (R + 0.09), 0])); }
  };
  const [A, B, C] = [0.6, 0.46, 0.34];
  cog([-0.2, -0.12, 0], [0, 0, 0], A, 18, 0.1, 0, -0.1);
  cog([-0.2 + A + 0.07, -0.12, B - 0.02], [Math.PI / 2, 0, 0], B, 14, 0.1, 0.2, 0.75);
  cog([-0.2, -0.12 + A + 0.07, C - 0.02], [0, Math.PI / 2, 0], C, 10, 0.1, 0.3, -0.85);
  return { centre: [0, 0.06, 0.2], reach: 1.02, rest: [0.42, -0.24, 0], seats };
};

// Anything else: a dense, glowing sphere, its dots in rows, one color running into the next, a band of light round it.
const sphere: Sculptor = (c) => {
  const rows = 40;
  c.sheet((u, v) => { const [th, a] = [Math.PI * u, TAU * v]; return [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)]; }, { grid: [48, 64], from: [0, 0, 0], fuzz: 0.005, paint: (d, r) => {
    const row = Math.abs(((d.u * rows) % 1) - 0.5) > 0.26;
    const patch = noise(d.x * 1.9 + 3, d.y * 1.9, d.z * 1.9);
    const fine = noise(d.x * 5, d.y * 5 + 7, d.z * 5);
    d.hue = patch * 0.95 + fine * 0.3 + (r() - 0.5) * 0.25;
    d.lum = (row ? 1.35 : 0.5) * (0.75 + 0.55 * smooth(-0.3, 0.45, fine));
    d.white = r() < 0.1 ? 0.85 : 0.04;
    if (r() < 0.22) { const off = 0.06 * r() * r(); d.off = true; d.x += d.nx * off; d.y += d.ny * off; d.z += d.nz * off; }
  } });
  c.group(0.05, () => c.mist(1, (d, u, v, r) => { const h = 2 * u - 1; const s = Math.sqrt(1 - h * h); const R = 1.03 + 0.16 * r() * r(); [d.x, d.y, d.z] = [R * s * Math.cos(TAU * v), R * h, R * s * Math.sin(TAU * v)]; d.lum = 0.7; d.white = 0.3; }));
  return { centre: [0, 0, 0], reach: 1.12 };
};

export const SCULPTURES = { brain, bell, scatter, chip, net, rose, torus, klein, surface, primes, plot, atom, galaxy, waves, candles, crossing, helix, tree, heart, molecule, column, labyrinth, truth, hourglass, speech, book, ring, globe, scales, gear, sphere } satisfies Record<string, Sculptor>;
export type SculptureKey = keyof typeof SCULPTURES;

// How far each reaches, for a size of 1: sideways (whichever way it's turned), up and down. The world is set out by
// these, so nothing in it covers anything else (arrange.ts). Measured: world.test.mjs holds each to it.
export const REACH: Record<SculptureKey, [side: number, up: number, down: number]> = {
  brain: [1.09, 1.17, 1.35],
  bell: [1.02, 0.73, 0.74],
  scatter: [1.15, 0.85, 1.09],
  chip: [0.98, 0.64, 0.76],
  net: [0.95, 0.71, 0.71],
  rose: [0.90, 1.02, 0.70],
  torus: [0.99, 0.78, 0.77],
  klein: [0.82, 1.03, 0.89],
  surface: [1.02, 0.66, 0.59],
  primes: [0.98, 0.56, 0.69],
  plot: [1.07, 0.55, 0.63],
  atom: [1.01, 0.98, 0.97],
  galaxy: [0.98, 0.81, 0.81],
  waves: [1.13, 0.75, 0.45],
  candles: [0.98, 1.06, 0.76],
  crossing: [1.01, 0.94, 0.75],
  helix: [0.67, 1.00, 1.04],
  tree: [1.10, 0.71, 1.03],
  heart: [0.66, 1.05, 0.82],
  molecule: [1.21, 0.53, 0.70],
  column: [0.60, 0.98, 1.00],
  labyrinth: [0.97, 0.89, 0.73],
  truth: [1.02, 0.86, 0.64],
  hourglass: [0.66, 0.94, 0.94],
  speech: [0.93, 0.48, 0.48],
  book: [1.06, 0.84, 0.63],
  ring: [0.93, 0.85, 0.85],
  globe: [0.86, 0.91, 1.01],
  scales: [1.18, 0.84, 0.83],
  gear: [0.92, 0.69, 0.87],
  sphere: [0.97, 0.94, 0.94],
};

// A sculpture, ready to be drawn point by point: draw(out, n) goes on until there are n. In its own space, about 1 from
// its middle to its edge.
export type Sculpted = { draw: (out: Cast, n: number) => void; seats: V3[]; tips: V3[] };
export function sculpt(key: SculptureKey, ask: { parts: string[]; plot: Plot | null }, seed: number): Sculpted {
  const s = hashOf(key, seed >>> 0);
  const clay = new Clay(rng(s));
  const made: Made = (SCULPTURES[key] as Sculptor)(clay, { r: clay.r, ...ask });
  return { draw: caster(clay, s, made), seats: (made.seats ?? []).map((p) => stood(p, made)), tips: (made.tips ?? []).map((p) => stood(p, made)) };
}
