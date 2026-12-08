// Everyone on locus has a crest: a small flower that is theirs alone, drawn from their account's id, so it is
// the same everywhere and never changes. It stands in for a photo, seals their papers, and shapes the big
// flower on their profile. And a prime of their own: a number nobody chose, to sign things with.
import { FIELD_COLORS } from "@/lib/fields";

// A number from an id (FNV-1a): the same id always gives the same number.
export function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const isPrime = (n: number) => {
  if (n < 2 || n % 2 === 0) return n === 2;
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
  return true;
};
// Their prime: the first prime at or after a five-digit number their id picks.
export function primeOf(id: string): number {
  let n = 10007 + (seedOf(`prime:${id}`) % 89000);
  while (!isPrime(n)) n++;
  return n;
}

export type Crest = {
  petals: number; // outer petals (5 to 9)
  inner: number; // inner petals (3 to 6)
  outer: string; // the outer petals' color
  core: string; // the inner petals' color
  slim: number; // how narrow the petals are (0.7 to 1.25)
  dots: number; // points around the heart (6 to 12)
  turn: number; // degrees the whole thing is turned
  curl: number; // for the 3D flower: how much its petals bend (0.75 to 1.35)
  plump: number; // …and how wide they are (0.8 to 1.3)
};
const PALETTE = Object.values(FIELD_COLORS);

export function crestOf(id: string): Crest {
  const h = seedOf(id);
  const pick = (shift: number, span: number) => (h >>> shift) % span;
  const outer = pick(0, PALETTE.length);
  return {
    petals: 5 + pick(3, 5),
    inner: 3 + pick(6, 4),
    outer: PALETTE[outer],
    core: PALETTE[(outer + 1 + pick(9, PALETTE.length - 1)) % PALETTE.length],
    slim: 0.7 + pick(12, 12) * 0.05,
    dots: 6 + pick(16, 7),
    turn: pick(19, 72),
    curl: 0.75 + pick(22, 13) * 0.05,
    plump: 0.8 + pick(26, 11) * 0.05,
  };
}
