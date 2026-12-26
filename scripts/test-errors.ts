// npx -y tsx scripts/test-errors.ts: papers with a mistake in them, through the real TeX engine (scripts/engine.ts), and
// what the editor says about each: the right culprit, in plain words, on the right line. Then titles that used to break.
// TEX_PROFILE=<folder> keeps the engine between runs (about 40 MB).
import { openBrowser, serve, type Result } from "./engine";
import { buildCompileInput } from "../lib/design/buildCompileInput";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "../lib/documents/defaults";
import { readTexLog } from "../lib/compiler/texErrors";

const doc = (preamble: string, body: string) => `\\documentclass{article}\n${preamble}\n\\begin{document}\n\\maketitle\n${body}\n\\end{document}`;
// name, source, typed boxes, what the message has to hold, the file, the line
const WRONG: [string, string, { title?: string; author?: string }, RegExp, string, number | null][] = [
  ["a typo inside a macro", doc("\\newcommand{\\foo}[1]{\\textbf{\\nosuch #1}}\n\\newcommand{\\tr}{tr}", "Text \\foo{\\today}."), {}, /^\\nosuch isn't a command/, "source.tex", 2],
  ["a typo in the text", doc("", "Text \\nosuch here."), {}, /^\\nosuch isn't a command/, "source.tex", 5],
  ["an environment never closed", doc("\\newtheorem{lemma}{Lemma}", "One.\n\\begin{lemma}\nTwo.\n\nThree."), {}, /\\begin\{lemma\} \(line 6\) is never closed/, "source.tex", 6],
  ["a package that isn't one", doc("\\usepackage{amsmath}\n\\usepackage{mircotype}\n\\usepackage{amssymb}", "Text."), {}, /no package called mircotype. Did you mean microtype/, "source.tex", 3],
  ["T1 with microtype", doc("\\usepackage[T1]{fontenc}\n\\usepackage{microtype}", "Text that goes on for a while, so that a line of it has to be broken somewhere and the letters in it want to stretch a little."), {}, /lmodern/, "", null],
  ["an empty paper", "", {}, /The paper is empty/, "source.tex", null],
  ["no \\begin{document}", "\\documentclass{article}\nText.", {}, /There's no \\begin\{document\}/, "source.tex", null],
  ["an invisible character", doc("", "zero\u200bwidth"), {}, /invisible character/, "source.tex", 5],
  ["Hebrew in the title", doc("", "Text."), { title: "On שלום" }, /The \\title has ש in it/, "title", null],
  ["a typo in the author", doc("", "Text."), { author: "\\nosuch{Ada}" }, /In the \\author: \\nosuch isn't/, "author", null],
];
const TITLES = ["Snake_case names", "2^n growth", "R&D at 50% #1", "$x_1^2 \\le 3$ & more", "α → β", "costs $5", "zero\u200bwidth", "a } b { c", "ends in \\", "Ça va, Gödel?"];

async function main() {
  const site = await serve();
  const browser = await openBrowser();
  let failed = 0;
  const check = (name: string, ok: boolean, detail = "") => {
    console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : `\n     ${detail}`}`);
    if (!ok) failed++;
  };
  try {
    const page = await browser.context.newPage();
    await page.goto(site.origin);
    await page.waitForFunction("window.ready");
    await page.evaluate("window.startEngine()");
    const compile = async (source: string, typed: { title?: string; author?: string; abstract?: string }) =>
      (await page.evaluate(`window.compile(${JSON.stringify(buildCompileInput(source, DEFAULT_DESIGN, { ...DEFAULT_METADATA, ...typed }))}, true)`)) as Result;
    for (const [name, source, typed, says, file, line] of WRONG) {
      const r = await compile(source, typed);
      const p = r.success ? null : readTexLog(r.error ?? "", `${r.error ?? ""}\n${r.log}`, source, { title: "", author: "", abstract: "", ...typed });
      check(name, !!p && says.test(p.friendly) && (!file || (p.file === file && p.line === line)), p ? `${p.friendly} [${p.file}:${p.line}] ${process.env.TEX_LOG ? r.log.slice(-900) : ""}` : "it compiled");
    }
    for (const title of TITLES) {
      const r = await compile(doc("", "Text."), { title, abstract: title });
      check(`title: ${JSON.stringify(title)}`, r.success, r.error ?? "");
    }
  } finally {
    await browser.close();
    site.close();
  }
  console.log(failed ? `\n${failed} FAILED` : "\nall ok");
  process.exit(failed ? 1 : 0);
}
main();
