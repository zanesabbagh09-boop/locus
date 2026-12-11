import { apa, bibtex, citeKey } from "../lib/social/cite";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};
const paper = { title: "Quantum Tunneling in 1D Wells", authorName: "Ada Lovelace", publishedAt: Date.parse("2026-11-28T12:00:00"), slug: "quantum-tunneling" };

check("key: last name + year + first real word", citeKey(paper) === "lovelace2026quantum", citeKey(paper));
const bib = bibtex(paper, "https://locus.pub");
check("BibTeX has the link and year", bib.includes("howpublished = {\\url{https://locus.pub/p/quantum-tunneling}}") && bib.includes("year = {2026}"), bib);
check("BibTeX escapes & % #", bibtex({ ...paper, title: "R&D at 50% #1" }, "x").includes("title = {R\\&D at 50\\% \\#1}"));
check("APA format", apa(paper, "https://locus.pub") === "Ada Lovelace. (2026, November 28). Quantum Tunneling in 1D Wells. locus. https://locus.pub/p/quantum-tunneling", apa(paper, "https://locus.pub"));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
