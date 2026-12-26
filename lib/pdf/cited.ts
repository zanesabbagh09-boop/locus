import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { PublicationSummary } from "@/lib/publications";
import type { Spot } from "@/components/CitedMarks";

// Which numbers in a paper's text ("[7]") are papers on locus. The PDF doesn't say, but its bibliography prints each
// one's address: the number an entry starts with is the number the text cites it by.
export async function citedNumbers(doc: PDFDocumentProxy, cited: PublicationSummary[]): Promise<Map<string, PublicationSummary>> {
  const found = new Map<string, PublicationSummary>();
  if (cited.length === 0) return found;
  // (an address may be broken over lines, with or without a hyphen: both sides are read without either)
  const bare = (s: string) => s.toLowerCase().replace(/[\s-]+/g, "");
  let entry: string | null = null;
  let words = "";
  const close = () => {
    const text = bare(words);
    const paper = entry && cited.filter((p) => text.includes(`/p/${bare(p.slug)}`)).sort((a, b) => b.slug.length - a.slug.length)[0];
    if (entry && paper) found.set(entry, paper);
  };
  // (from the back: bibliographies stand at the end)
  const from = Math.max(1, doc.numPages - 11);
  for (let n = from; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    let start = true; // at the start of a line
    let line = "";
    for (const it of items as { str?: string; hasEOL?: boolean }[]) {
      if (it.str === undefined) continue;
      if (start) line = "";
      line += it.str;
      const label = /^\s*\[(\d{1,3})\]/.exec(line);
      if (label && label[1] !== entry) {
        close();
        entry = label[1];
        words = "";
      }
      words += it.str;
      start = it.hasEOL === true;
    }
  }
  close();
  return found;
}

// Where those numbers stand on a page whose text has been laid over it, in px from the page's corner.
export function citedSpots(text: HTMLElement, cited: Map<string, PublicationSummary>): Spot[] {
  if (cited.size === 0) return [];
  const nodes: { node: Text; from: number }[] = [];
  let all = "";
  const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
    nodes.push({ node, from: all.length });
    all += node.data;
  }
  const corner = text.getBoundingClientRect();
  const spots: Spot[] = [];
  for (const m of all.matchAll(/\[\s*\d{1,3}(?:\s*[,–-]\s*\d{1,3})*\s*(?:,[^\]\d][^\]]{0,40})?\]/g))
    for (const number of m[0].matchAll(/\d+/g)) {
      const paper = cited.get(number[0]);
      if (!paper) continue;
      const alone = m[0].replace(/\s/g, "") === `[${number[0]}]`; // (then its brackets are part of the link)
      const [a, b] = alone ? [m.index, m.index + m[0].length] : [m.index + number.index, m.index + number.index + number[0].length];
      const first = nodes.findLast((n) => n.from <= a);
      const last = nodes.findLast((n) => n.from < b);
      if (!first || !last) continue;
      const range = document.createRange();
      range.setStart(first.node, a - first.from);
      range.setEnd(last.node, Math.min(last.node.length, b - last.from));
      const box = range.getBoundingClientRect();
      if (box.width > 0 && box.width < corner.width / 3) spots.push({ x: box.left - corner.left, y: box.top - corner.top, w: box.width, h: box.height, paper, label: `[${number[0]}]` });
    }
  return spots;
}

// The links a PDF has of its own (a paper written with hyperref): out to the web, and from place to place inside it.
export async function ownLinks(doc: PDFDocumentProxy, page: PDFPageProxy, scale: number): Promise<Spot[]> {
  const viewport = page.getViewport({ scale });
  const spots: Spot[] = [];
  for (const link of (await page.getAnnotations()) as { subtype?: string; url?: string; dest?: string | unknown[]; rect: number[] }[]) {
    if (link.subtype !== "Link") continue;
    const [x1, y1] = viewport.convertToViewportPoint(link.rect[0], link.rect[1]);
    const [x2, y2] = viewport.convertToViewportPoint(link.rect[2], link.rect[3]);
    const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
    if (link.url && /^(https?|mailto):/i.test(link.url)) spots.push({ ...box, url: link.url });
    else if (link.dest) {
      const dest = typeof link.dest === "string" ? await doc.getDestination(link.dest) : link.dest;
      if (!dest) continue;
      const at = typeof dest[0] === "number" ? dest[0] : await doc.getPageIndex(dest[0] as Parameters<typeof doc.getPageIndex>[0]);
      const view = (await doc.getPage(at + 1)).view;
      const top = typeof dest[3] === "number" ? dest[3] : view[3];
      spots.push({ ...box, to: { page: at + 1, y: Math.min(1, Math.max(0, (view[3] - top) / (view[3] - view[1]))) } });
    }
  }
  return spots;
}
