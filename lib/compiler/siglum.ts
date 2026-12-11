import type { SiglumCompiler } from "@siglum/engine";
import type { Compiler, CompileInput, CompileResult } from "./types";

// ---------- Engine startup (happens once) ----------

// Starting the engine is the slow part (it downloads ~17 MB the first time).
// We store the "startup in progress" promise so every compile shares ONE engine.
let enginePromise: Promise<SiglumCompiler> | null = null;

function getEngine(): Promise<SiglumCompiler> {
  if (!enginePromise) {
    enginePromise = (async () => {
      // Load the .xz decompressor through Next.js's bundler and put it where
      // Siglum looks first (window.xzwasm). Otherwise Siglum loads it with a
      // <script> tag, which collides with Monaco's AMD loader and hangs forever.
      const w = window as Window & { xzwasm?: { XzReadableStream?: unknown } };
      if (!w.xzwasm?.XzReadableStream) {
        // @ts-expect-error xzwasm ships no TypeScript types
        const xz = await import("xzwasm");
        w.xzwasm = xz.XzReadableStream ? xz : xz.default;
      }

      // Imported here, not at the top, so it only ever loads in the browser.
      const { SiglumCompiler, resolveRuntime } = await import("@siglum/engine");
      const runtime = await resolveRuntime();
      // localStorage["locus-debug-tex"] = "1" prints the engine's own log (fetches, retries, timings) to the console.
      let debug = false;
      try {
        debug = localStorage.getItem("locus-debug-tex") === "1";
      } catch {}
      const engine = new SiglumCompiler({
        ...runtime,
        workerUrl: "/siglum/worker.js", // copied into public/ by scripts/copy-workers.mjs
        ...(debug ? { onLog: (msg: string) => console.debug(`[tex ${(performance.now() / 1000).toFixed(2)}s]`, msg) } : {}),
      });
      await engine.init();
      return engine;
    })();

    // If startup fails (e.g. offline), forget the failed attempt so the next compile retries.
    enginePromise.catch(() => {
      enginePromise = null;
    });
  }
  return enginePromise;
}

// ---------- PDF memory cleanup ----------

let previousPdfUrl: string | null = null;

// ---------- The compiler itself ----------

export const siglumCompiler: Compiler = {
  name: "siglum",

  async compile(input: CompileInput): Promise<CompileResult> {
    try {
      const engine = await getEngine();

      // Split the project into "the file TeX starts from" and "everything else".
      const { [input.mainFile]: mainSource, ...otherFiles } = input.files;
      if (typeof mainSource !== "string") throw new Error("The main file must be text");

      const result = await engine.compile(mainSource, {
        engine: "pdflatex",
        mainFile: input.mainFile,
        additionalFiles: otherFiles,
      });

      if (!result.success) {
        return { ok: false, error: result.error, log: result.log ?? "" };
      }
      const blob = new Blob([result.pdf], { type: "application/pdf" });
      const pdfUrl = URL.createObjectURL(blob);

      // Old links are freed by whoever asked for them: several PDFs (the paper, molecule previews) can be on screen at once.
      previousPdfUrl = pdfUrl;

      return { ok: true, pdfUrl, pages: null, log: result.log ?? "", synctex: result.syncTexData ?? null };
    } catch (err) {
      return {
        ok: false,
        error: `The compiler crashed: ${err instanceof Error ? err.message : String(err)}`,
        log: "",
      };
    }
  },
};