// npx -y tsx scripts/test-papers.ts: the test papers in scripts/papers compile with the real TeX engine, the way
// the editor compiles them (the same wrapper around them, the same engine, in Chrome with no window):
//   - lists.tex, a plain \begin{itemize} and nested ones, in every \design font and size, and with fix-cm loaded;
//   - \url, \texttt and verbatim, in every \design font;
//   - the page as the source says it (geometry, class options, lengths set by hand), and as \design does otherwise;
//   - script letters in every font, and a \cite nothing answers to;
//   - symbols.tex, every text symbol in every style and size of the default font, with no character lost;
//   - a circuit's preview with an ohm and a micro sign in its labels.
// First come the checks that need no engine: the wrapper carries the fonts the bullets come from, and a compile
// that stops for want of such a font says so, by name.
//
// The engine comes from its own server into a new browser profile on every run (about 40 MB), so this needs the
// network and takes a minute or two. TEX_PROFILE=<folder> keeps the profile between runs, TEX_OUT=<folder> keeps
// each PDF and log to look at, and --quick stops after the checks that need no engine.
import { quotedTex } from "../lib/tex/quoted";
import { withBibliography } from "../lib/references/bibtex";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openBrowser, serve, type Result } from "./engine";
import { buildCompileInput } from "../lib/design/buildCompileInput";
import { FONTS, SIZES } from "../lib/design/options";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "../lib/documents/defaults";
import { readTexLog } from "../lib/compiler/texErrors";
import { TEMPLATES } from "../lib/templates";
import { graphToLatex, PGFPLOTS_PREAMBLE } from "../lib/graphs/pgf";
import type { GraphSpec } from "../lib/graphs/types";
import { circuitSource, structureSource } from "../lib/tex/preview";
import { TEXT_SYMBOLS_FILE, TEXT_SYMBOLS_PACKAGE, TEXT_SYMBOLS_PREAMBLE, TEXT_SYMBOLS_STY } from "../lib/tex/textSymbols";
import type { CompileInput } from "../lib/compiler";
import { EXAMPLE_LINE, lineToLatex, MHCHEM_PREAMBLE, type ReactionLayout } from "../lib/chem/reaction";
import { CHEMFIG_PREAMBLE, GALLERY, structureToLatex } from "../lib/chem/structure";
import { CIRCUIT_GALLERY, CIRCUITIKZ_PREAMBLE, circuitToLatex } from "../lib/physics/circuit";
import { fbdToLatex, PRESETS as DIAGRAMS } from "../lib/physics/fbd";
import { changePart, findParts, PARTS, writeLoop, writeValue } from "../lib/physics/parts";
import { GRAPHICX_PREAMBLE, imageToLatex } from "../lib/images/figure";
import { tidyEntry } from "../lib/references/lookup";
import { PRESETS } from "../lib/design/options";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : `\n     ${detail}`}`);
  if (!ok) failed++;
};
const root = path.resolve(__dirname, "..");
const paper = (name: string) => readFileSync(path.join(root, "scripts/papers", name), "utf8");
const lists = paper("lists.tex");
const symbols = paper("symbols.tex");

// ---------- without the engine ----------

const input = buildCompileInput(lists, DEFAULT_DESIGN, DEFAULT_METADATA);
const main = input.files["main.tex"] as string;
check("the wrapper loads the symbols' fonts right after the class, before the design", main.includes(`\\AddToHook{class/after}{\\RequirePackage{${TEXT_SYMBOLS_PACKAGE}}\\RequirePackage{theorem-design}}`), main);
check("…and the file is in the project", input.files[TEXT_SYMBOLS_FILE] === TEXT_SYMBOLS_STY);
check("the paper's own text is untouched", input.files["source.tex"] === lists);

// Every shape LaTeX's own definitions give the text symbols of the Computer Modern families.
const SHAPES: Record<string, string[]> = {
  cmr: ["m/n", "m/sl", "m/it", "m/ui", "b/n", "bx/n", "bx/it", "bx/sl"],
  cmss: ["m/n", "m/sl", "m/it", "bx/n", "bx/sl", "bx/it"],
  cmtt: ["m/n", "m/sl", "m/it"],
  cmvtt: ["m/n", "m/it"],
};
const declared = [...TEXT_SYMBOLS_STY.matchAll(/\\DeclareFontShape\{TS1\}\{(\w+)\}\{(\w+)\}\{(\w+)\}\{([^}]*)\}/g)];
const wanted = Object.entries(SHAPES).flatMap(([family, shapes]) => shapes.map((s) => `${family}/${s}`));
check("each of those shapes is declared, and nothing else", declared.map((m) => `${m[1]}/${m[2]}/${m[3]}`).sort().join() === [...wanted].sort().join());
check("each family is told how much of the encoding it has", Object.keys(SHAPES).every((f) => TEXT_SYMBOLS_STY.includes(`\\DeclareFontFamily{TS1}{${f}}`) && TEXT_SYMBOLS_STY.includes(`\\DeclareEncodingSubset{TS1}{${f}}{1}`)));
const code = TEXT_SYMBOLS_STY.split("\n").filter((l) => !l.startsWith("%")).join("\n"); // (its comments name the fonts it avoids)
check("only Latin Modern's fonts are named, never a tc… one", declared.every((m) => /^(<[\d.]*-[\d.]*>ts1-lm[a-z]+\d+)+$/.test(m[4])) && !/\btc[a-z]{2}\d/.test(code));
check("the sizes of a shape run from the smallest to the largest with no gap", declared.every((m) => {
  const ranges = [...m[4].matchAll(/<([\d.]*)-([\d.]*)>/g)].map((r) => [r[1], r[2]]);
  return ranges[0][0] === "" && ranges[ranges.length - 1][1] === "" && ranges.every((r, i) => i === 0 || r[0] === ranges[i - 1][1]);
}));
check("it's said again at \\begin{document} (fix-cm and type1ec undo it in the preamble)", TEXT_SYMBOLS_STY.includes("\\AddToHook{begindocument}{\\locus@symbols}"));
const fontFiles = [...new Set([...TEXT_SYMBOLS_STY.matchAll(/ts1-(lm[a-z]+\d+)/g)].map((m) => m[1]))];

// Times takes its bullet from TeX Gyre Termes, which the compiler fetches only if a file it's given names it.
const designIn = (fontFamily: string) => buildCompileInput(lists, { ...DEFAULT_DESIGN, fontFamily }, DEFAULT_METADATA).files["theorem-design.sty"] as string;
const named = (sty: string) => sty.split("\n").filter((l) => l.startsWith("%") && l.includes("\\RequirePackage{tgtermes,txfonts}"));
check("the Times design names Termes and txfonts for the compiler to fetch, in a comment that loads nothing", named(designIn("Times")).length === 1, designIn("Times"));
check("…and no other design does", FONTS.filter((f) => f.value !== "Times").every((f) => named(designIn(f.value)).length === 0));

const circuit = circuitSource("\\draw (0,0) to[R] (2,0);");
check("a drawing's preview has the same lines in its preamble, and no file beside it", [circuit, structureSource("H-O-H")].every((s) => s.indexOf(TEXT_SYMBOLS_PREAMBLE) > 0 && s.indexOf(TEXT_SYMBOLS_PREAMBLE) < s.indexOf("\\begin{document}") && !s.includes(TEXT_SYMBOLS_PACKAGE)));

// What the engine says when the font isn't there (its words, from a compile before the wrapper had the fonts).
const NO_SHAPES = "/main.tex: pdfTeX error: /bin/busytex (file tcrm1200): Font tcrm1200 at 600 not found";
const noShapesLog = `(./main.aux) )\n\n!pdfTeX error: /bin/busytex (file tcrm1200): Font tcrm1200 at 600 not found\n ==> Fatal error occurred, no output PDF file produced!\n`;
const said = (error: string, log: string, source?: string) => readTexLog(error, `${error}\n${log}`, source);
let p = said(NO_SHAPES, noShapesLog, lists);
check("a missing symbol font is named", !!p && p.friendly.includes("missing the font tcrm1200"), p?.friendly);
check("…with what it's for, and that the text isn't at fault", !!p && /list bullets and text symbols/.test(p.friendly) && /Nothing in your text is wrong/.test(p.friendly), p?.friendly);
check("…and the way around it", !!p && p.friendly.includes("\\usepackage{lmodern}"), p?.friendly);
check("…on no line of the paper", !!p && p.line === null, JSON.stringify(p));
p = said(NO_SHAPES, noShapesLog, lists.replace("one", "at 90° to it"));
check("a pasted symbol in the paper isn't blamed for it", !!p && p.line === null && p.friendly.includes("missing the font tcrm1200") && !/can't be printed/.test(p.friendly), p?.friendly);
const NO_METRICS = "./source.tex:21: Font TS1/cmr/m/n/12=ts1-lmr12 at 12.0pt not loadable: Metric (TFM";
p = said(NO_METRICS, `${NO_METRICS}\n) file not found.\n`, lists);
check("a font with no measurements either: named, on the line that needs it", !!p && p.friendly.includes("missing the font ts1-lmr12") && p.file === "source.tex" && p.line === 21, JSON.stringify(p));
check("…with no advice that wouldn't help", !!p && !p.friendly.includes("lmodern"));
const OTHER = "./source.tex:46: Font OT1/ntxtt/m/n/12=txtt at 12.0pt not loadable: Metric (TFM";
p = said(OTHER, `${OTHER}\n) file not found.\n`);
check("a font that isn't a symbol font isn't called one", !!p && !/list bullets/.test(p.friendly), p?.friendly);
p = said("/main.tex: pdfTeX error: /bin/busytex (file ecrm1200): Font ecrm1200 at 600 not found", "");
check("the T1 fonts keep their own message", !!p && p.friendly.startsWith("\\usepackage[T1]{fontenc} needs fonts"), p?.friendly);

if (process.argv.includes("--quick")) finish();

// ---------- with the engine ----------

const lostCharacters = (log: string) => (log.match(/Missing character/g) ?? []).length;
// pdfTeX ends its log with the font files it put in the PDF: <…/lmr12.pfb> (TeX wraps its log, even mid-name).
const embedded = (log: string) => new Set([...log.replace(/\n/g, "").matchAll(/<[^<>]*?([\w-]+)\.pfb>/g)].map((m) => m[1]));
const usesMissingFont = (log: string) => /\btc[a-z]{2}\d{4}\b/.test(log.replace(/\n/g, ""));

async function withEngine() {
  const site = await serve();
  const browser = await openBrowser();
  const out = process.env.TEX_OUT ? path.resolve(process.env.TEX_OUT) : null;
  if (out) mkdirSync(out, { recursive: true });
  try {
    const page = await browser.context.newPage();
    await page.goto(site.origin);
    await page.waitForFunction("window.ready === true");
    const started = Date.now();
    const release = await page.evaluate("window.startEngine()");
    console.log(`\nengine ${release}, ready in ${((Date.now() - started) / 1000).toFixed(1)}s`);

    // again: keep what the compile before it left on the device (its packages, its precompiled preamble).
    const compile = async (name: string, project: CompileInput, again = false): Promise<Result> => {
      const r = (await page.evaluate(`window.compile(${JSON.stringify(project)}, ${again})`)) as Result;
      if (out) {
        const file = path.join(out, name.replace(/[^a-z0-9]+/gi, "-").toLowerCase());
        writeFileSync(`${file}.log`, r.log);
        if (r.pdf) writeFileSync(`${file}.pdf`, Buffer.from(r.pdf));
      }
      return r;
    };
    // Why it failed, in the editor's own words (so a failure here reads as it would there).
    const why = (r: Result) => (r.success ? "" : (readTexLog(r.error ?? "", `${r.error ?? ""}\n${r.log}`)?.friendly ?? r.error ?? "no PDF"));
    const wrapped = (source: string, design = DEFAULT_DESIGN) => buildCompileInput(source, design, DEFAULT_METADATA);

    // Every \\design font, the default (Computer Modern, where a plain list used to stop the compile) first.
    for (const font of FONTS) {
      const r = await compile(`lists ${font.value}`, wrapped(lists, { ...DEFAULT_DESIGN, fontFamily: font.value }));
      check(`lists.tex compiles in ${font.label}`, r.success, why(r));
      if (!r.success) continue;
      check(`…every label printed, from a font the compiler has`, lostCharacters(r.log) === 0 && !usesMissingFont(r.log), `${lostCharacters(r.log)} characters lost${usesMissingFont(r.log) ? ", a tc… font asked for" : ""}`);
      if (font.value === "Computer Modern") check("…the bullets from Latin Modern, beside Computer Modern's letters", embedded(r.log).has("lmr12") && embedded(r.log).has("cmr12"), [...embedded(r.log)].join(" "));
    }
    // Typewriter text in every font: \url, \texttt and verbatim are in most papers with a link or some code in them.
    const code = "\\documentclass{article}\n\\usepackage{url}\n\\begin{document}\nSome \\texttt{code}, \\textbf{\\texttt{bold}}, \\url{https://locus.pub/a_b}.\n\\begin{verbatim}\nx := 1\n\\end{verbatim}\n\\end{document}";
    for (const font of FONTS) {
      const r = await compile(`code ${font.value}`, wrapped(code, { ...DEFAULT_DESIGN, fontFamily: font.value }));
      check(`typewriter text compiles in ${font.label}`, r.success && lostCharacters(r.log) === 0, why(r));
    }
    for (const size of SIZES.filter((s) => s.value !== DEFAULT_DESIGN.fontSize)) {
      const r = await compile(`lists ${size.value}`, wrapped(lists, { ...DEFAULT_DESIGN, fontSize: size.value }));
      check(`lists.tex compiles at ${size.label}`, r.success && lostCharacters(r.log) === 0 && !usesMissingFont(r.log), why(r));
    }
    {
      const r = await compile("lists fix-cm", wrapped(lists.replace("\\usepackage{amsmath", "\\usepackage{fix-cm}\n\\usepackage{amsmath")));
      check("lists.tex compiles with fix-cm loaded (it points the symbols back at the tc… fonts)", r.success && lostCharacters(r.log) === 0 && !usesMissingFont(r.log), why(r));
    }

    for (const font of ["Computer Modern", "Latin Modern"]) {
      const r = await compile(`symbols ${font}`, wrapped(symbols, { ...DEFAULT_DESIGN, fontFamily: font }));
      check(`symbols.tex compiles in ${font}`, r.success, why(r));
      if (!r.success) continue;
      check("…no character lost", lostCharacters(r.log) === 0, r.log.split("\n").filter((l) => l.includes("Missing character")).slice(0, 5).join(" | "));
      const stoodIn = r.log.split("\n").filter((l) => /Font Warning: Font shape `TS1\//.test(l)); // (a warning: LaTeX had to pick another font. Latin Modern's own planned stand-ins are only notes.)
      check("…no symbol font or shape stood in for", stoodIn.length === 0 && !usesMissingFont(r.log), stoodIn.slice(0, 5).join(" | "));
      if (font !== "Computer Modern") continue;
      // (All but the slanted variable-width typewriter: the engine has no letters to set beside it, so no paper reaches it.)
      const unused = fontFiles.filter((f) => f !== "lmvtto10" && !embedded(r.log).has(f));
      check(`…and all ${fontFiles.length - 1} font files the wrapper names are found and used`, unused.length === 0, `not used: ${unused.join(" ")}`);
    }

    // The page: what the source says wins, what it doesn't say is \design's, and nothing clashes. (\typeout tells.)
    const measured = (r: Result) => /LOCUS ([\d.]+)pt ([\d.]+)pt ([\d.]+)pt ([\d.]+) ([\d.]+)pt/.exec(r.log.replace(/\n/g, ""))?.slice(1).map(Number) ?? [];
    const sheet = (cls: string, pre: string) => `\\documentclass${cls}{article}\n${pre}\n\\begin{document}\n\\makeatletter\\typeout{LOCUS \\the\\paperwidth\\space\\the\\paperheight\\space\\the\\textwidth\\space\\f@size\\space\\the\\headwidth}\\makeatother\nWords.\n\\end{document}`;
    const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
    const IN = 72.27;
    const pages: [string, string, string, Partial<typeof DEFAULT_DESIGN>, number, number, number, number][] = [
      // name, class options, preamble, design, then: paper width, paper height, text width, type size
      ["nothing said: \\design's page", "", "", { pageMargin: "1.5in", paperSize: "a4paper", fontSize: "11pt" }, 597.5, 845, 597.5 - 3 * IN, 10.95],
      ["…on its side", "", "", { pageOrientation: "landscape" }, 11 * IN, 8.5 * IN, 9 * IN, 12],
      ["\\usepackage[margin=2in]{geometry}", "", "\\usepackage[margin=2in]{geometry}", {}, 8.5 * IN, 11 * IN, 4.5 * IN, 12],
      ["\\usepackage{geometry} and \\geometry{margin=2in}", "", "\\usepackage{geometry}\n\\geometry{margin=2in}", {}, 8.5 * IN, 11 * IN, 4.5 * IN, 12],
      ["\\usepackage{geometry} alone keeps \\design's margins", "", "\\usepackage{geometry}", { pageMargin: "2in" }, 8.5 * IN, 11 * IN, 4.5 * IN, 12],
      ["[textwidth=5in]{geometry}", "", "\\usepackage[textwidth=5in]{geometry}", {}, 8.5 * IN, 11 * IN, 5 * IN, 12],
      ["[a4paper,landscape]{geometry} keeps the margins", "", "\\usepackage[a4paper,landscape]{geometry}", {}, 845, 597.5, 845 - 2 * IN, 12],
      ["\\documentclass[11pt,a4paper]", "[11pt,a4paper]", "", {}, 597.5, 845, 597.5 - 2 * IN, 10.95],
      ["\\setlength{\\textwidth}{5in}", "", "\\setlength{\\textwidth}{5in}", {}, 8.5 * IN, 11 * IN, 5 * IN, 12],
    ];
    for (const [name, cls, pre, design, ...want] of pages) {
      const r = await compile(`page ${name}`, wrapped(sheet(cls, pre), { ...DEFAULT_DESIGN, ...design }));
      const got = measured(r);
      check(`page: ${name}`, r.success && want.every((x, i) => (i === 3 ? Math.abs(got[3] - x) < 0.06 : near(got[i], x))) && near(got[4], got[2]), why(r) || `wanted ${want.map((x) => x.toFixed(1))}, got ${got}`);
    }
    for (const font of FONTS) {
      const r = await compile(`script ${font.value}`, wrapped("\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n\\begin{document}\n$\\mathcal{A}\\subset\\mathcal{F}$, $\\mathbb{R}$, $\\mathfrak{g}$.\n\\end{document}", { ...DEFAULT_DESIGN, fontFamily: font.value }));
      check(`script and blackboard letters print in ${font.label}`, r.success && lostCharacters(r.log) === 0, why(r));
    }
    // The one style graphs have: a log axis of percents, a curve in pieces, big numbers, and words with math and % in
    // them, on a dark page, in a serif and a sans.
    {
      const graph = (id: string, exprs: [string, string][], p: Partial<GraphSpec>) => graphToLatex({ id, style: "clean", title: "Half of $x_1$, 50% & more", xLabel: "day", yLabel: "% a day", xMin: 0, xMax: 365, series: exprs.map(([expr, label]) => ({ kind: "function", expr, label })), ...p });
      const figures = [
        graph("a", [["100ln(1.01)", "one"], ["exp(-x/90)", "$e^{-x}$"], ["1/(1+x)", "power law"], ["0.02", "flat"]], { yLog: true }),
        graph("b", [["tan(x)", "in pieces"], ["x", ""]], { xMin: -5, xMax: 5 }),
        graph("c", [["3x^2", "millions"]], { xMin: 1, xMax: 1e7, xLog: true, legend: "none" }),
      ];
      for (const font of ["Computer Modern", "Fira Sans"]) {
        const r = await compile(`graphs ${font}`, wrapped(`\\documentclass{article}\n${PGFPLOTS_PREAMBLE}\n\\begin{document}\n${figures.join("\n")}\n\\end{document}`, { ...DEFAULT_DESIGN, fontFamily: font, backgroundColor: "#03061C", textColor: "#FFFFFF" }));
        check(`graphs in the one style compile in ${font}, nothing wider than the line`, r.success && lostCharacters(r.log) === 0 && !/Overfull \\hbox/.test(r.log), why(r) || (r.log.match(/Overfull.*/g) ?? []).join(" | "));
      }
    }
    // Every template compiles as it stands, on its own design, with nothing lost.
    for (const t of TEMPLATES) {
      const r = await compile(`template ${t.id}`, buildCompileInput(t.source, { ...DEFAULT_DESIGN, ...t.design }, { ...DEFAULT_METADATA, title: t.title, abstract: t.abstract, author: "A. Writer" }));
      check(`the ${t.name} template compiles`, r.success && lostCharacters(r.log) === 0, why(r));
    }
    // A \cite the bibliography doesn't have prints as [?], and the paper is still set, the one it has included.
    {
      const project = wrapped("\\documentclass{article}\n\\begin{document}\nSee \\cite{knuth} and \\cite{nobody}.\n\\bibliographystyle{plain}\n\\bibliography{references}\n\\end{document}");
      const bib = "@book{knuth, author={Donald E. Knuth}, title={The {\\TeX}book}, publisher={Addison-Wesley}, year={1984}}\n@misc{bare, title={No year}}";
      const r = await compile("cite unknown", { ...project, files: { ...project.files, "references.bib": bib } });
      check("a \\cite nothing answers to doesn't stop the paper", r.success, why(r));
      check("…and the log says which", /Citation `nobody'/.test(r.log.replace(/\n/g, "")) && !/Citation `knuth'/.test(r.log.replace(/\n/g, "")), r.log.slice(-600));
      // a citation copied from locus, in a paper that loads no packages: \url comes with it
      const source = "\\documentclass{article}\n\\begin{document}\nThis builds on \\cite{lin2026loops}.\n\\end{document}";
      const copied = "@misc{lin2026loops, author={Ada Lin}, title={{Loops \\& $x^2$}}, year={2026}, howpublished={\\url{https://locus.pub/#post-8a8133a3-4a9d-4776-8a43-fc89b3f5f0dd}}, url={https://locus.pub/p/loops_1}}";
      const plain = wrapped(source);
      const linked = await compile("cite with a url", { ...plain, files: { ...plain.files, "main.tex": withBibliography(plain.files["main.tex"] as string, source, copied), "refs.bib": copied } });
      check("a citation with an address in it compiles in a paper that loads no packages", linked.success, why(linked));
      // …and whatever somebody typed as their question
      const typed = JSON.parse(readFileSync(path.join(root, "scripts/papers", "questions.json"), "utf8")) as string[];
      const odd = typed.map((t, i) => `@misc{q${i}, author={${quotedTex("A 🎉 {Lin")}}, title={{${quotedTex(t)}}}, year={2026}, howpublished={\\url{https://locus.pub/}}}`).join("\n");
      const oddSource = source.replace("lin2026loops", typed.map((_, i) => `q${i}`).join(","));
      const oddInput = wrapped(oddSource);
      const asked = await compile("cite odd questions", { ...oddInput, files: { ...oddInput.files, "main.tex": withBibliography(oddInput.files["main.tex"] as string, oddSource, odd), "refs.bib": odd } });
      check("a question typed any old way can be cited", asked.success && lostCharacters(asked.log) === 0 && !/Citation `q\d'/.test(asked.log.replace(/\n/g, "")), `${why(asked)}\n${odd}`);
      const none = await compile("cite none known", { ...project, files: { ...project.files, "references.bib": "@misc{other, title={Else}}" } });
      check("…even when it knows none of them", none.success, why(none));
    }

    // What each of the editor's tabs puts in a paper, all of it in one, in each of \\design's looks.
    {
      const line = (text: string, layout: ReactionLayout, above = "", below = "") => lineToLatex({ text, above, below, layout });
      const rc = CIRCUIT_GALLERY[0].code;
      const loop = writeLoop(PARTS.slice(0, 6).map((p) => `${p.kind}${p.value ? `, l=${p.value}` : ""}`));
      const entry = tidyEntry("@article{X_1, title={Heat & <i>light</i> at 50%_now}, author={Müller, P. and Ng, A.}, journal={Phys. & Chem.}, pages={1–9}, year={2013}, DOI={10.1/a_b}}")!;
      const source = [
        "\\documentclass{article}", GRAPHICX_PREAMBLE, MHCHEM_PREAMBLE, CHEMFIG_PREAMBLE, CIRCUITIKZ_PREAMBLE, "\\begin{document}",
        `Water, ${line("H2O", "inline")}, and ${line("SO4^2-", "inline")}, cited \\cite{${/\{([^,]+),/.exec(entry)![1]}}.`,
        lineToLatex(EXAMPLE_LINE), line("N2+3H2=2NH3", "unnumbered"), line("CaCO3 <=> CaO + CO2 ^", "numbered", "\\Delta", "Pt"),
        ...GALLERY.map((g) => structureToLatex({ code: g.code, caption: g.name, layout: "figure" })), `Benzene, ${structureToLatex({ code: GALLERY[0].code, caption: "", layout: "inline" })}.`, "\\clearpage",
        ...DIAGRAMS.map((d) => fbdToLatex({ ...d.body, caption: d.name })), "\\clearpage",
        ...CIRCUIT_GALLERY.map((g) => circuitToLatex({ code: g.code, caption: g.name })), "\\clearpage",
        ...["10 kΩ", "4.7 µF", "5 V", "R_1", "", "load"].map((v) => circuitToLatex({ code: changePart(rc, findParts(rc)[1], { value: writeValue(v) }), caption: "" })),
        ...[loop, writeLoop(PARTS.slice(6).map((p) => `${p.kind}${p.value ? `, l=${p.value}` : ""}`))].map((code) => circuitToLatex({ code, caption: "every part" })), "\\clearpage",
        imageToLatex("iabcdef.png", { caption: "Half of it & 50%", width: 0.5 }), "\\end{document}",
      ].join("\n");
      const kv = readFileSync(path.join(root, "public/tex/simplekv.tex"), "utf8");
      const picture = [...readFileSync(path.join(root, "public/drawings/benzene.png"))] as unknown as string; // (engine.ts makes it a file again)
      for (const look of PRESETS) {
        const input = buildCompileInput(source, { ...DEFAULT_DESIGN, ...look.design }, DEFAULT_METADATA);
        const r = await compile(`tabs ${look.name}`, { ...input, files: { ...input.files, "main.tex": withBibliography(input.files["main.tex"] as string, source, entry), "refs.bib": entry, "simplekv.tex": kv, "iabcdef.png": picture } });
        check(`everything the tabs insert compiles, in the look ${look.name}`, r.success && lostCharacters(r.log) === 0 && !/Citation `/.test(r.log.replace(/\n/g, "")), why(r));
      }
    }

    // A drawing's preview, twice: the second is set from the precompiled preamble the engine keeps after the first.
    const label = (ohms: string) => ({ mainFile: "main.tex", files: { "main.tex": circuitSource(`\\draw (0,0) to[R, l=${ohms}\\,k\\textohm] (2,0) to[C, l=4.7\\,\\textmu F] (4,0);`) } });
    const first = await compile("circuit 1", label("10"));
    check("a circuit's preview compiles with an ohm and a micro sign in its labels", first.success && lostCharacters(first.log) === 0 && !usesMissingFont(first.log), why(first));
    const second = await compile("circuit 2", label("22"), true);
    check("…and again from its precompiled preamble", second.success && lostCharacters(second.log) === 0 && second.engineLog.some((l) => /Using cached format/.test(l)), why(second) || second.engineLog.filter((l) => /format/i.test(l)).join(" | "));
    const molecule = await compile("molecule", { mainFile: "main.tex", files: { "main.tex": structureSource("H-[:30]O-[:-30]H"), "simplekv.tex": readFileSync(path.join(root, "public/tex/simplekv.tex"), "utf8") } });
    check("a molecule's preview still compiles", molecule.success, why(molecule));
    if (out) console.log(`\nPDFs and logs: ${out}`);
  } finally {
    await browser.close();
    site.close();
  }
}

function finish(): never {
  console.log(failed ? `\n${failed} failed` : "\nall ok");
  process.exit(failed ? 1 : 0);
}

withEngine().then(finish, (err) => {
  console.log(`FAIL the engine didn't run: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
