import type { CompileInput } from "@/lib/compiler";
import { inSource, type InSource } from "@/lib/design/inSource";
import { TEXT_SYMBOLS_FILE, TEXT_SYMBOLS_PACKAGE, TEXT_SYMBOLS_STY } from "@/lib/tex/textSymbols";

// Every value the Design panel controls (same names as the editor's state).
export type DesignSettings = {
  backgroundColor: string; // "#FFFFFF"
  textColor: string; // "#111111"
  fontFamily: string; // "Computer Modern" | "Latin Modern" | "Times" | "Helvetica"
  fontSize: string; // "12pt"
  lineSpacing: string; // "1.0"
  paragraphSpacing: string; // "0pt"
  textAlignment: string; // "left" | "center" | "right" | "justify"
  pageMargin: string; // "1in"
  paperSize: string; // "letterpaper"
  pageOrientation: string; // "portrait" | "landscape"
  showPageNumbers: boolean;
  pageNumberPosition: string; // "left" | "center" | "right"
  startingPageNumber: string; // "1"
  graphInk?: "black" | "field"; // points graphs in the PDF: black (missing) or the paper's field color
};

export type DocumentMetadata = {
  title: string;
  author: string;
  abstract: string;
  fieldColor?: string; // "#RRGGBB": the paper's field color for print, when graphs are set to it
};

// Characters that break LaTeX when typed as plain text (e.g. "R&D", "50%", "#1").
// Math ($...$) and LaTeX commands still work, on purpose.
function escapePlainText(text: string): string {
  return text.replace(/([&%#])/g, "\\$1");
}

function hexColor(color: string): string {
  return color.replace("#", "").toUpperCase();
}

// ---------- theorem-design.sty ----------

function buildDesignSty(d: DesignSettings, m: DocumentMetadata, own: InSource): string {
  // Font packages per Design option. Loaded at the END of the preamble,
  // so they come after the user's packages (newtxmath must load after amsmath).
  const fontSetup: Record<string, string> = {
    "Computer Modern": "",
    "Latin Modern": "\\RequirePackage{lmodern}",
    "Kp-Fonts": "\\RequirePackage{kpfonts}",
    Libertinus: "\\RequirePackage{libertinus}\\RequirePackage{libertinust1math}\\DeclareMathAlphabet{\\mathcal}{OMS}{cmsy}{m}{n}" /* (its own script letters aren't in the compiler) */,
    "EB Garamond": "\\RequirePackage{ebgaramond}",
    Charter: "\\RequirePackage{XCharter}\\renewcommand{\\ttdefault}{lmtt}",
    "Fira Sans": "\\RequirePackage[sfdefault]{FiraSans}",
    Times: "\\RequirePackage{newtxtext,newtxmath}",
    Helvetica:
      "\\RequirePackage[T1]{fontenc}\\RequirePackage{tgheros}\\renewcommand{\\familydefault}{\\sfdefault}\\renewcommand{\\ttdefault}{lmtt}",
  };

  // Files a font's package needs that the compiler wouldn't fetch by itself. It fetches the packages it finds
  // named in the files it's given, even in a comment (which loads nothing), but not what those reach for in turn.
  // newtx takes its text symbols, a list's bullet among them, from TeX Gyre Termes: without Termes's files, a
  // bulleted list in Times stopped with "Font ts1-qtmr not loadable" on any device that hadn't already fetched
  // them for something else (the Helvetica option, say). Its typewriter face (\texttt, \url, verbatim) is drawn from
  // txfonts the same way: "Font ntxtt=txtt not loadable" without it.
  const fontFiles: Record<string, string> = {
    Times: "\\RequirePackage{tgtermes,txfonts}",
    // (these two are T1, whose usual typewriter face the compiler doesn't have: Latin Modern's stands in, \ttdefault above)
    Charter: "\\RequirePackage{lmodern}",
    Helvetica: "\\RequirePackage{lmodern}",
  };

  const alignment: Record<string, string> = {
    left: "\\raggedright",
    center: "\\centering",
    right: "\\raggedleft",
    justify: "", // LaTeX's default
  };

  const footerSide =
    d.pageNumberPosition === "left" ? "L" : d.pageNumberPosition === "right" ? "R" : "C";

  const pageNumbers = d.showPageNumbers
    ? `\\fancyhf{}\\fancyfoot[${footerSide}]{\\thepage}` +
      `\\renewcommand{\\headrulewidth}{0pt}\\renewcommand{\\footrulewidth}{0pt}` +
      `\\fancypagestyle{plain}{\\fancyhf{}\\fancyfoot[${footerSide}]{\\thepage}` +
      `\\renewcommand{\\headrulewidth}{0pt}\\renewcommand{\\footrulewidth}{0pt}}` +
      `\\pagestyle{fancy}`
    : `\\fancypagestyle{plain}{\\fancyhf{}\\renewcommand{\\headrulewidth}{0pt}` +
      `\\renewcommand{\\footrulewidth}{0pt}}\\pagestyle{plain}`;

  const abstractHook = m.abstract.trim()
    ? `\\AddToHook{cmd/maketitle/after}{\\begin{abstract}${escapePlainText(m.abstract.trim())}\\end{abstract}}`
    : "% (no abstract)";

  // The page: \design's, unless the source says otherwise (lib/design/inSource.ts). They're handed to geometry before
  // the source can load it, so a \usepackage[margin=2cm]{geometry} or \geometry{…} there comes later and wins, and
  // loading it with options doesn't clash.
  const landscape = d.pageOrientation === "landscape" || own.landscape;
  const page = [own.paper ? "" : `paper=${d.paperSize}`, landscape ? "landscape" : "", own.margins ? "" : `margin=${d.pageMargin}`].filter(Boolean).join(",");
  const [w, h] = d.paperSize === "a4paper" ? ["210mm", "297mm"] : ["8.5in", "11in"];

  const startPage = Math.max(1, Number(d.startingPageNumber) || 1);

  return [
    "\\NeedsTeXFormat{LaTeX2e}",
    "\\ProvidesPackage{theorem-design}[theorem generated]",
    "",
    "% Packages are loaded WITHOUT options, so the user's own \\usepackage lines don't clash.",
    "\\RequirePackage{xcolor}",
    "% The ink of graphs drawn as points (each figure falls back to black if this is missing).",
    `\\definecolor{locusink}{HTML}{${d.graphInk === "field" && /^#[0-9a-fA-F]{6}$/.test(m.fieldColor ?? "") ? hexColor(m.fieldColor!) : "000000"}}`,
    "% The paper's text color. LaTeX puts floats (captions, tables, graphs), footnotes and headers back to",
    "% \\normalcolor, which is black unless it's redefined: so it is, as this color (set at the start of the body).",
    `\\definecolor{locustext}{HTML}{${hexColor(d.textColor)}}`,
    `\\PassOptionsToPackage{${page}}{geometry}`,
    "\\RequirePackage{fancyhdr}",
    `\\RequirePackage[fontsize=${own.size ?? d.fontSize}]{scrextend}`,
    "",
    "% Pages that hold only figures: start them at the top (LaTeX centers them by default, leaving a big gap).",
    "\\setlength{\\@fptop}{0pt}\\setlength{\\@fpbot}{0pt plus 1fil}",
    "\\setlength{\\@dblfptop}{0pt}\\setlength{\\@dblfpbot}{0pt plus 1fil}",
    "% ...and stack them with a normal gap, instead of spreading them down the page.",
    "\\setlength{\\@fpsep}{\\floatsep}\\setlength{\\@dblfpsep}{\\dblfloatsep}",
    "",
    "% Metadata from the panel = defaults. A \\title{...} written in the source wins (LaTeX keeps the last one).",
    `\\title{${escapePlainText(m.title)}}`,
    `\\author{${escapePlainText(m.author)}}`,
    "\\date{\\today}",
    abstractHook,
    "",
    "% End of preamble: the page (if the source hasn't loaded geometry) and the fonts.",
    ...(fontFiles[d.fontFamily] ? [`% Files the compiler fetches for this font, not loaded: ${fontFiles[d.fontFamily]}`] : []),
    "\\AddToHook{begindocument/before}{%",
    own.byHand // (the source's own lengths stand: only the sheet of paper is \design's)
      ? `  ${own.paper ? "" : `\\setlength{\\paperwidth}{${landscape ? h : w}}\\setlength{\\paperheight}{${landscape ? w : h}}`}\\pdfpagewidth=\\paperwidth\\pdfpageheight=\\paperheight%`
      : "  \\RequirePackage{geometry}%",
    `  ${fontSetup[d.fontFamily] ?? ""}%`,
    "}",
    "",
    "% Start of document body: colors, spacing, alignment, page numbers.",
    "\\AddToHook{begindocument/end}{%",
    `  \\pagecolor[HTML]{${hexColor(d.backgroundColor)}}%`,
    "  \\renewcommand{\\normalcolor}{\\color{locustext}}\\normalcolor",
    `  \\linespread{${d.lineSpacing}}\\selectfont`,
    `  \\setlength{\\parskip}{${d.paragraphSpacing}}%`,
    `  ${alignment[d.textAlignment] ?? ""}%`,
    `  ${pageNumbers}%`,
    `  \\setcounter{page}{${startPage}}%`,
    "}",
    "",
  ].join("\n");
}

// ---------- the compiler's .aux cache ----------
// The compiler keeps each successful compile's .aux file (cross-references, table of contents) and replays it
// into the next compile whose main.tex has the same preamble (the text before \begin{document}).
// Our main.tex is a tiny wrapper with no \begin{document}, so every document looked identical and they all
// shared ONE .aux. One written by a paper with other packages got replayed into a paper without them:
// "main.aux: Undefined control sequence". A failed compile never refreshes the cache, so it stayed broken.
// Fix: main.tex starts with a comment holding a fingerprint of the real preamble (the source's + the Design
// panel's), ending in the "\begin{document}" marker the compiler looks for. TeX ignores comments.
function fingerprint(text: string): string {
  let h = 0x811c9dc5; // FNV-1a, 32-bit
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// ---------- passes ----------
// The engine runs LaTeX a second (or third) time only when the main file it's given mentions \ref, \label, \cite,
// a table of contents and so on, and the log then says labels changed. Our main.tex is the two-line wrapper, so
// it never did: references resolved only from an .aux an earlier compile left behind, and a fresh compile showed
// "Proposition ??". The wrapper now carries a comment naming what the source uses (TeX ignores it); the engine
// still reruns only when the labels actually changed.
const NEEDS_THREE = /\\(?:tableofcontents|listoffigures|listoftables|printindex|makeindex)\b/;
const NEEDS_TWO = /\\(?:ref|pageref|eqref|autoref|cref|Cref|cite[pt]?|autocite|textcite|label|bibliography|printbibliography|addbibresource)\b/;
function passesHint(source: string): string {
  if (NEEDS_THREE.test(source)) return "% passes: \\tableofcontents\n";
  if (NEEDS_TWO.test(source)) return "% passes: \\label{}\n";
  return "";
}

// ---------- the project: the wrapper, the paper, and the two files the wrapper loads ----------

export function buildCompileInput(
  source: string,
  design: DesignSettings,
  metadata: DocumentMetadata
): CompileInput {
  const begin = source.indexOf("\\begin{document}");
  const preamble = begin === -1 ? source : source.slice(0, begin);
  const cacheKey = fingerprint(preamble + JSON.stringify(design)); // title/author/abstract left out: they don't change which commands exist
  return {
    mainFile: "main.tex",
    files: {
      // Tiny wrapper: right after the user's \documentclass, load the text symbols' fonts (without them a plain
      // bulleted list doesn't compile) and the design file; then read their source.
      "main.tex":
        `% aux cache key ${cacheKey}: \\begin{document}\n` +
        passesHint(source) +
        `\\AddToHook{class/after}{\\RequirePackage{${TEXT_SYMBOLS_PACKAGE}}\\RequirePackage{theorem-design}}\n\\input{source.tex}\n`,
      "source.tex": source, // the editor's text, never modified
      "theorem-design.sty": buildDesignSty(design, metadata, inSource(source)),
      [TEXT_SYMBOLS_FILE]: TEXT_SYMBOLS_STY, // bullets and text symbols, from fonts the compiler has
    },
  };
}