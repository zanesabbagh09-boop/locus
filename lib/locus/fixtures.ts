// Made-up writers, for the tests, for ?demo= in development and for /about's sample (never shown as anyone's, never
// saved). The same name gives the same writer, on any day: they all stop writing at NOW.
import { beginning, type Source, type Writing } from "./sources.ts";
import { hashOf, rng } from "./space.ts";

const TITLES: Record<string, string[]> = {
  Mathematics: ["The 37% rule", "Fixed points of a quadratic recurrence", "Gaps between primes, by hand", "Tilings with one odd tile", "A Klein bottle in four pieces", "Counting colorings of a graph", "Knots that look the same", "Where a surface stops rising", "How often a random walk comes home", "Sphere packing in small boxes", "A power series for the impatient", "A sieve for very large numbers"],
  Physics: ["Standing waves in a square room", "Weighing a galaxy by its light", "Interference from two uneven slits", "The last orbit of a comet", "How a lens bends a pulse", "Tunnelling through a thin wall", "A pendulum that forgets", "Dark matter in small galaxies"],
  "Computer Science": ["A hash table that never grows", "Sorting almost sorted lists", "Caches that forget on purpose", "Consensus with one slow machine", "What a small language model forgets", "Gradient descent on a bad day", "Which node to remove first", "Rumors on a scale-free network"],
  Economics: ["Supply and demand in a small town", "An auction where nobody lies", "The minimum wage, twenty years on", "Volatility after the close", "What a bond yield expects", "The price of waiting"],
  Biology: ["How a cell decides to divide", "Gene expression in developing neurons", "Predators in a warming lake", "Moths and street light", "Two copies of the same gene", "Speciation on two small islands", "Counting trees in a rainforest"],
  Psychology: ["Why unfinished tasks stay in mind", "Attention is not a spotlight", "Habit formation in the first sixty days", "The recall of a familiar face", "Reliability of short intelligence scales", "What coefficient alpha does not say", "Practice effects over five retests", "Ten questions instead of sixty", "Rapid guessing on low stakes tests", "Stopping rules for adaptive tests", "Learning curves and the skill ceiling", "Faking good on a personality test"],
  Philosophy: ["Knowledge without certainty", "Personal identity after a perfect copy", "Is a promise a kind of debt", "Blame without free will", "Plato on the best kind of doubt"],
  Other: ["Letters from a small empire", "A chord that will not resolve", "How a dialect ends", "The narrator who does not know", "Color in impressionist painting"],
};
const IDEAS = ["does this survive fewer items?", "the same bound holds if $n$ is odd, with a shorter proof", "try it with two walkers instead of one", "is the curve an artifact of averaging?", "what happens when the memory runs out", "there's a counterexample at $k = 7$"];
// (what most made-up writers write in, the most in the first)
const ALL: [field: string, share: number][] = [["Psychology", 30], ["Mathematics", 18], ["Computer Science", 14], ["Physics", 10], ["Biology", 10], ["Economics", 9], ["Philosophy", 5], ["Other", 4]];

export const NOW = Date.UTC(2026, 11, 23, 12);
const DAY = 86_400_000;

// n papers over some months up to now, busy ones and slow ones; the first came out in the first of them. quiet: months
// (counted from the first) with nothing in them.
export function writingOf(n: number, { months, fields = ALL, quiet = [], ideas = 0.2, drafts = 2, seed = "a writer" }: { months: number; fields?: [string, number][]; quiet?: number[]; ideas?: number; drafts?: number; seed?: string }): Writing {
  const r = rng(hashOf(`${seed}|${n}`));
  const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const now = new Date(NOW);
  const start = (m: number) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1) + m, 1);
  const busy = Array.from({ length: months }, (_, m) => (quiet.includes(m) ? 0 : Math.exp(0.7 * normal())));
  const all = busy.reduce((a, b) => a + b, 0) || 1;
  const pickFrom = <T,>(list: [T, number][]): T => {
    let left = r() * list.reduce((a, [, w]) => a + w, 0);
    return (list.find(([, w]) => (left -= w) < 0) ?? list[0])[0];
  };
  const used = new Map<string, number>();
  const titled = (field: string) => {
    const [k, titles] = [used.get(field) ?? Math.floor(r() * 5), TITLES[field]];
    used.set(field, k + 1);
    return titles[k % titles.length] + (k < titles.length ? "" : `, part ${Math.floor(k / titles.length) + 1}`);
  };
  const papers = Array.from({ length: n }, (_, i): Source => {
    let [left, m] = [((i + r()) / n) * all, 0];
    while (m < months - 1 && (left -= busy[m]) > 0) m++;
    if (i === 0) m = 0;
    const field = pickFrom(fields);
    const date = Math.min(NOW - DAY, start(m) + r() * (start(m + 1) - start(m) - DAY));
    return { id: `paper:demo-${i}`, kind: "paper", title: titled(field), field, date: Math.round(Math.max(date, start(m))), href: `/p/demo-${i}`, words: Math.round(Math.min(40_000, Math.max(180, 2200 * Math.exp(0.85 * normal())))) };
  });
  const thoughts = papers.flatMap((p, i): Source[] => {
    if (r() >= ideas) return [];
    const text = IDEAS[i % IDEAS.length];
    return [{ id: `idea:demo-${i}`, kind: "idea", title: beginning(text), field: p.field, date: Math.min(NOW - DAY / 2, p.date + 9 * DAY * r()), href: null, words: text.split(" ").length, buildsOn: p.id }];
  });
  const unfinished = Array.from({ length: n ? drafts : 0 }, (_, i): Source => {
    const field = pickFrom(fields);
    return { id: `draft:demo-${i}`, kind: "draft", title: titled(field), field, date: NOW - i * DAY, href: null, words: Math.round(300 + 2400 * r()) };
  });
  return { papers, ideas: thoughts, drafts: unfinished };
}

// The ?demo= presets (development only: the page asks for them only outside production). gaps: several months with
// nothing in them; one-field: only psychology; sample: /about's; a number: that many papers.
export function demoWriting(name: string): Writing | null {
  if (name === "gaps") return writingOf(18, { months: 34, quiet: [3, 4, 5, 6, 10, 11, 15, 16, 17, 18, 19, 20, 21, 26, 27, 30], seed: "gaps" });
  if (name === "one-field") return writingOf(40, { months: 24, fields: [["Psychology", 1]], seed: "one field" });
  if (name === "sample") return writingOf(56, { months: 26, ideas: 0.1, drafts: 0, seed: "sample" });
  const n = Math.min(2000, Math.round(Number(name)));
  if (!name.trim() || !Number.isFinite(n) || n < 0) return null;
  return writingOf(n, { months: n < 2 ? 1 : Math.round(1.3 * n ** 0.72), drafts: n < 5 ? 0 : 2 });
}
