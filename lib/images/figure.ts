// An uploaded picture placed in the paper as a figure:
//   \begin{figure}[h] \centering \includegraphics[width=0.8\linewidth]{i3kd92x.jpg} \caption{…} \label{fig:i3kd92x} \end{figure}
// The \label uses the same fig:<id> pattern as graphs, so finding / updating / removing it reuses lib/graphs/paper.ts.

export const GRAPHICX_PREAMBLE = "\\usepackage{graphicx}";
export const HAS_GRAPHICX = /\\usepackage(\[[^\]]*\])?\{[^}]*graphicx/;
export const IMAGE_FILE = /^i[a-z0-9]{6}\.(png|jpg)$/; // the only names we give uploads
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // same as the bucket's limit
export const MAX_IMAGES = 20; // per paper
export const MAX_SIDE = 2000; // pixels: big photos are shrunk to this

export type ImageSettings = { caption: string; width: number }; // width: fraction of the line width, 0.2–1
export const DEFAULT_IMAGE_SETTINGS: ImageSettings = { caption: "", width: 0.8 };

export const imageId = (file: string) => file.replace(/\.(png|jpg)$/, "");
export const newImageName = (ext: "png" | "jpg") => `i${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}.${ext}`;

const escapeText = (s: string) => s.replace(/([&%#])/g, "\\$1"); // characters that break LaTeX in plain text
const clampWidth = (w: number) => Math.min(1, Math.max(0.2, Math.round(w * 100) / 100));

export function imageToLatex(file: string, s: ImageSettings): string {
  const lines = ["\\begin{figure}[!htbp]", "  \\centering", `  \\includegraphics[width=${clampWidth(s.width)}\\linewidth]{${file}}`];
  if (s.caption.trim()) lines.push(`  \\caption{${escapeText(s.caption.trim())}}`);
  lines.push(`  \\label{fig:${imageId(file)}}`, "\\end{figure}");
  return lines.join("\n");
}

// Read the caption and width back out of a figure already in the paper (so the panel shows them after a reload).
export function settingsFromFigure(code: string): ImageSettings {
  const w = /width=([\d.]+)\\linewidth/.exec(code);
  let caption = "";
  const at = code.indexOf("\\caption{");
  if (at !== -1) {
    let depth = 0;
    let j = at + 8; // the "{"
    for (; j < code.length; j++) {
      if (code[j] === "{") depth++;
      else if (code[j] === "}" && --depth === 0) break;
    }
    caption = code.slice(at + 9, j).replace(/\\([&%#])/g, "$1");
  }
  return { caption, width: w ? clampWidth(Number(w[1])) : DEFAULT_IMAGE_SETTINGS.width };
}

// Every uploaded image the paper uses, so the compiler can be handed exactly those files.
export function referencedImages(source: string): string[] {
  const names = new Set<string>();
  for (const m of source.matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) {
    const name = m[1].trim();
    if (IMAGE_FILE.test(name)) names.add(name);
  }
  return [...names].slice(0, MAX_IMAGES);
}
