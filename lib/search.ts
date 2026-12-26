// Matching what someone typed against a post. Every word has to appear somewhere in it, in any order; "words in
// quotes" have to appear together. Case, accents, commas, hyphens and quotes don't matter, nor do the spaces in a
// formula ("d=40" finds "d = 40"), and TeX matches both ways ("alpha" finds $\alpha$, and so does "α").
import { texToPlain } from "@/lib/tex/plain";

export const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Text as it's compared: folded, punctuation to spaces, no spaces round an operator.
export const even = (text: string) =>
  fold(text)
    .replace(/['’‘]/g, "")
    .replace(/["“”`,;:!?()[\]{}$&~…–—-]+|\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/ ?([=+^_<>≤≥×*/|]) ?/g, "$1")
    .trim();

// What you typed, as words to look for (at most 8), and quoted phrases whole.
export function searchTerms(query: string): string[] {
  const phrases: string[] = [];
  const rest = query.replace(/["“”]([^"“”]+)["“”]/g, (_, phrase: string) => {
    phrases.push(even(phrase));
    return " ";
  });
  return [...new Set([...phrases, ...even(rest).split(" ")].filter(Boolean))].slice(0, 8);
}

export type Searchable = { title: string; author: string; tags: string; body: string };

// Each part kept twice: as written (so "mathbb" or "\alpha" match) and readable (so "α" or "ℝ" match).
const both = (text: string) => {
  const [written, readable] = [even(text), even(texToPlain(text))];
  return written === readable ? written : `${written} | ${readable}`;
};
export const searchable = (post: { title?: string; author: string; tags: string; body: string }): Searchable => ({ title: both(post.title ?? ""), author: even(post.author), tags: even(post.tags), body: both(post.body) });

// How well a post matches: 0 = it doesn't; more = better (title 5, author 4, field and contents 2, the rest 1; and
// more again when a word starts where the term does, or the title has the whole of what was typed).
export function searchScore(post: Searchable, terms: string[]): number {
  let total = 0;
  for (const term of terms) {
    const [text, weight] = post.title.includes(term) ? [post.title, 5] : post.author.includes(term) ? [post.author, 4] : post.tags.includes(term) ? [post.tags, 2] : [post.body, 1];
    const at = text.indexOf(term);
    if (at < 0) return 0;
    total += weight + (at === 0 || text.includes(` ${term}`) ? weight / 2 : 0);
  }
  return total + (terms.length > 1 && post.title.includes(terms.join(" ")) ? 10 : 0);
}

// How many letters apart two words are, a swapped pair counting as one; anything past `most` is just "more".
function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let [before, last] = [[] as number[], Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > most) return most + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}

// The word that was probably meant by one nothing has: the closest one there is, the commoner of two as close.
export function nearestWord(term: string, words: ReadonlyMap<string, number>): string | null {
  if (!/^\p{L}{4,}$/u.test(term)) return null;
  let most = term.length < 8 ? 1 : 2;
  let best: string | null = null;
  for (const [word, times] of words) {
    const n = apart(term, word, most);
    if (n < most || (n === most && (best === null || times > (words.get(best) ?? 0)))) [best, most] = [word, n];
  }
  return best;
}
