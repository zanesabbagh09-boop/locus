// Bullets and text symbols, from fonts the compiler has.
//
// LaTeX takes a list's bullet, the footnote marks and the other text symbols (• ∗ · † ‡ § ¶ ° € © ® ™ ± × ÷ µ …)
// from fonts in the "TS1" encoding. For Computer Modern, the default, those are the tc… fonts (tcrm1200 and so on).
// The in-browser compiler has their measurements but not their shapes: the shapes are in a 59 MB bundle (cm-super)
// that it fetches only once a file in it is asked for, and none ever is, because the list that names those files is
// in the same bundle. So a paper with a plain \begin{itemize} stopped with "Font tcrm1200 at 600 not found".
//
// Latin Modern is Computer Modern redrawn, with the same symbols, and its files are among the ones every compile
// loads anyway. This small package goes into every compile and tells LaTeX to take the TS1 symbols of the Computer
// Modern families from Latin Modern. A font with symbols of its own (the other \design fonts) is left alone; where
// one of those lacks a symbol LaTeX falls back to Computer Modern's, so that comes from here too.
//
// It says so twice: as it loads (right after the class), so anything measured in the preamble is right, and again
// at \begin{document}, because fix-cm and type1ec, loaded in a paper's own preamble, point these same families
// back at the tc… fonts.

export const TEXT_SYMBOLS_PACKAGE = "locus-symbols";
export const TEXT_SYMBOLS_FILE = `${TEXT_SYMBOLS_PACKAGE}.sty`;

// One shape's font files by size: cuts[i] is the size where sizes[i] hands over to sizes[i + 1].
// (No spaces: these are read inside a macro, where LaTeX doesn't skip them the way it does in a font file.)
const bySize = (font: string, sizes: number[] = [10], cuts: number[] = []) =>
  sizes.map((size, i) => `<${i ? cuts[i - 1] : ""}-${i < cuts.length ? cuts[i] : ""}>ts1-${font}${size}`).join("");

// The shapes LaTeX's own ts1cmr.fd, ts1cmss.fd, ts1cmtt.fd and ts1cmvtt.fd declare, each with the Latin Modern
// font that Latin Modern's own definitions use for it (so the sizes change over where its designers meant).
const FAMILIES: { family: string; loading: string; shapes: [series: string, shape: string, fonts: string][] }[] = [
  {
    family: "cmr",
    loading: "\\hyphenchar\\font\\m@ne",
    shapes: [
      ["m", "n", bySize("lmr", [5, 6, 7, 8, 9, 10, 12, 17], [5.5, 6.5, 7.5, 8.5, 9.5, 11, 15])],
      ["m", "sl", bySize("lmro", [8, 9, 10, 12, 17], [8.5, 9.5, 11, 15])],
      ["m", "it", bySize("lmri", [7, 8, 9, 10, 12], [7.5, 8.5, 9.5, 11])],
      ["m", "ui", bySize("lmu")],
      ["b", "n", bySize("lmb")],
      ["bx", "n", bySize("lmbx", [5, 6, 7, 8, 9, 10, 12], [5.5, 6.5, 7.5, 8.5, 9.5, 11])],
      ["bx", "it", bySize("lmbxi")],
      ["bx", "sl", bySize("lmbxo")],
    ],
  },
  {
    family: "cmss",
    loading: "\\hyphenchar\\font\\m@ne",
    shapes: [
      ["m", "n", bySize("lmss", [8, 9, 10, 12, 17], [8.5, 9.5, 11, 15.5])],
      ["m", "sl", bySize("lmsso", [8, 9, 10, 12, 17], [8.5, 9.5, 11, 15.5])],
      ["m", "it", bySize("lmsso", [8, 9, 10, 12, 17], [8.5, 9.5, 11, 15.5])],
      ["bx", "n", bySize("lmssbx")],
      ["bx", "sl", bySize("lmssbo")],
      ["bx", "it", bySize("lmssbo")],
    ],
  },
  {
    family: "cmtt",
    loading: "\\hyphenchar\\font\\m@ne",
    shapes: [
      ["m", "n", bySize("lmtt", [8, 9, 10, 12], [8.5, 9.5, 11])],
      ["m", "sl", bySize("lmtto")],
      ["m", "it", bySize("lmtti")],
    ],
  },
  {
    family: "cmvtt",
    loading: "",
    shapes: [
      ["m", "n", bySize("lmvtt")],
      ["m", "it", bySize("lmvtto")],
    ],
  },
];

// Subset 1 is what LaTeX itself gives Latin Modern's TS1 fonts: everything but the big circle \textcircled is
// built on, which then comes from the math symbols, as it always did.
const declarations = FAMILIES.flatMap(({ family, loading, shapes }) => [
  `  \\DeclareFontFamily{TS1}{${family}}{${loading}}%`,
  ...shapes.map(([series, shape, fonts]) => `  \\DeclareFontShape{TS1}{${family}}{${series}}{${shape}}{${fonts}}{}%`),
  `  \\DeclareEncodingSubset{TS1}{${family}}{1}%`,
]);

// The declarations, made as they're read and again at \begin{document}.
const setup = [
  "\\newcommand{\\locus@symbols}{%",
  ...declarations,
  "}",
  "\\locus@symbols",
  "% ...and again once the preamble is done: fix-cm and type1ec point these families back at the missing fonts.",
  "\\AddToHook{begindocument}{\\locus@symbols}",
];

// As a package, for a paper: the compile wrapper loads it right after the class.
export const TEXT_SYMBOLS_STY = [
  "\\NeedsTeXFormat{LaTeX2e}",
  `\\ProvidesPackage{${TEXT_SYMBOLS_PACKAGE}}[locus: bullets and text symbols from Latin Modern]`,
  "% The in-browser compiler has no shapes for Computer Modern's text symbol fonts (tcrm1000 and the rest), so a",
  "% list's bullet, the footnote marks and symbols like the degree and euro signs are taken from Latin Modern's.",
  ...setup,
  "",
].join("\n");

// The same lines for a preamble, for a document compiled with no files beside it (a drawing's preview): the
// compiler keeps such a document's preamble precompiled, and one more file would switch that off.
export const TEXT_SYMBOLS_PREAMBLE = ["\\makeatletter", ...setup, "\\makeatother"].join("\n");
