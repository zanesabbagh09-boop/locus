// What a paper's own LaTeX says about its page: \documentclass[11pt,a4paper], \usepackage[margin=2cm]{geometry},
// \geometry{…}, or lengths set by hand. What's written in the source wins over \design (as \title does), and \design
// and the toolbar say so instead of offering a choice that would do nothing.
export type InSource = {
  size?: string; // "11pt"
  paper?: string; // "a4paper"
  landscape?: true;
  margins?: string; // "2cm", or "by hand" when it isn't one number
  font?: string; // "helvet": a font package it loads (\design's own, loaded after it, replaces it; Computer Modern loads none)
  // In the body, where they come after \design's:
  pageColor?: string;
  lines?: string;
  paragraphs?: string;
  numbers?: string;
  firstNumber?: string;
  byHand?: true; // \textwidth and friends set directly: geometry must stay out of it
};

const FONT_PACKAGE = /^(?:lmodern|times|mathptmx|mathpazo|palatino|newtxtext|newpxtext|helvet|tgheros|tgtermes|tgpagella|charter|XCharter|kpfonts|libertinus|libertine|ebgaramond|garamondx|FiraSans|bookman|utopia|fourier|sourcesanspro|sourceserifpro|roboto|lato|opensans|stix2?|cmbright|concmath|eulervm|merriweather|crimson|baskervaldx|gentium)$/;
const PAPER = /^(?:paper\s*=\s*|papername\s*=\s*)?((?:a[0-6]|b[0-6]|c[0-6]|ansi[a-e]|letter|legal|executive)(?:paper)?)$/;
const NOT_MARGINS = /^(?:paper|papername|landscape|portrait|twoside|asymmetric|showframe|showcrop|verbose|driver|dvips|dvipdfm|pdftex|xetex|headheight|headsep|footskip|marginparwidth|marginparsep|marginpar|heightrounded|onecolumn|twocolumn|columnsep|reversemp|reversemarginpar|includehead|includefoot|includeheadfoot|includemp|includeall|nohead|nofoot|noheadfoot|nomarginpar|bindingoffset|footnotesep|mag|truedimen|pass)\b/;

export function inSource(source: string): InSource {
  const preamble = source.split("\\begin{document}")[0].replace(/(^|[^\\])%.*$/gm, "$1");
  const found: InSource = {};
  const parts = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
  const page = (option: string) => {
    const paper = PAPER.exec(option)?.[1];
    if (paper) found.paper = paper.endsWith("paper") ? paper : `${paper}paper`;
    if (/^landscape(\s*=\s*true)?$/.test(option)) found.landscape = true;
  };
  for (const option of parts(/\\documentclass\s*\[([^\]]*)\]/.exec(preamble)?.[1] ?? "")) {
    if (/^\d+(\.\d+)?pt$/.test(option)) found.size = option;
    page(option);
  }
  const geometry = [
    ...[...preamble.matchAll(/\\(?:usepackage|RequirePackage)\s*\[([^\]]*)\]\s*\{\s*geometry\s*\}/g)].map((m) => m[1]),
    ...[...preamble.matchAll(/\\(?:geometry|newgeometry)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((m) => m[1]),
  ];
  for (const text of geometry)
    for (const option of parts(text)) {
      page(option);
      if (PAPER.test(option) || NOT_MARGINS.test(option)) continue;
      const all = /^margin\s*=\s*([\d.]+\s*[a-z]+)$/.exec(option)?.[1];
      found.margins = all && (!found.margins || /^[\d.]/.test(found.margins)) ? all.replace(/\s/g, "") : "by hand";
    }
  if (/\\(?:setlength|addtolength)\s*\{?\s*\\(?:textwidth|textheight|oddsidemargin|evensidemargin|topmargin)\b|\\(?:textwidth|textheight|oddsidemargin|topmargin)\s*=?\s*-?[\d.]+\s*(?:in|cm|mm|pt|true)/.test(preamble)) {
    found.margins = "by hand";
    if (geometry.length === 0) found.byHand = true;
  }
  if (/\\usepackage(?:\[[^\]]*\])?\s*\{[^}]*\bfullpage\b[^}]*\}/.test(preamble)) [found.margins, found.byHand] = ["by hand", true];
  for (const [, names] of preamble.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) for (const name of parts(names)) if (FONT_PACKAGE.test(name)) found.font = name;

  // Commands on lines of their own in the body, outside the block \cover writes (it puts its own colors back).
  const body = source
    .slice(source.indexOf("\\begin{document}") + 1)
    .replace(/^% cover: generated[\s\S]*?^% cover: end.*$/m, "")
    .replace(/(^|[^\\])%.*$/gm, "$1");
  const said = (command: RegExp) => new RegExp(`^[ \\t]*${command.source}`, "m").exec(body);
  const color = said(/\\pagecolor\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/);
  if (color) found.pageColor = color[1];
  const lines = said(/\\(onehalfspacing|doublespacing|singlespacing|linespread\s*\{([\d.]+)\})/);
  if (lines) found.lines = lines[2] ?? { onehalfspacing: "one and a half", doublespacing: "double", singlespacing: "single" }[lines[1]] ?? lines[1];
  const paragraphs = said(/\\setlength\s*\{?\s*\\parskip\s*\}?\s*\{([^}]*)\}/);
  if (paragraphs) found.paragraphs = paragraphs[1];
  const style = said(/\\pagestyle\s*\{([^}]*)\}/);
  if (style) found.numbers = style[1] === "empty" ? "off" : style[1];
  const first = said(/\\setcounter\s*\{page\}\s*\{(\d+)\}/);
  if (first) found.firstNumber = first[1];
  return found;
}

// The design as it comes out: \design's settings with the source's own over them.
export function withSource<D extends { fontSize: string; paperSize: string; pageOrientation: string; pageMargin: string }>(d: D, own: InSource): D {
  return {
    ...d,
    fontSize: own.size ?? d.fontSize,
    paperSize: own.paper ?? d.paperSize,
    pageOrientation: own.landscape ? "landscape" : d.pageOrientation,
    pageMargin: own.margins && own.margins !== "by hand" ? own.margins : d.pageMargin,
  };
}
