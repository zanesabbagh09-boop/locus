// npx -y tsx scripts/test-panels.ts: what the editor's tabs write and read back, without a browser.
// One typed line of chemistry gives the same LaTeX the four boxes did; a circuit's parts change one at a time.
import { EXAMPLE_LINE, EXAMPLE_REACTION, findReactionsInSource, lineFrom, lineProblem, lineToCe, lineToLatex, reactionToLatex, type ChemLine } from "../lib/chem/reaction";
import { CIRCUIT_GALLERY } from "../lib/physics/circuit";
import { changePart, findParts, readLoop, readValue, writeLoop, writeValue } from "../lib/physics/parts";
import { addEntries, tidyEntry, whatIs, withoutEntry } from "../lib/references/lookup";
import { parseBibtex } from "../lib/references/bibtex";

let failed = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
};
const line = (text: string, more: Partial<ChemLine> = {}): ChemLine => ({ text, above: "", below: "", layout: "inline", ...more });

check("the example is byte for byte what it was", lineToLatex(EXAMPLE_LINE), reactionToLatex(EXAMPLE_REACTION));
check("over and under the arrow too", lineToLatex(line("A <=> B", { above: "\\Delta", below: "Pt", layout: "unnumbered" })), reactionToLatex({ reactants: "A", arrow: "<=>", products: "B", above: "\\Delta", below: "Pt", layout: "unnumbered" }));
for (const [typed, ce] of [
  ["H2O", "\\ce{H2O}"],
  ["H₂O", "\\ce{H2O}"],
  ["SO4^2-", "\\ce{SO4^2-}"],
  ["Fe^3+", "\\ce{Fe^3+}"],
  ["H2C=CH2", "\\ce{H2C=CH2}"],
  ["2H2+O2->2H2O", "\\ce{2H2 + O2 -> 2H2O}"],
  ["2H2 + O2 → 2H2O", "\\ce{2H2 + O2 -> 2H2O}"],
  ["N2+3H2=2NH3", "\\ce{N2 + 3H2 -> 2NH3}"],
  ["N2 + 3H2 = 2NH3", "\\ce{N2 + 3H2 -> 2NH3}"],
  ["Ba^2+ + SO4^2- -> BaSO4 v", "\\ce{Ba^2+ + SO4^2- -> BaSO4 v}"],
  ["Ba^2++SO4^2-->BaSO4", "\\ce{Ba^2+ + SO4^2- -> BaSO4}"],
] as const) check(`typed ${typed}`, lineToCe(line(typed)), ce);
check("half a reaction says what's next", lineProblem(line("2H2 + O2 ->"))?.box, "text");
check("a bad sign is caught in its own box", lineProblem(line("A -> B", { above: "$x" }))?.box, "above");
const paper = "\\ce{H2O} and\n\\begin{equation}\n  \\ce{A ->[{\\Delta}][{Pt}] B}\n\\end{equation}\n\\[ \\ce{A -> B -> C} \\]";
for (const f of findReactionsInSource(paper)) {
  const latex = paper.slice(f.blockStart, f.blockEnd);
  check(`opened and left alone: ${f.ce}`, lineToLatex(lineFrom(f, latex)), latex);
}

for (const g of CIRCUIT_GALLERY) {
  const parts = findParts(g.code);
  check(`${g.name}: writing every value back changes nothing`, parts.reduce((code, _, i) => changePart(code, findParts(code)[i], { value: writeValue(readValue(findParts(code)[i].value)) }), g.code), g.code);
}
check("which circuits are one loop", CIRCUIT_GALLERY.filter((g) => readLoop(g.code)).map((g) => g.name), ["Series RC", "Series RLC (AC)", "LED + resistor", "RC with a switch"]);
const rc = CIRCUIT_GALLERY[0].code;
check("a value with a unit", changePart(rc, findParts(rc)[1], { value: writeValue("10 kohm") }), rc.replace("$R$", "$10\\,\\mathrm{k\\Omega}$"));
check("…reads back as typed", readValue(writeValue("4.7 µF")), "4.7 µF");
check("another part, same value", changePart(rc, findParts(rc)[1], { kind: "L" }), rc.replace("to[R,", "to[L,"));
check("a value taken out", changePart(rc, findParts(rc)[1], { value: "" }), rc.replace("to[R, l=$R$]", "to[R]"));
check("a value put on a meter", changePart("\\draw (0,0) to[ammeter] (3,0);", findParts("to[ammeter]").map((p) => ({ ...p, start: p.start + 12, end: p.end + 12 }))[0], { value: "$A$" }), "\\draw (0,0) to[ammeter, l=$A$] (3,0);");
check("a part added to the loop", writeLoop(["battery1", "R", "L", "C"]), "\\draw (0,0) to[battery1] (0,3) to[R] (3,3) to[L] (6,3) to[C] (6,0) -- (0,0);");
for (const [typed, want] of [
  ["10.1038/nature12373", { kind: "doi", doi: "10.1038/nature12373" }],
  ["https://doi.org/10.1038/nature12373.", { kind: "doi", doi: "10.1038/nature12373" }],
  ["https://www.pnas.org/doi/full/10.1073/pnas.1805832115", { kind: "doi", doi: "10.1073/pnas.1805832115" }],
  ["https://arxiv.org/abs/1706.03762v5", { kind: "doi", doi: "10.48550/arXiv.1706.03762" }],
  ["1706.03762", { kind: "doi", doi: "10.48550/arXiv.1706.03762" }],
  ["https://locus.pub/p/some-paper-1a2b", { kind: "locus", slug: "some-paper-1a2b" }],
  ["https://example.com/a-page", { kind: "link" }],
  ["Attention is all you need", { kind: "title", title: "Attention is all you need" }],
  ["@book{a, title={B}}", { kind: "bibtex" }],
] as const) check(`it's a ${want.kind}: ${typed}`, whatIs(typed), want);
const raw = " @article{Kucsko_2013, title={Heat & $\\less$i$\\greater$light$\\less$/i$\\greater$ in <b>50%</b> of cells}, volume={500}, ISSN={1476-4687}, DOI={10.1/a_b}, journal={Nature}, author={Kucsko, G. and Müller, P.}, year={2013}, month=July, pages={54–58} }";
const tidy = tidyEntry(raw)!;
check("a registry's entry, made fit to print", tidy, "@article{kucsko2013heat,\n  author = {Kucsko, G. and Müller, P.},\n  title = {Heat \\& light in 50\\% of cells},\n  journal = {Nature},\n  volume = {500},\n  pages = {54--58},\n  year = {2013},\n  doi = {10.1/a_b}\n}");
const one = addEntries("", tidy);
check("added", one.added, ["kucsko2013heat"]);
check("not twice", addEntries(one.text, tidy).text, one.text);
const two = addEntries(one.text, "@string{n = {Nature}}\n@book{euler1740, author={Euler}, title={De summis}, journal=n, year=1740}");
check("an @string comes along", [two.added, two.text.includes("@string{n = {Nature}}")], [["euler1740"], true]);
check("one taken out leaves the other as it was", withoutEntry(two.text, parseBibtex(two.text).entries[1]).includes(tidy), true);
check("the last one out leaves nothing", withoutEntry(one.text, parseBibtex(one.text).entries[0]).trim(), "");
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
