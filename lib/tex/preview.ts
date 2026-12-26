// Live previews of one drawing (a molecule, a circuit): compile a tiny document whose page is just the drawing.
import { compiler } from "@/lib/compiler";
import { loadTexHelper } from "@/lib/tex/helpers";
import { TEXT_SYMBOLS_PREAMBLE } from "@/lib/tex/textSymbols";
import { readTexLog } from "@/lib/compiler/texErrors";

export type DrawingPreview = { ok: true; pdfUrl: string } | { ok: false; error: string };

const cache = new Map<string, Promise<DrawingPreview>>(); // same document → same picture, no recompile

type Kind = "structure" | "circuit";

// Why the drawing failed, said about the drawing, not about the package's insides.
// Shown after "chemfig can't draw this yet:" (or circuitikz), so it starts lowercase.
function explain(error: string, log: string, kind: Kind): string {
  const text = `${log}\n${error}`;
  const flat = text.replace(/\n/g, ""); // TeX wraps its log at 79 characters, even mid-word
  const key = flat.match(/I do not know the key '\/(?:[^/']+\/)*([^'/]+)'/);
  if (key) return `"${key[1].replace(/ /g, "")}" isn't a ${kind === "circuit" ? "part or option" : "bond or option"} it knows: check the spelling.`;
  if (/Giving up on this path|forget a semicolon/.test(flat)) return "a \\draw is missing its ; at the end.";
  if (/File ended while scanning|Runaway argument|Paragraph ended before/.test(text)) return kind === "structure" ? "a ( or [ is never closed." : "a [ ( or { is never closed.";
  // (the drawing is the preview's main.tex, so drop the note meant for the paper's own setup file)
  const said = (readTexLog(error, log)?.friendly ?? error)
    .replace(/ \(in locus's own setup[^)]*\)$/, "")
    .replace(/^Package \S+ Error:\s*/i, "")
    .trim();
  // Names like \CF_grab… or \pgf@x come from inside the package and mean nothing here: say what usually causes it.
  if (!said || /\\[A-Za-z]*[_@]|\\pgf|\\tikz/.test(said))
    return kind === "structure"
      ? "check that every ( and [ is closed, and that each bond has an atom at both ends."
      : "check the brackets, the coordinates, and the ; that ends each \\draw.";
  return said.charAt(0).toLowerCase() + said.slice(1);
}

// The tiny document a drawing is previewed as. standalone crops the page to the drawing (plus a 4pt border).
// Text symbols in a label (a degree sign, an ohm) come from the same fonts as in the paper, so a drawing that
// compiles there compiles here. Those lines sit in the preamble, not in a file beside it: a circuit's preview is
// compiled alone, which lets the compiler keep its preamble precompiled.
const drawingSource = (preamble: string, body: string) =>
  `\\documentclass[border=4pt]{standalone}\n${TEXT_SYMBOLS_PREAMBLE}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}\n`;
export const structureSource = (code: string) => drawingSource("\\usepackage{chemfig}", `\\chemfig{${code}}`);
export const circuitSource = (code: string) => drawingSource("\\usepackage[american]{circuitikz}", `\\begin{circuitikz}\n${code}\n\\end{circuitikz}`);

function previewDocument(main: string, needsSimplekv: boolean, kind: Kind): Promise<DrawingPreview> {
  let hit = cache.get(main);
  if (!hit) {
    hit = (async (): Promise<DrawingPreview> => {
      const files: Record<string, string> = { "main.tex": main };
      if (needsSimplekv) {
        const kv = await loadTexHelper("simplekv.tex"); // chemfig needs it; the engine's bundles don't have it
        if (kv) files["simplekv.tex"] = kv;
      }
      const result = await compiler.compile({ mainFile: "main.tex", files });
      if (result.ok) return { ok: true, pdfUrl: result.pdfUrl };
      return { ok: false, error: explain(result.error, result.log, kind) };
    })();
    if (cache.size > 40) {
      // keep it small: forget the oldest drawing, and free its PDF
      const oldest = cache.keys().next().value as string;
      cache.get(oldest)?.then((r) => {
        if (r.ok) URL.revokeObjectURL(r.pdfUrl);
      });
      cache.delete(oldest);
    }
    cache.set(main, hit);
  }
  return hit;
}

export const previewStructure = (code: string) => previewDocument(structureSource(code), true, "structure");
export const previewCircuit = (code: string) => previewDocument(circuitSource(code), false, "circuit");
