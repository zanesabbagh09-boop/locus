import { documentStore } from "@/lib/documents";
import { freshDocument } from "@/lib/documents/fresh";
import { parse } from "@/lib/graphs/expr";
import { graphToLatex, PGFPLOTS_PREAMBLE } from "@/lib/graphs/pgf";
import { toTex } from "@/lib/graphs/tex";
import type { GraphSpec } from "@/lib/graphs/types";

// \graph's "put it in a paper": a new draft with that surface in it, as its first figure. Gives back the draft's id.
export async function startPaperWithSurface(expr: string, reach: number): Promise<string> {
  const tex = toTex(parse(expr, ["x"], ["y"]));
  const graph: GraphSpec = {
    id: "g" + Math.random().toString(36).slice(2, 8),
    title: "",
    xLabel: "$x$",
    yLabel: "$y$",
    zLabel: "$z$",
    xMin: -reach,
    xMax: reach,
    view: { az: 35, el: 30 },
    style: "lines",
    series: [{ kind: "surface", expr, look: "height", label: "" }],
  };
  const doc = await freshDocument();
  doc.graphs = { list: [graph], featuredId: graph.id };
  doc.source = doc.source
    .replace("\\begin{document}", () => `${PGFPLOTS_PREAMBLE}\n\\begin{document}`)
    .replace("Begin writing your article here.", () => `This is the graph of $z = ${tex}$.\n\n${graphToLatex(graph)}\n\nBegin writing your article here.`);
  await documentStore.save(doc);
  return doc.id;
}
