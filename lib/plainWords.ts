// The words a beginner can get stuck on, each said in one sentence. Shown behind an ⓘ (components/Meaning.tsx).
export const PLAIN_WORDS = {
  publish: "publishing puts your paper on locus for anyone to read. you can update it or take it down whenever you like.",
  compile: "compiling turns what you typed on the left into the finished page. it happens by itself as you write.",
  cite: "citing says where something came from. copy the line for your references, or press \\buildon to use it here.",
  buildon: "building on a paper means posting an idea it gave you. the two stay linked, so its readers can find yours.",
} as const;
export type PlainWord = keyof typeof PLAIN_WORDS;
