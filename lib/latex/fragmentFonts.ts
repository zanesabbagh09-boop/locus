// Fonts for a part of the paper (the cover, a selection), not the whole of it.
//
// {\fontfamily{…}\selectfont …} only works when the font's files are loaded, and the compiler only fetches a font
// whose package is in the preamble: without it the switch is ignored, or for some fonts (Charter, Times) the
// compile stops. But those packages also make their font the paper's. So the preamble gets one block, between
// markers, that loads the packages the paper's fragments use, with the paper's own default families saved first
// and put back after: the body keeps its font (the \design panel's still wins, loading after this). T1 encoding
// is loaded alongside the usual one for the fonts that need it, without becoming the default.
//
// The block is worked out from the source each time (syncFragmentFonts): a font no longer used anywhere drops out.

export type FragmentFont = { name: string; family: string; encoding: "OT1" | "T1"; pkg: string };

// The \design panel's fonts, each as a family a fragment can switch to (all checked with the compiler).
export const FRAGMENT_FONTS: FragmentFont[] = [
  { name: "Computer Modern", family: "cmr", encoding: "OT1", pkg: "" },
  { name: "Latin Modern", family: "lmr", encoding: "T1", pkg: "\\usepackage{lmodern}" },
  { name: "Times", family: "qtm", encoding: "T1", pkg: "\\usepackage{tgtermes}" },
  { name: "Kp-Fonts", family: "jkp", encoding: "T1", pkg: "\\usepackage[nomath]{kpfonts}" },
  { name: "Libertinus", family: "LibertinusSerif-TLF", encoding: "T1", pkg: "\\usepackage{libertinus}" },
  { name: "EB Garamond", family: "EBGaramond-LF", encoding: "T1", pkg: "\\usepackage{ebgaramond}" },
  { name: "Charter", family: "XCharter-TLF", encoding: "T1", pkg: "\\usepackage{XCharter}" },
  { name: "Helvetica", family: "qhv", encoding: "T1", pkg: "\\usepackage{tgheros}" },
  { name: "Fira Sans", family: "FiraSans-TLF", encoding: "T1", pkg: "\\usepackage{FiraSans}" },
];

export const fontByName = (name: string) => FRAGMENT_FONTS.find((f) => f.name === name) ?? null;
export const fontByFamily = (family: string) => FRAGMENT_FONTS.find((f) => f.family === family) ?? null;

// The switch a fragment starts with.
export const fontSwitch = (f: FragmentFont) => `\\fontencoding{${f.encoding}}\\fontfamily{${f.family}}\\selectfont`;

const START = "% fonts for the cover and selections: kept up to date by locus";
const END = "% fonts: end";
const SAVE = "\\let\\locusrm\\rmdefault\\let\\locussf\\sfdefault\\let\\locustt\\ttdefault\\let\\locusfam\\familydefault";
const RESTORE = "\\let\\rmdefault\\locusrm\\let\\sfdefault\\locussf\\let\\ttdefault\\locustt\\let\\familydefault\\locusfam";
const BLOCK = new RegExp(`\\n?${START.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}[\\s\\S]*?${END}\\n?`);

// The fonts the body of the paper switches to (outside this block).
export function fontsUsed(source: string): FragmentFont[] {
  const body = source.replace(BLOCK, "\n");
  const families = new Set([...body.matchAll(/\\fontfamily\{([^}]+)\}/g)].map((m) => m[1]));
  return FRAGMENT_FONTS.filter((f) => families.has(f.family) && f.pkg);
}

// The source with its fonts block matching what the paper uses (added, changed or taken out).
export function syncFragmentFonts(source: string): string {
  const begin = source.indexOf("\\begin{document}");
  if (begin === -1) return source;
  const used = fontsUsed(source);
  const hasBlock = BLOCK.test(source.slice(0, begin));
  const ownEncoding = /\\usepackage(\[[^\]]*\])?\{fontenc\}/.test(source.slice(0, begin).replace(BLOCK, "\n"));
  const block = used.length
    ? [START, ...(ownEncoding ? [] : ["\\usepackage[T1,OT1]{fontenc}"]), SAVE, ...used.map((f) => f.pkg), RESTORE, END].join("\n") + "\n"
    : "";
  if (hasBlock) {
    const preamble = source.slice(0, begin).replace(BLOCK, block ? `\n${block}` : "\n");
    return preamble + source.slice(begin);
  }
  if (!block) return source;
  const pre = source.slice(0, begin).replace(/\n*$/, "\n");
  return `${pre}${block}\n${source.slice(begin)}`;
}

// A package line, once, at the end of the preamble (before the fonts block).
export function ensurePackage(source: string, line: string, test: RegExp): string {
  const begin = source.indexOf("\\begin{document}");
  if (begin === -1 || test.test(source.slice(0, begin))) return source;
  const blockAt = source.slice(0, begin).search(BLOCK);
  const at = blockAt !== -1 ? blockAt : begin;
  const pre = source.slice(0, at).replace(/\n*$/, "\n");
  return `${pre}${line}\n${at === begin ? "\n" : ""}${source.slice(at)}`;
}
