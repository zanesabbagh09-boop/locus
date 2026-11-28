import { ARROWS, EXAMPLE_REACTION, findReactionsInSource, parseCe, reactionToCe, type Reaction } from "../lib/chem/reaction";

let failed = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
};

// Round trip: boxes → \ce → boxes, for every arrow.
for (const { value: arrow } of ARROWS) {
  const r: Reaction = { ...EXAMPLE_REACTION, reactants: "SO4^2- + Ba^2+", arrow, products: "BaSO4 v", above: "\\Delta", below: "H2O" };
  const back = parseCe(reactionToCe(r));
  check(`round trip ${arrow}`, JSON.stringify(back) === JSON.stringify({ reactants: r.reactants, arrow, products: r.products, above: r.above, below: r.below }));
}
check("no conditions", JSON.stringify(parseCe("\\ce{2H2 + O2 -> 2H2O}")) === JSON.stringify({ reactants: "2H2 + O2", arrow: "->", products: "2H2O", above: "", below: "" }));
check("not a reaction → null", parseCe("\\ce{H2O}") === null);

const src = "Text \\ce{NaCl} here.\n\n\\begin{equation}\n  \\ce{A -> B}\n\\end{equation}\n\n\\[\n  \\ce{C <=> D}\n\\]\n";
const found = findReactionsInSource(src);
check("finds 3 reactions", found.length === 3);
check("1st is in a sentence", found[0].layout === "inline" && src.slice(found[0].blockStart, found[0].blockEnd) === "\\ce{NaCl}");
check("2nd: the whole equation block", found[1].layout === "numbered" && src.slice(found[1].blockStart, found[1].blockEnd).startsWith("\\begin{equation}") && src.slice(found[1].blockStart, found[1].blockEnd).endsWith("\\end{equation}"));
check("3rd: the whole \\[ \\] block", found[2].layout === "unnumbered" && src.slice(found[2].blockStart, found[2].blockEnd) === "\\[\n  \\ce{C <=> D}\n\\]");
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
