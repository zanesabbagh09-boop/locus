// Fonts for a part of the paper (the cover, a selection), not the whole of it.
//
// {\fontfamily{…}\selectfont …} only works when the font's files are there, and the compiler only fetches the
// files of packages it finds named in the source: without them the switch is ignored, or for some fonts (Charter,
// Times) the compile stops. Loading the packages themselves would make their font the paper's, and some clash with
// the \design panel's font (XCharter and newtx both define the same commands). So the preamble gets one block,
// between markers, that names those packages in a comment, which is enough for the compiler to fetch their files,
// and loads nothing but T1 encoding (alongside the usual one, not as the default). The body keeps its font.
//
// The block is worked out from the source each time (syncFragmentFonts): a font no longer used anywhere drops out.

export type FragmentFont = { name: string; family: string; encoding: "OT1" | "T1"; pkg: string }; // pkg: whose files it needs

// The \design panel's fonts, each as a family a fragment can switch to (all checked with the compiler).
export const FRAGMENT_FONTS: FragmentFont[] = [
  { name: "Computer Modern", family: "cmr", encoding: "OT1", pkg: "" },
  { name: "Latin Modern", family: "lmr", encoding: "T1", pkg: "lmodern" },
  { name: "Times", family: "qtm", encoding: "T1", pkg: "tgtermes" },
  { name: "Kp-Fonts", family: "jkp", encoding: "T1", pkg: "kpfonts" },
  { name: "Libertinus", family: "LibertinusSerif-TLF", encoding: "T1", pkg: "libertinus-type1" },
  { name: "EB Garamond", family: "EBGaramond-LF", encoding: "T1", pkg: "ebgaramond" },
  { name: "Charter", family: "XCharter-TLF", encoding: "T1", pkg: "XCharter" },
  { name: "Helvetica", family: "qhv", encoding: "T1", pkg: "tgheros" },
  { name: "Fira Sans", family: "FiraSans-TLF", encoding: "T1", pkg: "FiraSans" },
];

export const fontByName = (name: string) => FRAGMENT_FONTS.find((f) => f.name === name) ?? null;
export const fontByFamily = (family: string) => FRAGMENT_FONTS.find((f) => f.family === family) ?? null;

// The switch a fragment starts with.
export const fontSwitch = (f: FragmentFont) => `\\fontencoding{${f.encoding}}\\fontfamily{${f.family}}\\selectfont`;

const START = "% fonts for the cover and selections: kept up to date by locus";
const END = "% fonts: end";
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
    ? [
        START,
        ...(ownEncoding ? [] : ["\\usepackage[T1,OT1]{fontenc}"]),
        `% files the compiler fetches, not loaded: ${used.map((f) => `\\usepackage{${f.pkg}}`).join(" ")}`,
        END,
      ].join("\n") + "\n"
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
