// npx -y tsx scripts/test-papers.ts: the test papers in scripts/papers compile with the real TeX engine, the way
// the editor compiles them (the same wrapper around them, the same engine, in Chrome with no window):
//   - lists.tex, a plain \begin{itemize} and nested ones, in every \design font and size, and with fix-cm loaded;
//   - symbols.tex, every text symbol in every style and size of the default font, with no character lost;
//   - a circuit's preview with an ohm and a micro sign in its labels.
// First come the checks that need no engine: the wrapper carries the fonts the bullets come from, and a compile
// that stops for want of such a font says so, by name.
//
// The engine comes from its own server into a new browser profile on every run (about 40 MB), so this needs the
// network and takes a minute or two. TEX_PROFILE=<folder> keeps the profile between runs, TEX_OUT=<folder> keeps
// each PDF and log to look at, and --quick stops after the checks that need no engine.
import http from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext } from "playwright";
import { buildCompileInput } from "../lib/design/buildCompileInput";
import { FONTS, SIZES } from "../lib/design/options";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "../lib/documents/defaults";
import { readTexLog } from "../lib/compiler/texErrors";
import { circuitSource, structureSource } from "../lib/tex/preview";
import { TEXT_SYMBOLS_FILE, TEXT_SYMBOLS_PACKAGE, TEXT_SYMBOLS_PREAMBLE, TEXT_SYMBOLS_STY } from "../lib/tex/textSymbols";
import type { CompileInput } from "../lib/compiler";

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
const named = (sty: string) => sty.split("\n").filter((l) => l.startsWith("%") && l.includes("\\RequirePackage{tgtermes}"));
check("the Times design names Termes for the compiler to fetch, in a comment that loads nothing", named(designIn("Times")).length === 1, designIn("Times"));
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

type Result = { success: boolean; error: string | null; log: string; pdf: number[] | null; engineLog: string[] };

// The page: the engine as the app loads it (lib/compiler/siglum.ts), and the same compile call.
const PAGE = `<!doctype html><meta charset="utf-8"><title>tex</title>
<script type="importmap">{"imports":{"@siglum/engine":"/nm/@siglum/engine/src/index.js","@siglum/filesystem":"/nm/@siglum/filesystem/dist/index.js","blake3-wasm/browser.js":"/blake3.js"}}</script>
<script src="/nm/xzwasm/dist/package/xzwasm.js"></script>
<script type="module">
import { SiglumCompiler, resolveRuntime } from "@siglum/engine";
const log = [];
let engine;
window.startEngine = async () => {
  const runtime = await resolveRuntime();
  engine = new SiglumCompiler({ ...runtime, workerUrl: "/siglum/worker.js", onLog: (m) => log.push(m) });
  await engine.init();
  return runtime.releaseId;
};
window.compile = async (input, again) => {
  if (!again) await engine.clearCache(); // forget the packages earlier compiles fetched: each paper as on a device that has compiled nothing else
  log.length = 0;
  const { [input.mainFile]: main, ...others } = input.files;
  const r = await engine.compile(main, { engine: "pdflatex", mainFile: input.mainFile, additionalFiles: others });
  return { success: r.success, error: r.error ?? null, log: r.log ?? "", pdf: r.pdf ? Array.from(r.pdf) : null, engineLog: [...log] };
};
window.ready = true;
</script>`;

// The engine's own files, from node_modules (the worker is what scripts/copy-workers.mjs copies into public/).
function serve(): Promise<{ origin: string; close: () => void }> {
  const modules = path.join(root, "node_modules");
  const types: Record<string, string> = { ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost").pathname;
    if (url === "/") return void res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
    if (url === "/blake3.js") return void res.writeHead(200, { "content-type": "text/javascript" }).end('throw new Error("off, as in the app (stubs/blake3-browser.js)");');
    const file = url === "/siglum/worker.js" ? path.join(modules, "@siglum/engine/src/worker.js") : url.startsWith("/nm/") ? path.normalize(path.join(modules, url.slice(4))) : "";
    try {
      if (!file.startsWith(modules + path.sep)) throw new Error("not served");
      res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ origin: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => server.close() })));
}

// Chrome if it's installed, else the Chromium that `npx playwright install chromium` fetches.
async function openBrowser(): Promise<{ context: BrowserContext; close: () => Promise<void> }> {
  const profile = process.env.TEX_PROFILE;
  let last: unknown;
  for (const channel of ["chrome", undefined]) {
    try {
      if (profile) {
        const context = await chromium.launchPersistentContext(path.resolve(profile), { channel, headless: true });
        return { context, close: () => context.close() };
      }
      const browser: Browser = await chromium.launch({ channel, headless: true });
      return { context: await browser.newContext(), close: () => browser.close() };
    } catch (err) {
      last = err;
    }
  }
  throw new Error(`no browser to run the engine in (install Chrome, or run: npx playwright install chromium)\n${String(last).split("\n")[0]}`);
}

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
