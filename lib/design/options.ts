// The choices for a document's design: one list, used by the editor's toolbar menus and the \design panel.
// The values are what's stored in DesignSettings (and what buildCompileInput understands).

export type Option = { value: string; label: string };

export const FONTS: Option[] = [
  { value: "Computer Modern", label: "Computer Modern" },
  { value: "Latin Modern", label: "Latin Modern" },
  { value: "Times", label: "Times-style" },
  { value: "Kp-Fonts", label: "Kp-Fonts" },
  { value: "Libertinus", label: "Libertinus" },
  { value: "EB Garamond", label: "EB Garamond" },
  { value: "Charter", label: "Charter" },
  { value: "Helvetica", label: "Helvetica-style" },
  { value: "Fira Sans", label: "Fira Sans" },
];
export const SIZES: Option[] = [
  { value: "10pt", label: "10 pt" },
  { value: "11pt", label: "11 pt" },
  { value: "12pt", label: "12 pt" },
  { value: "14pt", label: "14 pt" },
];
export const LINE_SPACINGS: Option[] = [
  { value: "1.0", label: "single" },
  { value: "1.15", label: "1.15" },
  { value: "1.5", label: "1.5" },
  { value: "2.0", label: "double" },
];
export const PARAGRAPH_SPACINGS: Option[] = [
  { value: "0pt", label: "none" },
  { value: "6pt", label: "6 pt" },
  { value: "12pt", label: "12 pt" },
  { value: "18pt", label: "18 pt" },
];
export const ALIGNMENTS: Option[] = [
  { value: "left", label: "left" },
  { value: "center", label: "center" },
  { value: "right", label: "right" },
  { value: "justify", label: "justified" },
];
export const MARGINS: Option[] = [
  { value: "0.5in", label: "narrow (0.5 in)" },
  { value: "1in", label: "standard (1 in)" },
  { value: "1.5in", label: "wide (1.5 in)" },
];
export const PAPERS: Option[] = [
  { value: "letterpaper", label: "us letter" },
  { value: "a4paper", label: "a4" },
];
export const ORIENTATIONS: Option[] = [
  { value: "portrait", label: "portrait" },
  { value: "landscape", label: "landscape" },
];
export const NUMBER_POSITIONS: Option[] = [
  { value: "center", label: "bottom center" },
  { value: "left", label: "bottom left" },
  { value: "right", label: "bottom right" },
];

export type Swatch = { value: string; name: string };
export const TEXT_SWATCHES: Swatch[] = [
  { value: "#111111", name: "Black" },
  { value: "#444444", name: "Grey" },
  { value: "#03061C", name: "Ink" },
  { value: "#111184", name: "Blue" },
  { value: "#7A1F1F", name: "Red" },
  { value: "#2F5D3A", name: "Green" },
  { value: "#FFFFFF", name: "White" },
];
export const PAGE_SWATCHES: Swatch[] = [
  { value: "#FFFFFF", name: "White" },
  { value: "#FAF7F0", name: "Cream" },
  { value: "#EDEDED", name: "Grey" },
  { value: "#FFF6D6", name: "Ivory" },
  { value: "#E6EEFF", name: "Ice" },
  { value: "#03061C", name: "Navy" },
];

// Looks to start from, made of the settings above and nothing else.
type Look = { fontFamily: string; fontSize: string; lineSpacing: string; paragraphSpacing: string; pageMargin: string; textAlignment: string; backgroundColor: string; textColor: string };
const look = (name: string, change: Partial<Look>): { name: string; design: Look } => ({
  name,
  design: { fontFamily: "Computer Modern", fontSize: "12pt", lineSpacing: "1.0", paragraphSpacing: "0pt", pageMargin: "1in", textAlignment: "left", backgroundColor: "#FFFFFF", textColor: "#111111", ...change },
});
export const PRESETS = [
  look("Classic", {}), // a new paper's
  look("Book", { fontFamily: "EB Garamond", textAlignment: "justify", pageMargin: "1.5in", backgroundColor: "#FAF7F0" }),
  look("Modern", { fontFamily: "Fira Sans", fontSize: "11pt", lineSpacing: "1.15", paragraphSpacing: "6pt" }),
  look("Draft", { fontFamily: "Times", lineSpacing: "2.0" }),
];
