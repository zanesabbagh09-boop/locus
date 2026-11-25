import type { SiglumCompiler } from "@siglum/engine";
import type { Compiler, CompileResult } from "./types";

// ---------- Engine startup (happens once) ----------

// Starting the engine is the slow part (it downloads ~17 MB the first time).
// We store the "startup in progress" promise so that every compile shares
// ONE engine instead of starting a new one each time.
let enginePromise: Promise<SiglumCompiler> | null = null;

function getEngine(): Promise<SiglumCompiler> {
  if (!enginePromise) {
    enginePromise = (async () => {
      // Load the .xz decompressor through Next.js's bundler and put it where
      // Siglum looks first (window.xzwasm). Otherwise Siglum loads it with a
      // <script> tag, which collides with Monaco's AMD loader and hangs forever.
      if (!(window as any).xzwasm?.XzReadableStream) {
        // @ts-expect-error xzwasm ships no TypeScript types
        const xz = await import("xzwasm");
        (window as any).xzwasm = xz.XzReadableStream ? xz : xz.default;
      }

      // Imported here, not at the top, so it only ever loads in the browser.
      const { SiglumCompiler, resolveRuntime } = await import("@siglum/engine");
      const runtime = await resolveRuntime();
      const engine = new SiglumCompiler({
        ...runtime,
        workerUrl: "/siglum/worker.js", // the file in public/siglum/
      });
      await engine.init();
      return engine;
    })();

    // If startup fails (e.g. offline), forget the failed attempt
    // so the next compile tries again instead of failing forever.
    enginePromise.catch(() => {
      enginePromise = null;
    });
  }
  return enginePromise;
}

// ---------- PDF memory cleanup ----------

// Each compile creates a temporary in-memory URL for the PDF.
// We free the previous one so memory doesn't pile up while editing.
let previousPdfUrl: string | null = null;

// ---------- The compiler itself ----------

export const siglumCompiler: Compiler = {
  name: "siglum",

  async compile(latex: string): Promise<CompileResult> {
    try {
      const engine = await getEngine();
      const result = await engine.compile(latex, { engine: "pdflatex" });

      if (!result.success) {
        return { ok: false, error: result.error, log: result.log ?? "" };
      }
  
      const blob = new Blob([result.pdf], { type: "application/pdf" });
      const pdfUrl = URL.createObjectURL(blob);

      if (previousPdfUrl) URL.revokeObjectURL(previousPdfUrl);
      previousPdfUrl = pdfUrl;

      // Siglum doesn't report a page count. The preview will show "?" for now;
      // the PDF.js viewer in Phase 3 will give us the real number.
      return { ok: true, pdfUrl, pages: null, log: result.log ?? "" };
    } catch (err) {
      return {
        ok: false,
        error: `The compiler crashed: ${err instanceof Error ? err.message : String(err)}`,
        log: "",
      };
    }
  },
};