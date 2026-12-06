// Searching Discover. Every word you type has to appear somewhere in the post, in any order; case and accents
// don't matter, and TeX matches both ways ("alpha" finds $\alpha$, and so does "α"). Posts where the words are
// in the title or the author's name come first.
import { texToPlain } from "@/lib/tex/plain";

export const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// What you typed, as words to look for (at most 8).
export const searchTerms = (query: string) => fold(query).split(/\s+/).filter(Boolean).slice(0, 8);

export type Searchable = { title: string; author: string; tags: string; body: string };

// Each part kept twice: as written (so "mathbb" or "\alpha" match) and readable (so "α" or "ℝ" match).
const both = (text: string) => fold(`${text} ${texToPlain(text)}`);

export function searchable(post: { title?: string; author: string; field: string; contents?: string[]; body: string }): Searchable {
  return {
    title: both(post.title ?? ""),
    author: fold(post.author),
    tags: fold(`${post.field} ${(post.contents ?? []).join(" ")}`),
    body: both(post.body),
  };
}

// How well a post matches: 0 = it doesn't; more = better (title 5, author 4, field and contents 2, the rest 1).
export function searchScore(post: Searchable, terms: string[]): number {
  let total = 0;
  for (const term of terms) {
    const weight = post.title.includes(term) ? 5 : post.author.includes(term) ? 4 : post.tags.includes(term) ? 2 : post.body.includes(term) ? 1 : 0;
    if (weight === 0) return 0;
    total += weight;
  }
  return total;
}

// A word as a pattern for the database's ilike, with the characters its filter syntax reserves taken out.
export function serverTerm(terms: string[]) {
  const longest = [...terms].sort((a, b) => b.length - a.length)[0] ?? "";
  return longest.replace(/[\\"*%,()_]/g, " ").trim();
}
