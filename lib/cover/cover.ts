// The cover page (the \cover panel): page 1 of the PDF, before the title and abstract.
//
// It's real LaTeX, written into the source right after \begin{document}, between two marker lines, so it can be
// read and edited like the rest of the paper. The panel's settings ride along in the block as one comment line
// (JSON), so the source alone carries the cover: saving, undo, the .tex download and publishing need nothing else.
// When a setting changes, only that block is written again.
//
// Full-page pictures go behind the page with \AddToHookNext{shipout/background}: one compile, no tikz.
//
// The poster layouts (stack, plate, banner, split: lib/cover/poster.ts) are drawn in the browser and placed as one
// picture filling page 1, so the PDF shows exactly what the panel shows, in fonts LaTeX doesn't have. Until that
// picture exists (nobody signed in to keep it, or it's still being drawn) the minimal cover stands in.
import { fontByName, fontSwitch } from "@/lib/latex/fragmentFonts";
import { readable } from "@/lib/tex/source";
import { contrast, isPoster, type PosterFont, type PosterLayout, type PosterSpec, type Treatment } from "./poster";

export type CoverLayout = "classic" | "image" | "minimal" | PosterLayout;

export type Cover = {
  layout: CoverLayout;
  title: string; // "" = the paper's title
  subtitle: string;
  author: string; // "" = the paper's author
  date: string; // "" = \today
  notice: string; // classic: the small line at the top
  abstract: string; // "" = the paper's abstract
  keywords: string;
  doi: string;
  links: string; // one per line
  smallImage: string | null; // classic: a round picture at the bottom (an uploaded image, already cut round)
  background: string | null; // full-bleed: the picture filling the page
  backgroundAspect: number | null; // its width / height, to fill the page without stretching it
  textColor: string | null; // "#RRGGBB"; null = the paper's text color
  accentColor: string | null; // rules and the notice line; null = the text color
  font: string; // a \design font name; "" = the paper's own
  // --- the poster layouts ---
  picture: string | null; // the picture on the poster (an uploaded image)
  page: string | null; // the poster as drawn, filling page 1 (an uploaded image, made by usePosterPage)
  pageOf: string; // what that drawing was made from: when it no longer matches, the page is drawn again
  tagline: string;
  handle: string;
  byline: boolean; // show the author and the date
  pageColor: string | null; // "#RRGGBB"; null = the paper's page color
  follows?: true; // its colors were picked since the empty ones became the paper's (see BEFORE)
  posterFont: PosterFont | ""; // "" = the layout's own
  size: number; // the title: 1 = as large as fits
  perLine: number; // words per title line; 0 = balanced automatically
  rules: boolean;
  treatment: Treatment;
  pictureX: number; // the picture moved inside its place: -1 … 1
  pictureY: number;
  pictureZoom: number; // 1 … 3
};

export const NEW_COVER: Cover = {
  layout: "classic",
  title: "",
  subtitle: "",
  author: "",
  date: "",
  notice: "",
  abstract: "",
  keywords: "",
  doi: "",
  links: "",
  smallImage: null,
  background: null,
  backgroundAspect: null,
  textColor: null,
  accentColor: null,
  font: "",
  picture: null,
  page: null,
  pageOf: "",
  tagline: "",
  handle: "",
  byline: true,
  pageColor: null,
  posterFont: "",
  size: 1,
  perLine: 0,
  rules: true,
  treatment: "original",
  pictureX: 0,
  pictureY: 0,
  pictureZoom: 1,
};

// A paper's own colors, from \design: what a cover has until others are picked for it.
export type PaperColors = { page: string; text: string };

// Until dec 26 2026 each poster had its own colors. A cover from then with one color picked by hand was picked to go
// with these: it keeps the pair. (One with none picked takes the paper's.)
const BEFORE: Record<PosterLayout, { pageColor: string; textColor: string }> = {
  stack: { pageColor: "#7A0000", textColor: "#FFFFFF" },
  plate: { pageColor: "#000000", textColor: "#FFFFFF" },
  banner: { pageColor: "#000000", textColor: "#FFFFFF" },
  split: { pageColor: "#FFFFFF", textColor: "#000000" },
};
function keepPicked(c: Cover): Cover {
  if (!isPoster(c.layout) || c.follows || (c.pageColor === null) === (c.textColor === null)) return c;
  return { ...c, pageColor: c.pageColor ?? BEFORE[c.layout].pageColor, textColor: c.textColor ?? BEFORE[c.layout].textColor };
}

// A poster cover as the drawing needs it: the paper's own title, author and colors where the cover leaves them empty.
// (The colors are filled in here, so the page's fingerprint has them: a new page color in \design draws it again.)
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function posterSpec(c: Cover, meta: { title: string; author: string; colors: PaperColors }, today = new Date()): PosterSpec | null {
  if (!isPoster(c.layout)) return null;
  return {
    layout: c.layout,
    title: c.title.trim() || meta.title || "Untitled",
    subtitle: c.subtitle,
    author: c.author.trim() || meta.author,
    date: c.date.trim() || `${MONTHS[today.getMonth()]} ${today.getFullYear()}`,
    tagline: c.tagline,
    handle: c.handle,
    byline: c.byline,
    bg: c.pageColor ?? meta.colors.page,
    ink: c.textColor ?? meta.colors.text,
    dots: c.accentColor,
    font: c.posterFont,
    size: c.size,
    perLine: c.perLine,
    rules: c.rules,
    treatment: c.treatment,
    x: c.pictureX,
    y: c.pictureY,
    zoom: c.pictureZoom,
  };
}

export type CoverMeta = { title: string; author: string; abstract: string; pageAspect: number; textColor?: string }; // pageAspect: paper width / height; textColor: \design's

export const COVER_START = "% cover: generated, edit in the \\cover panel";
export const COVER_END = "% cover: end";
const SETTINGS = "% cover settings: ";
const BLOCK = /%[ \t]*cover: generated, edit in the \\cover panel[^\n]*\n[\s\S]*?%[ \t]*cover: end[^\n]*\n?/;

// ---------- reading the source ----------

export function coverFromSource(source: string): Cover | null {
  const block = source.includes(COVER_END.slice(2)) ? readable(source).match(BLOCK)?.[0] : null; // (never closed: not looked for)
  if (!block) return null;
  const line = block.split("\n").find((l) => l.startsWith(SETTINGS));
  try {
    return line ? keepPicked({ ...NEW_COVER, ...(JSON.parse(line.slice(SETTINGS.length)) as Partial<Cover>) }) : { ...NEW_COVER };
  } catch {
    return { ...NEW_COVER };
  }
}

// ---------- writing it ----------

// Text as the paper's LaTeX: math ($…$) kept as it is; outside it, the characters TeX would read as commands.
function text(t: string): string {
  return t
    .trim()
    .split(/(\$[^$]*\$)/)
    .map((part, k) => (k % 2 ? part : part.replace(/([&%#_])/g, "\\$1").replace(/~/g, "\\textasciitilde{}").replace(/\^/g, "\\textasciicircum{}")))
    .join("")
    .replace(/\n\s*\n/g, "\\par ")
    .replace(/\n/g, " ");
}
// A DOI or link: every character as itself, in typewriter, allowed to break after / . -
function verbatim(t: string): string {
  const out = t.trim().replace(/[\\{}&%#_~^$]/g, (c) => ({ "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}" })[c] ?? `\\${c}`);
  // (OT1 typewriter: inside a T1 font, \\texttt would ask for a T1 typewriter the compiler doesn't have)
  return `{\\fontencoding{OT1}\\ttfamily ${out.replace(/([/.-])/g, "$1\\allowbreak{}")}}`;
}
const BAND = "0E0F12"; // the band under the full-bleed cover's words
const hex = (c: string) => c.replace("#", "").toUpperCase();

export function coverToLatex(c: Cover, meta: CoverMeta): string {
  const title = text(c.title || meta.title) || "Untitled";
  const author = text(c.author || meta.author);
  const abstract = text(c.abstract || meta.abstract);
  const date = c.date.trim() ? text(c.date) : "\\today";
  const subtitle = text(c.subtitle);
  const poster = isPoster(c.layout); // (its colors and font belong to the drawing: the stand-in page uses the paper's)
  const font = poster ? undefined : fontByName(c.font);
  const lines: string[] = [];
  // (on the full-bleed cover the words sit on a dark band: the paper's text color if it reads there, else white)
  const onBand = meta.textColor && contrast(meta.textColor, `#${BAND}`) >= 4.5 ? meta.textColor : "#FFFFFF";
  const textColor = poster ? null : (c.textColor ?? (c.layout === "image" ? onBand : null));
  const colors = [
    textColor ? `\\definecolor{covertext}{HTML}{${hex(textColor)}}` : "\\colorlet{covertext}{.}",
    c.accentColor && !poster ? `\\definecolor{coveraccent}{HTML}{${hex(c.accentColor)}}` : "\\colorlet{coveraccent}{covertext}",
  ];
  const start = [...colors, "\\color{covertext}", ...(font ? [fontSwitch(font)] : [])].join("\n");

  if (poster && c.page) {
    // The poster, drawn in the browser, filling the page edge to edge. Nothing else is set on this page.
    lines.push(
      "\\begin{titlepage}",
      "\\AddToHookNext{shipout/background}{%",
      `  \\put(0.5\\paperwidth,-0.5\\paperheight){\\makebox(0,0){\\includegraphics[width=\\paperwidth,height=\\paperheight]{${c.page}}}}%`,
      "}",
      "\\null",
      "\\end{titlepage}",
    );
  } else if (c.layout === "classic") {
    const links = c.links.split("\n").map((l) => l.trim()).filter(Boolean);
    const foot = [...(c.doi.trim() ? [`DOI\\enspace ${verbatim(c.doi)}`] : []), ...links.map(verbatim)];
    lines.push(
      "\\begin{titlepage}",
      start,
      "\\setlength{\\parindent}{0pt}",
      ...(c.notice.trim() ? [`{\\small\\color{coveraccent}${text(c.notice)}\\par}`, "\\vspace{6pt}"] : []),
      "{\\color{coveraccent}\\rule{\\linewidth}{0.6pt}\\par}",
      "\\vspace*{\\stretch{1}}",
      ...(author ? [`{\\large\\scshape ${author}\\par}`, "\\vspace{18pt}"] : []),
      `{\\fontsize{40}{46}\\selectfont\\raggedright ${font ? "" : "\\rmfamily "}${title}\\par}`,
      ...(subtitle ? ["\\vspace{14pt}", `{\\Large\\raggedright ${subtitle}\\par}`] : []),
      "\\vspace{14pt}",
      `{\\small ${date}\\par}`,
      "\\vspace{22pt}",
      "{\\color{coveraccent}\\rule{\\linewidth}{0.6pt}\\par}",
      ...(abstract ? ["\\vspace{16pt}", `{\\small\\textbf{Abstract.}\\enspace ${abstract}\\par}`] : []),
      ...(c.keywords.trim() ? ["\\vspace{10pt}", `{\\small\\textit{Keywords:}\\enspace ${text(c.keywords)}\\par}`] : []),
      "\\vspace*{\\stretch{2}}",
      ...(foot.length || c.smallImage
        ? [
            `\\begin{minipage}[b]{${c.smallImage ? "0.78" : "1"}\\linewidth}\\raggedright\\footnotesize`,
            foot.join("\\\\\n") || "\\mbox{}",
            "\\end{minipage}",
            ...(c.smallImage ? [`\\hfill\\includegraphics[width=1.6cm]{${c.smallImage}}`] : []),
            "\\par",
          ]
        : []),
      "\\end{titlepage}",
    );
  } else if (c.layout === "image") {
    // The picture fills the page without stretching: as tall as the page when it's wider than the page, else as wide;
    // what spills over the edge is cut off by the page. The words sit on a dark band at the bottom, over the picture.
    const fillHeight = (c.backgroundAspect ?? 1) > meta.pageAspect;
    const picture = c.background
      ? `\\put(0.5\\paperwidth,-0.5\\paperheight){\\makebox(0,0){\\includegraphics[${fillHeight ? "height=\\paperheight" : "width=\\paperwidth"}]{${c.background}}}}`
      : "";
    const byline = [author, date].filter(Boolean).join(", ");
    lines.push(
      "\\begin{titlepage}",
      "\\AddToHookNext{shipout/background}{%",
      ...(picture ? [`  ${picture}%`] : []),
      "  \\put(0,-\\paperheight){\\makebox(0,0)[lb]{\\colorbox[HTML]{" + BAND + "}{\\begin{minipage}[b]{\\paperwidth}%",
      "    \\vspace{0.9in}\\leftskip=0.9in \\rightskip=0.9in plus 1fil \\parindent=0pt",
      `    ${start.replace(/\n/g, "\n    ")}`,
      `    {\\fontsize{34}{40}\\selectfont ${font ? "" : "\\rmfamily "}${title}\\par}`,
      ...(subtitle ? ["    \\vspace{12pt}", `    {\\Large ${subtitle}\\par}`] : []),
      "    \\vspace{18pt}{\\color{coveraccent}\\rule{1.4in}{0.6pt}\\par}\\vspace{12pt}",
      ...(byline ? [`    {\\small ${byline}\\par}`] : []),
      "    \\vspace{0.8in}",
      "  \\end{minipage}}}}%",
      "}",
      "\\null",
      "\\end{titlepage}",
    );
  } else {
    lines.push(
      "\\begin{titlepage}",
      start,
      "\\centering",
      "\\vspace*{\\stretch{2}}",
      `{\\fontsize{30}{36}\\selectfont ${font ? "" : "\\rmfamily "}${title}\\par}`,
      "\\vspace{1.4cm}",
      ...(author ? [`{\\large ${author}\\par}`, "\\vspace{0.5cm}"] : []),
      `{${date}\\par}`,
      "\\vspace*{\\stretch{3}}",
      "\\end{titlepage}",
    );
  }
  return lines.join("\n");
}

function block(c: Cover, meta: CoverMeta): string {
  return `${COVER_START}\n${SETTINGS}${JSON.stringify(c)}\n${coverToLatex(c, meta)}\n${COVER_END}\n`;
}

// The source with this cover written in (in place of the old one, or right after \begin{document}), or with the
// cover taken out (null). Only the cover's block changes.
export function withCover(source: string, c: Cover | null, meta: CoverMeta): string {
  if (!c) return source.replace(BLOCK, "");
  if (BLOCK.test(source)) return source.replace(BLOCK, () => block(c, meta));
  const tag = "\\begin{document}";
  const at = source.indexOf(tag);
  if (at === -1) return source;
  const after = at + tag.length;
  const nl = source.indexOf("\n", after);
  const cut = nl === -1 ? source.length : nl + 1;
  return `${source.slice(0, cut)}${nl === -1 ? "\n" : ""}${block(c, meta)}${source.slice(cut)}`;
}

