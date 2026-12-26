// What a search finds: npx -y tsx scripts/test-search.ts
import { nearestWord, searchable, searchScore, searchTerms } from "../lib/search";

const post = searchable({
  title: "Limits of sphere packings",
  author: "Rosa Müller",
  tags: "Mathematics may 15, 2026",
  body: "We test up to $d = 40$, over $\\mathbb{R}^{2}$, for $p^2 + 1$. By Zorn's lemma, a 54-year-old bound at 0.5 on $\\alpha$.",
});
let bad = 0;
const check = (query: string, finds: boolean) => {
  const got = searchScore(post, searchTerms(query)) > 0;
  if (got !== finds) bad++;
  console.log(got === finds ? "ok  " : "FAIL", `${query} ${finds ? "finds it" : "doesn't"}`);
};
for (const q of ["sphere packings", "packings, sphere", '"sphere packings"', "sphere-packings", "“limits of sphere”", "muller", "Müller packings", "d=40", "d = 40", "p^{2}+1", "p^2+1", "zorns lemma", "zorn's", "54 year old", "0.5", "\\alpha", "α", "ℝ", "mathematics may"]) check(q, true);
for (const q of ['"packings sphere"', "d=41", "torus", "sphere torus"]) check(q, false);

const words = new Map([["sphere", 9], ["packings", 5], ["packing", 2], ["spheres", 1], ["elliptic", 3]]);
for (const [typed, meant] of [["pakcings", "packings"], ["eliptic", "elliptic"], ["shpere", "sphere"], ["zzzzzz", null], ["abc", null]] as const) {
  const got = nearestWord(typed, words);
  if (got !== meant) bad++;
  console.log(got === meant ? "ok  " : "FAIL", `${typed}: ${got}`);
}
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
