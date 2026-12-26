// What a paper's own LaTeX says about its page: \documentclass[11pt,a4paper], \usepackage[margin=2cm]{geometry},
// \geometry{…}, or lengths set by hand. What's written in the source wins over \design (as \title does), and \design
// and the toolbar say so instead of offering a choice that would do nothing.
export type InSource = {
  size?: string; // "11pt"
  paper?: string; // "a4paper"
  landscape?: true;
  margins?: string; // "2cm", or "by hand" when it isn't one number
  byHand?: true; // \textwidth and friends set directly: geometry must stay out of it
};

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
