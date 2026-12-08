// What the editor hands to a compiler: a small "project" of files.
export type CompileInput = {
  mainFile: string; // the file TeX starts from, e.g. "main.tex"
  files: Record<string, string | Uint8Array>; // every file in the project, keyed by name (including mainFile); images are bytes
};

// The "contract" every compiler must follow.
export type CompileResult =
  | {
      ok: true;
      pdfUrl: string; // a URL the preview can display
      pages: number | null; // null when the compiler doesn't report a page count
      log: string; // full TeX log (useful for warnings)
      synctex?: string | null; // SyncTeX's map between the source's lines and places in the PDF, when the compiler makes one
    }
  | {
      ok: false;
      error: string; // short message to show the user
      log: string; // full TeX log, for debugging
    };

export interface Compiler {
  name: string;
  compile(input: CompileInput): Promise<CompileResult>;
}