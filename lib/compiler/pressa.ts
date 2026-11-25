import type { Compiler, CompileResult } from "./types";

// Your original Pressa compile code, moved out of the editor.
// Kept as a fallback only: all users share one server quota
// (50 compiles/month on the free plan).

export const pressaCompiler: Compiler = {
  name: "pressa",

  async compile(latex: string): Promise<CompileResult> {
    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ latex }),
      });

      const result = await response.json();

      if (!response.ok) {
        return {
          ok: false,
          error: result.message || result.error || "Compilation failed.",
          log: result.log || "",
        };
      }

      if (!result.pdfUrl) {
        return { ok: false, error: "The compiler did not return a PDF URL.", log: "" };
      }

      return {
        ok: true,
        pdfUrl: `/api/pdf?url=${encodeURIComponent(result.pdfUrl)}`,
        pages: result.pages ?? null,
        log: result.log || "",
      };
    } catch {
      return { ok: false, error: "Could not connect to the compilation service.", log: "" };
    }
  },
};
