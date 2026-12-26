// Where \insert puts a graph.  Run with:  npx -y tsx scripts/test-insert.ts
import { insertSpot, spotNote } from "../lib/latex/insertSpot";

let failed = 0;
// `|` is the cursor (none: never clicked). The note, and the line the figure goes after.
function check(name: string, marked: string, note: string, after: string) {
  const at = marked.indexOf("|");
  const source = marked.replace("|", "");
  const s = insertSpot(source, at === -1 ? null : at);
  const got = [spotNote(s), source.split("\n")[s.line - 1]];
  const ok = got[0] === note && got[1] === after;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : got);
  if (!ok) failed++;
}
const doc = (body: string, top = "") => `\\documentclass{article}${top}\n\\begin{document}\n\\maketitle\n\\begin{abstract}\nShort.\n\\end{abstract}\n\\section{The rule}\n${body}\n\\end{document}\n`;

check("in a sentence", doc("One li|ne.\nTwo."), "% goes after line 8, in 'The rule'", "One line.");
check("never clicked: the end", doc("One.\nTwo."), "% goes after line 9, in 'The rule', at the end of the paper", "Two.");
check("the preamble: under the title and abstract", doc("One.", "|"), "% goes after line 6 (your cursor is in the preamble)", "\\end{abstract}");
check("the abstract", doc("One.").replace("Short", "Sh|ort"), "% goes after line 6 (your cursor is in the abstract)", "\\end{abstract}");
check("no title", "\\documentclass{a|rticle}\n\\begin{document}\nHi.\n\\end{document}", "% goes after line 2 (your cursor is in the preamble)", "\\begin{document}");
check("an equation", doc("\\begin{align*}\na|&=b\\\\[2pt]\nc&=d\n\\end{align*}\nAfter."), "% goes after line 11, in 'The rule' (your cursor is in an equation)", "\\end{align*}");
check("\\[ \\]", doc("\\[\na|\n\\]\nAfter."), "% goes after line 10, in 'The rule' (your cursor is in an equation)", "\\]");
check("$$ $$", doc("$$\na|\n$$\nAfter."), "% goes after line 10, in 'The rule' (your cursor is in an equation)", "$$");
check("$x$ in a sentence: just its line", doc("Let $x|$ be.\nAfter."), "% goes after line 8, in 'The rule'", "Let $x$ be.");
check("a table with a tabular in it", doc("\\begin{table}\n\\begin{tabular}{c}\n1|\n\\end{tabular}\n\\caption{T}\n\\end{table}"), "% goes after line 13, in 'The rule' (your cursor is in a table)", "\\end{table}");
check("another figure", doc("\\begin{figure}[h]\n|x\n\\end{figure}\nAfter."), "% goes after line 10, in 'The rule' (your cursor is in a figure)", "\\end{figure}");
check("the line that opens an equation", doc("|\\begin{equation}\nx\n\\end{equation}"), "% goes after line 10, in 'The rule' (your cursor is in an equation)", "\\end{equation}");
check("right after an equation", doc("\\begin{equation}\nx\n\\end{equation}|\nAfter."), "% goes after line 10, in 'The rule'", "\\end{equation}");
check("a footnote over two lines", doc("Word\\footnote{a|\nb} more.\nAfter."), "% goes after line 9, in 'The rule' (your cursor is in a command)", "b} more.");
check("a theorem is fine", doc("\\begin{theorem}\nTr|ue.\n\\end{theorem}"), "% goes after line 9, in 'The rule'", "True.");
check("a lone $ and 100\\%", doc("Costs $5, 100\\% sure|.\n\nNext $6."), "% goes after line 8, in 'The rule'", "Costs $5, 100\\% sure.");
check("an equation in a comment", doc("% \\begin{equation}\nHe|re."), "% goes after line 9, in 'The rule'", "Here.");
check("after \\end{document}", doc("One.") + "|", "% goes after line 8, in 'The rule'", "One.");
check("the section it's in", doc("One.\n\\subsection{Why $x$ \\emph{wins}\\label{s}}\nTw|o."), "% goes after line 10, in 'Why x wins'", "Two.");
check("nothing at all", "|", "% goes after line 1", "");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
