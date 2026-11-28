// Live previews of one drawing (a molecule, a circuit): compile a tiny document whose page is just the drawing.
import { compiler } from "@/lib/compiler";
import { loadTexHelper } from "@/lib/tex/helpers";

export type DrawingPreview = { ok: true; pdfUrl: string } | { ok: false; error: string };

const cache = new Map<string, Promise<DrawingPreview>>(); // same document → same picture, no recompile

// standalone crops the page to the drawing (plus a 4pt border).
function previewDocument(preamble: string, body: string, needsSimplekv: boolean): Promise<DrawingPreview> {
  const main = `\\documentclass[border=4pt]{standalone}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}\n`;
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
      // the first real error line, without the "file:line:" prefix
      const line = result.log.split("\n").find((l) => /:\d+: /.test(l)) ?? result.error;
      return { ok: false, error: line.replace(/^.*?:\d+:\s*/, "") };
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

export const previewStructure = (code: string) => previewDocument("\\usepackage{chemfig}", `\\chemfig{${code}}`, true);
export const previewCircuit = (code: string) =>
  previewDocument("\\usepackage[american]{circuitikz}", `\\begin{circuitikz}\n${code}\n\\end{circuitikz}`, false);
