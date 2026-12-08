// SyncTeX: where each line of the source landed in the PDF, and back.
// The TeX engine writes a plain-text map while it typesets (one record per box, glue, kern and math switch,
// each tagged with the file and line it came from, and its place on the page). This reads that map for the
// editor's own file (source.tex) and answers two questions:
//   lineToPdf: this line of the source: which page, and where on it?
//   pdfToLine: this spot on a page: which line of the source?
// Places are in PDF points (1/72 inch) from the page's top-left corner, like pdf.js's viewport at scale 1.

type Mark = { page: number; line: number; x: number; y: number; w: number; h: number; d: number; box: boolean };
export type SyncMap = { marks: Mark[] };
export type PdfSpot = { page: number; x: number; y: number };

const SP_PER_BP = 65536 * (72.27 / 72); // TeX's scaled points in one PDF point

export function parseSyncTex(text: string, file = "source.tex"): SyncMap | null {
  let tag: string | null = null;
  let unit = 1;
  let mag = 1000;
  let xOffset = 0;
  let yOffset = 0;
  let page = 0;
  const marks: Mark[] = [];
  for (const row of text.split("\n")) {
    const c = row[0];
    if (c === "I" && row.startsWith("Input:")) {
      const m = /^Input:(\d+):(.*)$/.exec(row);
      if (m && (m[2] === file || m[2].endsWith(`/${file}`))) tag = m[1];
    } else if (c === "U" && row.startsWith("Unit:")) unit = Number(row.slice(5)) || 1;
    else if (c === "M" && row.startsWith("Magnification:")) mag = Number(row.slice(14)) || 1000;
    else if (c === "X" && row.startsWith("X Offset:")) xOffset = Number(row.slice(9)) || 0;
    else if (c === "Y" && row.startsWith("Y Offset:")) yOffset = Number(row.slice(9)) || 0;
    else if (c === "{") page = Number(row.slice(1)) || page + 1;
    else if (tag !== null && page > 0 && (c === "[" || c === "(" || c === "h" || c === "v" || c === "x" || c === "k" || c === "g" || c === "$")) {
      // <kind><tag>,<line>[,<column>]:<h>,<v>[:<W>,<H>,<D>]
      const m = /^.(\d+),(\d+)(?:,-?\d+)?:(-?\d+),(-?\d+)(?::(-?\d+)(?:,(-?\d+),(-?\d+))?)?/.exec(row);
      if (!m || m[1] !== tag) continue;
      const line = Number(m[2]);
      if (line <= 0) continue;
      const bp = (sp: number) => (sp * unit * (mag / 1000)) / SP_PER_BP;
      const box = c === "[" || c === "(" || c === "h" || c === "v";
      marks.push({
        page,
        line,
        x: bp(Number(m[3])) + xOffset / SP_PER_BP,
        y: bp(Number(m[4])) + yOffset / SP_PER_BP,
        w: m[5] ? bp(Number(m[5])) : 0,
        h: box && m[6] ? bp(Number(m[6])) : 0,
        d: box && m[7] ? bp(Number(m[7])) : 0,
        box,
      });
    }
  }
  return marks.length ? { marks } : null;
}

// Where a line of the source is in the PDF: its first piece (the highest one on the earliest page), at its baseline.
// A line that set nothing itself (a blank line, a command) goes to the nearest line after it that did, or before.
export function lineToPdf(map: SyncMap, line: number): PdfSpot | null {
  let best: Mark | null = null;
  let gap = Infinity;
  for (const m of map.marks) {
    if (m.box && m.h + m.d > 60) continue; // a box as tall as a whole block says little about where
    const g = m.line === line ? 0 : m.line > line ? m.line - line : (line - m.line) * 1.5 + 0.5; // a little further on beats a little before
    if (g < gap || (g === gap && best && (m.page < best.page || (m.page === best.page && (m.y < best.y - 0.5 || (Math.abs(m.y - best.y) <= 0.5 && m.x < best.x)))))) {
      gap = g;
      best = m;
    }
  }
  return best && gap <= 40 ? { page: best.page, x: best.x, y: best.y } : null; // y: the baseline of that piece
}

// How far down the paper a line of the source reaches: the lowest piece it set, on the last page it set
// anything on (\maketitle's line reaches to the bottom of the title block). Null for a line that set nothing.
// \replay uncovers the paper down to here when the line has been typed.
export function lineExtent(map: SyncMap, line: number): PdfSpot | null {
  let best: PdfSpot | null = null;
  for (const m of map.marks) {
    if (m.line !== line) continue;
    const y = m.y + m.d;
    if (!best || m.page > best.page || (m.page === best.page && y > best.y)) best = { page: m.page, x: m.x, y };
  }
  return best;
}

// Which line of the source set the thing at this spot: the nearest piece on the page, where being on the
// same text line (close in height) matters more than being close along it.
export function pdfToLine(map: SyncMap, spot: PdfSpot): number | null {
  let best: Mark | null = null;
  let score = Infinity;
  for (const m of map.marks) {
    if (m.page !== spot.page) continue;
    if (m.box && m.h + m.d > 60) continue;
    const top = m.y - (m.box ? m.h : 9); // a glue or kern has no height: take a line of text above its baseline
    const bottom = m.y + (m.box ? m.d : 3);
    const dy = spot.y < top ? top - spot.y : spot.y > bottom ? spot.y - bottom : 0;
    const right = m.x + m.w;
    const dx = spot.x < m.x ? m.x - spot.x : spot.x > right ? spot.x - right : 0;
    const s = dy * 6 + dx + (m.box ? 4 : 0); // a leaf beats the box around it
    if (s < score) {
      score = s;
      best = m;
    }
  }
  return best && score < 400 ? best.line : null;
}
