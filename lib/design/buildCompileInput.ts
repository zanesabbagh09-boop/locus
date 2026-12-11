import type { CompileInput } from "@/lib/compiler";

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

function buildDesignSty(d: DesignSettings, m: DocumentMetadata): string {
  // Font packages per Design option. Loaded at the END of the preamble,
  // so they come after the user's packages (newtxmath must load after amsmath).
  const fontSetup: Record<string, string> = {
    "Computer Modern": "",
    "Latin Modern": "\\RequirePackage{lmodern}",
    "Kp-Fonts": "\\RequirePackage{kpfonts}",
    Libertinus: "\\RequirePackage{libertinus}\\RequirePackage{libertinust1math}",
    "EB Garamond": "\\RequirePackage{ebgaramond}",
    Charter: "\\RequirePackage{XCharter}",
    "Fira Sans": "\\RequirePackage[sfdefault]{FiraSans}",
    Times: "\\RequirePackage{newtxtext,newtxmath}",
    Helvetica:
      "\\RequirePackage[T1]{fontenc}\\RequirePackage{tgheros}\\renewcommand{\\familydefault}{\\sfdefault}",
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

  const startPage = Math.max(1, Number(d.startingPageNumber) || 1);

  return [
    "\\NeedsTeXFormat{LaTeX2e}",
    "\\ProvidesPackage{theorem-design}[theorem generated]",
    "",
    "% Packages are loaded WITHOUT options, so the user's own \\usepackage lines don't clash.",
    "\\RequirePackage{xcolor}",
    "% The ink of graphs drawn as points (each figure falls back to black if this is missing).",
    `\\definecolor{locusink}{HTML}{${d.graphInk === "field" && /^#[0-9a-fA-F]{6}$/.test(m.fieldColor ?? "") ? hexColor(m.fieldColor!) : "000000"}}`,
    "\\RequirePackage{geometry}",
    "\\RequirePackage{fancyhdr}",
    `\\RequirePackage[fontsize=${d.fontSize}]{scrextend}`,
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
    "% End of preamble: layout + fonts (Design panel wins over the source here).",
    "\\AddToHook{begindocument/before}{%",
    `  \\geometry{paper=${d.paperSize},${d.pageOrientation === "landscape" ? "landscape," : ""}margin=${d.pageMargin}}%`,
    `  ${fontSetup[d.fontFamily] ?? ""}%`,
    "}",
    "",
    "% Start of document body: colors, spacing, alignment, page numbers.",
    "\\AddToHook{begindocument/end}{%",
    `  \\pagecolor[HTML]{${hexColor(d.backgroundColor)}}%`,
    `  \\color[HTML]{${hexColor(d.textColor)}}%`,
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

// ---------- the 3-file project ----------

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
      // Tiny wrapper: right after the user's \documentclass, load the design file; then read their source.
      "main.tex":
        `% aux cache key ${cacheKey}: \\begin{document}\n` +
        "\\AddToHook{class/after}{\\RequirePackage{theorem-design}}\n\\input{source.tex}\n",
      "source.tex": source, // the editor's text, never modified
      "theorem-design.sty": buildDesignSty(design, metadata),
    },
  };
}