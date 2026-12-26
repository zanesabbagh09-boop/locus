// npx -y tsx scripts/test-library.ts: a published paper always appears in its author's library, with its draft or
// without it, and the counts agree with the list.
import { draftFromPublished, libraryCounts, libraryEntries, type PublishedCopy } from "../lib/documents/library";
import { newDocument } from "../lib/documents";
import { graphToLatex, PGFPLOTS_PREAMBLE } from "../lib/graphs/pgf";
import { documentFromTemplate, TEMPLATES } from "../lib/templates";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const copy = (documentId: string, title: string, at: number): PublishedCopy => ({
  documentId, publishedAt: at, updatedAt: at, title, authorName: "A. Writer", abstract: "", field: "Mathematics",
  source: `\\documentclass{article}\\begin{document}${title}\\end{document}`, design: { fontSize: "11pt" },
});
const draft = (id: string, at: number) => ({ ...newDocument(), id, updatedAt: at });
const same = () => false;

// A template that comes with a graph: its LaTeX is what the graphs panel would write, and the panel has the graph.
for (const t of TEMPLATES.filter((t) => t.graph)) {
  check(`${t.name}: the graph in its LaTeX is the graph in its panel`, t.source.includes(graphToLatex(t.graph!)) && t.source.includes(PGFPLOTS_PREAMBLE));
  check(`${t.name}: …and the document made from it has that graph, starred`, documentFromTemplate(t).graphs?.featuredId === t.graph!.id);
}

// The reported case: four papers published, and none of their drafts among your documents.
const four = ["Untitled Article", "himoth", "lon 2", "looney"].map((t, i) => copy(`doc-${i}`, t, 1000 + i));
const none = libraryEntries([], four, same);
check("every published paper is listed with no drafts at all", none.length === 4 && four.every((c) => none.some((e) => e.live === c)));
check("…and counted: 4 documents, 4 published, 0 drafts", JSON.stringify(libraryCounts(none)) === JSON.stringify({ documents: 4, published: 4, drafts: 0 }));
check("…each from its published copy, under its draft's id", none.every((e) => e.rebuilt && e.doc.id === e.live!.documentId && e.status === "published"));

// Some drafts there, some missing, one unpublished draft.
const mixed = libraryEntries([draft("doc-0", 5000), draft("doc-9", 4000)], four, same);
check("a paper with its draft is listed once, from the draft", mixed.filter((e) => e.live === four[0]).length === 1 && !mixed.find((e) => e.live === four[0])!.rebuilt);
check("papers without drafts are still listed", four.every((c) => mixed.some((e) => e.live === c)));
check("counts come from the same list", JSON.stringify(libraryCounts(mixed)) === JSON.stringify({ documents: 5, published: 4, drafts: 1 }) && libraryCounts(mixed).documents === mixed.length);
check("most recently changed first", mixed.every((e, i) => i === 0 || mixed[i - 1].doc.updatedAt >= e.doc.updatedAt));
check("a changed draft reads as changed", libraryEntries([draft("doc-0", 1)], four, () => true).find((e) => e.doc.id === "doc-0")!.status === "changed");

// Couldn't ask about publications: documents are still all listed, and nothing claims to be a draft.
const unknown = libraryEntries([draft("doc-0", 1)], null, same);
check("publications unknown: documents listed, status unknown", unknown.length === 1 && unknown[0].status === "unknown" && libraryCounts(unknown).drafts === 0);

// The rebuilt draft keeps what the published copy had.
const rebuilt = draftFromPublished(four[1]);
check("rebuilt draft: LaTeX, title, author, field, design", rebuilt.source === four[1].source && rebuilt.metadata.title === "himoth" && rebuilt.metadata.author === "A. Writer" && rebuilt.metadata.field === "Mathematics" && rebuilt.design.fontSize === "11pt" && rebuilt.design.fontFamily !== undefined);

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
