// The "contract" every compiler must follow.
// The editor only ever talks to this shape, so it never needs to know
// whether Siglum, Pressa, or a future server compiler did the work.

export type CompileResult =
  | {
      ok: true;
      pdfUrl: string; // a URL the preview <iframe> can display
      pages: number | null; // null when the compiler doesn't report a page count
      log: string; // full TeX log (useful for warnings)
    }
  | {
      ok: false;
      error: string; // short message to show the user
      log: string; // full TeX log, for debugging
    };

export interface Compiler {
  name: string; // e.g. "siglum" or "pressa"
  compile(latex: string): Promise<CompileResult>;
}