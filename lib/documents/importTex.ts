// A .tex file from somewhere else (Overleaf, your disk), turned into a locus document.
// The source is kept as it was written. The title, author and abstract are read out of it for the panels
// (and for the library, which shows them): a \title{...} in the source still wins when the paper is typeset.
// One thing is moved: an abstract in plain words goes from the source to the abstract panel, so it isn't
// printed twice and Discover can show it. An abstract with math or commands stays in the source, untouched.
import { texToPlain } from "@/lib/tex/plain";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "./defaults";
import type { TheoremDocument } from "./types";

export const TEX_MAX_BYTES = 2 * 1024 * 1024; // a paper's source is a few hundred KB at the very most

const withoutComments = (tex: string) => tex.replace(/(^|[^\\])%.*$/gm, "$1");

// The {…} argument of the first \name in `tex` (after any [optional] one), braces inside it matched.
function argumentOf(tex: string, name: string): string | null {
  const at = new RegExp(`\\\\${name}(?![a-zA-Z])\\s*(\\[[^\\]]*\\])?\\s*\\{`).exec(tex);
  if (!at) return null;
  let depth = 1;
  let i = at.index + at[0].length;
  const start = i;
  for (; i < tex.length && depth > 0; i++) {
    if (tex[i] === "\\") i++; // an escaped brace doesn't count
    else if (tex[i] === "{") depth++;
    else if (tex[i] === "}") depth--;
  }
  return depth === 0 ? tex.slice(start, i - 1) : null;
}

// One line of plain words: footnotes and line breaks out, TeX symbols as their letters.
const oneLine = (tex: string, max: number) =>
  texToPlain(
    tex
      .replace(/\\(thanks|footnote)\s*\{[^{}]*\}/g, "")
      .replace(/\\\\(\[[^\]]*\])?/g, " ")
      .replace(/\\and(?![a-zA-Z])/g, ", "),
  )
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .trim()
    .slice(0, max);

export type ImportedTex = {
  document: TheoremDocument;
  left: string[]; // what the file points at that didn't come with it: "2 images", "1 \input file"
};

export function documentFromTex(text: string, fileName: string): ImportedTex {
  let source = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const clean = withoutComments(source);
  if (!/\\begin\s*\{document\}/.test(clean)) throw new Error(`${fileName} has no \\begin{document}: it isn't a whole LaTeX paper.`);

  const fallback = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || DEFAULT_METADATA.title;
  const title = oneLine(argumentOf(clean, "title") ?? "", 200) || fallback;
  const author = oneLine(argumentOf(clean, "author") ?? "", 120) || DEFAULT_METADATA.author;

  // The abstract: moved to the panel only when it's plain words (the panel sets it as plain text).
  let abstract = "";
  const found = /\\begin\s*\{abstract\}([\s\S]*?)\\end\s*\{abstract\}/.exec(source);
  if (found) {
    const words = found[1].replace(/\s+/g, " ").trim();
    if (words && !/[\\$%&#_^{}~]/.test(words)) {
      abstract = words.slice(0, 2000);
      source = source.slice(0, found.index) + source.slice(found.index + found[0].length).replace(/^\n+/, "\n");
    }
  }

  const count = (pattern: RegExp) => (clean.match(pattern) ?? []).length;
  const images = count(/\\includegraphics(?![a-zA-Z])/g);
  const inputs = count(/\\(input|include|subfile)(?![a-zA-Z])\s*\{/g);
  const bibs = count(/\\(bibliography|addbibresource)(?![a-zA-Z])\s*\{/g);
  const left = [
    images && `${images} ${images === 1 ? "image" : "images"}`,
    inputs && `${inputs} \\input ${inputs === 1 ? "file" : "files"}`,
    bibs && `${bibs} .bib ${bibs === 1 ? "file" : "files"}`,
  ].filter((x): x is string => !!x);

  const now = Date.now();
  return {
    document: { id: crypto.randomUUID(), createdAt: now, updatedAt: now, source, metadata: { ...DEFAULT_METADATA, title, author, abstract }, design: { ...DEFAULT_DESIGN } },
    left,
  };
}

// Read the files someone picked or dropped. Each becomes a document, or a reason it couldn't.
export async function importTexFiles(files: File[]): Promise<{ imported: ImportedTex[]; problems: string[] }> {
  const imported: ImportedTex[] = [];
  const problems: string[] = [];
  for (const file of files.slice(0, 20)) {
    if (!/\.(tex|ltx|latex|txt)$/i.test(file.name)) problems.push(`${file.name} isn't a .tex file.`);
    else if (file.size > TEX_MAX_BYTES) problems.push(`${file.name} is over 2 MB.`);
    else {
      try {
        imported.push(documentFromTex(await file.text(), file.name));
      } catch (e) {
        problems.push(e instanceof Error ? e.message : `${file.name} couldn't be read.`);
      }
    }
  }
  return { imported, problems };
}
