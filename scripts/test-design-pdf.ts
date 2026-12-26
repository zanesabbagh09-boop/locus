// npx -y tsx scripts/test-design-pdf.ts: every option in \design, compiled, and the PDF itself measured: the page, the
// letters, the gaps between lines, where they start and end, the colors, the page number. An option that did nothing
// would fail here. (scripts/test-papers.ts has the rest: what the source says wins, and every font with lists and code.)
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { buildCompileInput, type DesignSettings } from "../lib/design/buildCompileInput";
import { inSource } from "../lib/design/inSource";
import { ALIGNMENTS, FONTS, LINE_SPACINGS, MARGINS, NUMBER_POSITIONS, ORIENTATIONS, PAGE_SWATCHES, PAPERS, PARAGRAPH_SPACINGS, PRESETS, SIZES, TEXT_SWATCHES } from "../lib/design/options";
import { DEFAULT_DESIGN } from "../lib/documents/defaults";
import { openBrowser, serve, type Result } from "./engine";

let failed = 0;
const check = (name: string, ok: boolean, got: unknown = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: ${JSON.stringify(got)}`}`);
  if (!ok) failed++;
};
const long = "Seven brave foxes were running over many green hills when evening came, and none of them ever saw another one again. ".repeat(5);
const paper = (pre = "", body = "") => `\\documentclass{article}\n${pre}\n\\begin{document}\n${body}\n\\noindent ${long}\n\n\\noindent ${long}\n\\end{document}`;

type Line = { x: number; end: number; y: number };
type Seen = { w: number; h: number; lines: Line[]; type: number; fonts: string[]; number: { x: number; text: string } | null; fills: string[] };
async function look(pdf: number[], log: string): Promise<Seen> {
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  const doc = await task.promise;
  const page = await doc.getPage(1);
  const [, , w, h] = page.view;
  const ops = await page.getOperatorList();
  const fills = ops.fnArray.flatMap((fn, i) => (fn === OPS.setFillRGBColor ? [String(ops.argsArray[i][0] ?? "")] : []));
  const items = (await page.getTextContent()).items.flatMap((t) => ("str" in t && t.str.trim() ? [t] : []));
  const fonts = [...log.replace(/\n/g, "").matchAll(/([\w-]+)\.(?:pfb|pfa|otf|ttf)>/g)].map((m) => m[1]);
  const rows = new Map<number, Line>();
  for (const t of items) {
    const y = Math.round(t.transform[5] * 2) / 2;
    const r = rows.get(y) ?? { x: Infinity, end: 0, y };
    rows.set(y, { x: Math.min(r.x, t.transform[4]), end: Math.max(r.end, t.transform[4] + t.width), y });
  }
  const last = items.at(-1)!;
  const number = /^\d+$/.test(last.str) ? { x: last.transform[4] + last.width / 2, text: last.str } : null;
  const lines = [...rows.values()].sort((a, b) => b.y - a.y);
  if (number) lines.pop();
  await task.destroy();
  return { w, h, lines, type: items[0].transform[0], fonts, number, fills };
}

async function main() {
  const site = await serve();
  const browser = await openBrowser();
  try {
    const tabs = await Promise.all([0, 1].map(async () => {
      const page = await browser.context.newPage();
      await page.goto(site.origin);
      await page.waitForFunction("window.ready");
      return page;
    }));
    await tabs[0].evaluate("window.startEngine()");
    await tabs[1].evaluate("window.startEngine()");
    const jobs: { name: string; design: Partial<DesignSettings>; source: string; then: (s: Seen) => void }[] = [];
    const only = process.argv[2]; // (part of a name: just those)
    const job = (name: string, design: Partial<DesignSettings>, then: (s: Seen) => [boolean, unknown], source = paper()) => void ((!only || name.includes(only)) && jobs.push({ name, design, source, then: (s) => check(name, ...then(s)) }));
    const near = (a: number, b: number, by = 1.5) => Math.abs(a - b) < by;
    const rgb = (hex: string) => hex.toLowerCase();

    const faces: Record<string, RegExp> = { "Computer Modern": /^cmr/, "Latin Modern": /^lmr/, Times: /^(ntx|ztm|qtm|ptm|txr|zpl)/i, "Kp-Fonts": /^(jkp|kp)/i, Libertinus: /^(libertin|lin)/i, "EB Garamond": /garamond/i, Charter: /charter/i, Helvetica: /^qhv/, "Fira Sans": /^fira/i };
    for (const o of FONTS) job(`font: ${o.label}`, { fontFamily: o.value }, (s) => [s.fonts.some((f) => faces[o.value].test(f)), s.fonts]);
    for (const o of SIZES) job(`text size: ${o.label}`, { fontSize: o.value }, (s) => [near(s.type, parseFloat(o.value), 0.45), s.type]);
    for (const o of PAGE_SWATCHES) job(`page color: ${o.name}`, { backgroundColor: o.value }, (s) => [s.fills.includes(rgb(o.value)), s.fills]);
    for (const o of TEXT_SWATCHES) job(`text color: ${o.name}`, { textColor: o.value, backgroundColor: "#EDEDED" }, (s) => [s.fills.includes(rgb(o.value)), s.fills]);
    for (const o of MARGINS) job(`margins: ${o.label}`, { pageMargin: o.value }, (s) => [near(s.lines[0].x, parseFloat(o.value) * 72, 2), s.lines[0]]);
    for (const o of LINE_SPACINGS) job(`space between lines: ${o.label}`, { lineSpacing: o.value }, (s) => [near(s.lines[1].y - s.lines[2].y, 14.45 * parseFloat(o.value), 0.8), s.lines[1].y - s.lines[2].y]);
    for (const o of PARAGRAPH_SPACINGS)
      job(`space between paragraphs: ${o.label}`, { paragraphSpacing: o.value }, (s) => {
        const gaps = s.lines.slice(1).map((l, i) => s.lines[i].y - l.y);
        return [near(Math.max(...gaps) - Math.min(...gaps), parseFloat(o.value), 1), gaps];
      });
    for (const o of ALIGNMENTS)
      job(`text lines up: ${o.label}`, { textAlignment: o.value }, (s) => {
        const first = s.lines.slice(0, 4);
        const even = (v: number[]) => Math.max(...v) - Math.min(...v) < 1.5;
        const got = { left: even(first.map((l) => l.x)), right: even(first.map((l) => l.end)), middle: even(first.map((l) => l.x + l.end)) };
        const want = { left: got.left && !got.right, right: got.right && !got.left, center: got.middle && !got.left, justify: got.left && got.right }[o.value];
        return [!!want, { got, first }];
      });
    for (const o of PAPERS) job(`paper: ${o.label}`, { paperSize: o.value }, (s) => [near(s.w, o.value === "a4paper" ? 595 : 612) && near(s.h, o.value === "a4paper" ? 842 : 792), [s.w, s.h]]);
    for (const o of ORIENTATIONS) job(`orientation: ${o.label}`, { pageOrientation: o.value }, (s) => [s.w > s.h === (o.value === "landscape"), [s.w, s.h]]);
    for (const o of NUMBER_POSITIONS) job(`page numbers: ${o.label}`, { pageNumberPosition: o.value }, (s) => [!!s.number && near(s.number.x, { center: s.w / 2, left: 75, right: s.w - 75 }[o.value]!, 4), s.number]);
    job("page numbers: off", { showPageNumbers: false }, (s) => [s.number === null, s.number]);
    job("first page number: 7", { startingPageNumber: "7" }, (s) => [s.number?.text === "7", s.number]);
    for (const p of PRESETS) job(`look: ${p.name}`, p.design, (s) => [near(s.lines[0].x, parseFloat(p.design.pageMargin) * 72, 2) && near(s.type, parseFloat(p.design.fontSize), 0.45) && s.fonts.some((f) => faces[p.design.fontFamily].test(f)), [s.lines[0], s.type, s.fonts]]);

    // What the source says in its body wins, and \design says so.
    const said = (name: string, body: string, key: keyof ReturnType<typeof inSource>, value: string, then: (s: Seen) => boolean, pre = "") => {
      const source = paper(pre, body);
      check(`${name}: \\design knows`, inSource(source)[key] === value, inSource(source));
      job(`${name}: the source wins`, { backgroundColor: "#EDEDED", pageNumberPosition: "right" }, (s) => [then(s), s], source);
    };
    said("\\pagecolor", "\\pagecolor[HTML]{FFFF00}", "pageColor", "FFFF00", (s) => s.fills.includes("#ffff00"));
    said("\\linespread", "\\linespread{2}\\selectfont", "lines", "2", (s) => near(s.lines[1].y - s.lines[2].y, 28.9, 1));
    said("\\parskip", "\\setlength{\\parskip}{20pt}", "paragraphs", "20pt", (s) => { const g = s.lines.slice(1).map((l, i) => s.lines[i].y - l.y); return near(Math.max(...g) - Math.min(...g), 20, 1); });
    said("\\pagestyle{empty}", "\\pagestyle{empty}", "numbers", "off", (s) => s.number === null);
    said("\\setcounter{page}", "\\setcounter{page}{9}", "firstNumber", "9", (s) => s.number?.text === "9");
    said("\\usepackage{tgpagella}, with Computer Modern picked", "", "font", "tgpagella", (s) => s.fonts.some((f) => /^qpl/.test(f)), "\\usepackage{tgpagella}");
    // In the preamble \design comes after, so it wins, and offers itself.
    for (const [pre, design, ok] of [
      ["\\usepackage{xcolor}\\pagecolor{yellow}", { backgroundColor: "#E6EEFF" }, (s: Seen) => s.fills.includes("#e6eeff")],
      ["\\linespread{2}", { lineSpacing: "1.0" }, (s: Seen) => near(s.lines[1].y - s.lines[2].y, 14.45, 0.8)],
      ["\\pagestyle{empty}", { pageNumberPosition: "left" }, (s: Seen) => !!s.number],
      ["\\usepackage{tgpagella}", { fontFamily: "Charter" }, (s: Seen) => s.fonts.some((f) => /Charter/i.test(f))],
    ] as [string, Partial<DesignSettings>, (s: Seen) => boolean][]) {
      check(`${pre}: \\design still offers its own`, !inSource(paper(pre)).pageColor && !inSource(paper(pre)).lines && !inSource(paper(pre)).numbers);
      job(`${pre}: \\design wins`, design, (s) => [ok(s), s], paper(pre));
    }

    await Promise.all(tabs.map(async (page) => {
      for (let j = jobs.shift(); j; j = jobs.shift()) {
        const input = buildCompileInput(j.source, { ...DEFAULT_DESIGN, ...j.design }, { title: "", author: "", abstract: "" });
        const r = (await page.evaluate(`window.compile(${JSON.stringify(input)}, true)`)) as Result;
        if (!r.pdf) check(j.name, false, r.error);
        else j.then(await look(r.pdf, r.log));
      }
    }));
  } finally {
    await browser.close();
    site.close();
  }
}
main().then(() => { console.log(failed ? `\n${failed} failed` : "\nall ok"); process.exit(failed ? 1 : 0); }, (e) => { console.log("FAIL", e); process.exit(1); });
