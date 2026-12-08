// A paper's source from arXiv, made into one .tex file. (Server only: it uses Node's zlib.)
// arXiv hands the source over as one gzipped .tex file, or as a gzipped tar of several. A locus document is
// one file, so the pieces are put together: \input and \include files go in where they're asked for, and
// the bibliography arXiv already made (.bbl) goes in where \bibliography was. Images can't come along.
import { gunzipSync } from "node:zlib";

export const ARXIV_MAX_DOWNLOAD = 30 * 1024 * 1024; // some sources carry big figures; the text is all that's kept
const MAX_TEX = 2 * 1024 * 1024; // the same limit as a .tex file brought in by hand

// "2301.01234", "2301.01234v2", "math/0301001", or any arXiv link with one of those in it.
export function arxivId(text: string): string | null {
  const t = text.trim();
  const modern = /(?:^|[^\d.])(\d{4}\.\d{4,5})(v\d{1,3})?(?![\d])/.exec(t);
  if (modern) return modern[1] + (modern[2] ?? "");
  const old = /(?:^|[/:\s])([a-z][a-z-]{1,20}(?:\.[A-Z]{2})?\/\d{7})(v\d{1,3})?(?![\d])/.exec(t);
  return old ? old[1] + (old[2] ?? "") : null;
}

type Files = Map<string, Uint8Array>;

const text = (bytes: Uint8Array) => new TextDecoder("utf-8").decode(bytes);
const field = (block: Uint8Array, from: number, length: number) => {
  let end = from;
  while (end < from + length && block[end] !== 0) end++;
  return text(block.subarray(from, end));
};

// The files in a tar archive (regular files only; names kept as written, "./" dropped).
function untar(bytes: Uint8Array): Files | null {
  if (bytes.length < 512 || field(bytes, 257, 5) !== "ustar") {
    // (old tars have no "ustar": believe it's a tar if the first header's size field is octal digits)
    if (bytes.length < 512 || !/^[0-7 ]{6,11}$/.test(field(bytes, 124, 12).trim() || "x")) return null;
  }
  const files: Files = new Map();
  let at = 0;
  let longName: string | null = null;
  while (at + 512 <= bytes.length) {
    const head = bytes.subarray(at, at + 512);
    if (head.every((b) => b === 0)) break;
    const size = parseInt(field(head, 124, 12).trim() || "0", 8);
    if (!Number.isFinite(size) || size < 0) return files.size ? files : null;
    const type = String.fromCharCode(head[156] || 48);
    const prefix = field(head, 345, 155);
    const name = longName ?? (prefix ? `${prefix}/` : "") + field(head, 0, 100);
    const body = bytes.subarray(at + 512, at + 512 + size);
    longName = null;
    if (type === "L") longName = text(body).replace(/\0+$/, ""); // GNU: the next file's long name
    else if ((type === "0" || type === "\0") && size > 0 && files.size < 2000) files.set(name.replace(/^\.\//, ""), body);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

const noComments = (tex: string) => tex.replace(/(^|[^\\])%.*$/gm, "$1");

export type ArxivSource = { tex: string; name: string };

// What arXiv sent, as one .tex. Throws (with words for the person who asked) when it can't be done.
export function oneTexFile(download: Uint8Array, id: string): ArxivSource {
  let bytes = download;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    try {
      bytes = gunzipSync(bytes, { maxOutputLength: 80 * 1024 * 1024 });
    } catch {
      throw new Error("arXiv's source for this paper couldn't be unpacked.");
    }
  }
  if (text(bytes.subarray(0, 5)) === "%PDF-") throw new Error("This paper is on arXiv as a PDF only: there's no LaTeX source to import.");
  const files = untar(bytes);
  if (!files) {
    const tex = text(bytes);
    if (!/\\begin\s*\{document\}/.test(tex)) throw new Error("arXiv's source for this paper isn't LaTeX.");
    return { tex: tex.slice(0, MAX_TEX), name: `arxiv-${id.replace("/", "-")}.tex` };
  }

  const read = new Map<string, string>(); // name → text, for the files that are text
  for (const [name, body] of files) if (/\.(tex|ltx|bbl|sty|cls|def|txt)$/i.test(name) && body.length <= MAX_TEX) read.set(name, text(body));
  // the paper itself: the file with \documentclass and \begin{document} (the one named like a main file, then the longest)
  const mains = [...read].filter(([name, tex]) => /\.(tex|ltx)$/i.test(name) && /\\documentclass/.test(noComments(tex)) && /\\begin\s*\{document\}/.test(noComments(tex)));
  if (mains.length === 0) throw new Error("No LaTeX paper was found in arXiv's source for this one (it may be plain TeX, or a PDF).");
  mains.sort((a, b) => Number(/(^|\/)(main|ms|paper|article)\.tex$/i.test(b[0])) - Number(/(^|\/)(main|ms|paper|article)\.tex$/i.test(a[0])) || b[1].length - a[1].length);
  const [mainName, mainTex] = mains[0];
  const folder = mainName.includes("/") ? mainName.slice(0, mainName.lastIndexOf("/") + 1) : "";

  const find = (asked: string, endings: string[]) => {
    const want = asked.trim().replace(/^\.\//, "");
    for (const base of [folder + want, want]) for (const end of endings) if (read.has(base + end)) return read.get(base + end)!;
    return null;
  };
  // \input{sections/intro} → that file's text, and whatever it inputs in turn
  const withInputs = (tex: string, depth: number): string =>
    tex.replace(/^([^%\n]*?)\\(input|include|subfile)(?![a-zA-Z])\s*\{([^{}]+)\}/gm, (whole, before: string, how: string, asked: string) => {
      const found = depth < 6 ? find(asked, ["", ".tex", ".ltx"]) : null;
      if (found === null) return whole;
      let inner = found;
      if (how === "subfile") inner = /\\begin\s*\{document\}([\s\S]*?)\\end\s*\{document\}/.exec(inner)?.[1] ?? inner;
      return `${before}${how === "include" ? "\\clearpage\n" : ""}% --- ${asked.trim()} ---\n${withInputs(inner, depth + 1)}\n% --- end of ${asked.trim()} ---\n`;
    });
  let tex = withInputs(mainTex, 0);
  // the bibliography as arXiv made it (.bbl), in place of \bibliography{…}
  const bbl = find(mainName.slice(folder.length).replace(/\.[^.]+$/, ""), [".bbl"]) ?? [...read].find(([name]) => /\.bbl$/i.test(name))?.[1] ?? null;
  if (bbl && /\\begin\s*\{thebibliography\}/.test(bbl)) {
    let placed = false;
    tex = tex.replace(/^([^%\n]*?)\\(bibliography|printbibliography)(?![a-zA-Z])\s*(\[[^\]]*\])?(\{[^{}]*\})?/gm, (whole, before: string) => {
      if (placed) return before;
      placed = true;
      return `${before}${bbl.trim()}`;
    });
    if (placed) tex = tex.replace(/^[^%\n]*?\\(bibliographystyle|addbibresource)(?![a-zA-Z])\s*\{[^{}]*\}.*$/gm, "");
  }
  if (tex.length > MAX_TEX) throw new Error("This paper's source is over 2 MB of LaTeX: too long to import.");
  return { tex, name: `arxiv-${id.replace("/", "-")}.tex` };
}
