import { apa, bibtex, citeKey, plainCitation } from "../lib/social/cite";
import { texFromText } from "../lib/tex/plainText";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};
const paper = { title: "Quantum Tunneling in 1D Wells", authorName: "Ada Lovelace", publishedAt: Date.parse("2026-11-28T12:00:00Z"), slug: "quantum-tunneling" };

check("key: last name + year + first real word", citeKey(paper) === "lovelace2026quantum", citeKey(paper));
const bib = bibtex(paper, "https://locus.pub");
check("BibTeX has the link and year", bib.includes("howpublished = {\\url{https://locus.pub/p/quantum-tunneling}}") && bib.includes("year = {2026}"), bib);
check("BibTeX escapes & % #", bibtex({ ...paper, title: "R&D at 50% #1" }, "x").includes("title = {R\\&D at 50\\% \\#1}"));
check("BibTeX leaves math alone and says the month", bibtex({ ...paper, title: "On $x_1 + y$ and snake_case" }, "x").includes("title = {On $x_1 + y$ and snake\\_case}") && bib.includes("month = nov") && bib.includes("url = {https://locus.pub/p/quantum-tunneling}"));
check("APA format", apa(paper, "https://locus.pub") === "Lovelace, A. (2026, November 28). Quantum Tunneling in 1D Wells. locus. https://locus.pub/p/quantum-tunneling", apa(paper, "https://locus.pub"));
const by = (authorName: string) => apa({ ...paper, authorName }, "x").split(" (")[0];
for (const [name, want] of [["Maria van der Berg", "van der Berg, M."], ["Jean-Pierre Serre", "Serre, J.-P."], ["Ada Lovelace and Charles Babbage", "Lovelace, A., & Babbage, C."], ["Ann Bell, Bo Cruz, Cy Dunn", "Bell, A., Cruz, B., & Dunn, C."], ["Euclid", "Euclid."], ["Varga, Ivo", "Varga, Ivo."], ["Martin King Jr.", "King, M., Jr."], ["", "Anonymous."]])
  check(`APA name: ${name || "(none)"}`, by(name) === want, by(name));
check("the date is the same wherever it's copied", apa({ ...paper, publishedAt: Date.parse("2026-12-31T23:30:00Z") }, "x").includes("(2026, December 31)"));
check("a key without its accents", citeKey({ ...paper, authorName: "Elif Özdemir" }) === "ozdemir2026quantum");
check("in words", plainCitation({ ...paper, number: 25 }, "x") === "Ada Lovelace, “Quantum Tunneling in 1D Wells”, locus, no. 25, 28 November 2026, x/p/quantum-tunneling", plainCitation({ ...paper, number: 25 }, "x"));

// what's typed in the title box, on its way into LaTeX
for (const [typed, want] of [["Snake_case & 2^n", "Snake\\_case \\& 2\\textasciicircum{}n"], ["$x^2 & y_1$ at 50%", "$x^2 & y_1$ at 50\\%"], ["already \\& escaped", "already \\& escaped"], ["costs $5", "costs \\$5"], ["a {b} } {c", "a {b} \\} \\{c"], ["zero\u200bwidth\u202e", "zerowidth"], ["\\textbf{a_b}", "\\textbf{a\\_b}"], ["α → β", "\\ensuremath{\\alpha} \\ensuremath{\\rightarrow} \\ensuremath{\\beta}"], ["ends in \\", "ends in "]])
  check(`title: ${JSON.stringify(typed)}`, texFromText(typed) === want, texFromText(typed));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
