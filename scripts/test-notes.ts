// npx -y tsx scripts/test-notes.ts: what the editor points out in a paper that compiles (lib/compiler/notes.ts), what
// it leaves alone, and the list it makes of typed dashes (lib/latex/list.ts). No engine, no network.
import { notesOn } from "../lib/compiler/notes";
import { listAt } from "../lib/latex/list";

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n     ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
};
const on = (body: string) => notesOn(`\\documentclass{article}\n\\begin{document}\n${body}\n\\end{document}`);
const says = (body: string, what: RegExp | null) => {
  const notes = on(body);
  check(`${body.replace(/\n/g, " / ")}: ${what ? "is pointed out" : "is left alone"}`, what ? notes.length === 1 && what.test(notes[0].text) && notes[0].line === 3 : notes.length === 0, notes);
};
says("$2^(n/3)$", /only the “\(” is raised. for all of it: \^\{n\/3\}/);
says("$x^10$", /only the “1” is raised. for all of it: \^\{10\}/);
says("$a_12$", /only the “1” is lowered/);
says("$f^{(n)}(x) + x^{10} + x^2 + a_1$", null);
says("\\label{eq_10} \\ref{eq_10} \\cite{smith_2020} \\includegraphics{img_2024.png} \\url{a.b/c_100}", null);
says("text % x^10", null);
says("\\begin{tikzpicture}\n\\draw plot (\\x, {2^(\\x)});\n\\end{tikzpicture}", null);
says("50% of the time", /percent sign/);
says("- flour\n- water", /one paragraph/);
says("1. flour\n2. water", /one paragraph/);
says("- one dash alone, then prose.", null);
says("1999 was a year.\n2000 was another.", null);

check("dashes become a list, blank lines between them allowed", listAt(["- flour", "", "- water", "prose"], 0)?.latex === "\\begin{itemize}\n  \\item flour\n  \\item water\n\\end{itemize}" && listAt(["- flour", "", "- water", "prose"], 0)?.to === 2);
check("numbers become a numbered one", listAt(["1. flour", "2. water"], 0)?.latex.startsWith("\\begin{enumerate}") === true);
check("prose is no list", listAt(["prose"], 0) === null);
console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
