// Naming results. A paper's theorems carry their author's name ("Lin's Theorem") once enough ideas have
// been built on the paper: a theorem's card, its share image and the honors all agree on when, here.

export const NAMED_AFTER = 2; // ideas built on a paper before its results carry the author's name
export const UPRIGHT = new Set(["Definition", "Remark", "Example", "Note"]); // set upright in LaTeX; the rest are italic

export const lastName = (author: string) => author.trim().split(/\s+/).pop() || "Anonymous";
export const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`);
// "Lin's Theorem", whether or not it has earned the name yet.
export const resultName = (author: string, env: string) => `${possessive(lastName(author))} ${env}`;
export const isNamed = (builds: number) => builds >= NAMED_AFTER;
