// Copies browser worker files from node_modules into public/, so they always
// match the exact versions of the installed packages.
// Runs automatically after every `npm install` (the "postinstall" script in package.json).

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const files = [
  // [copy from, copy to]
  ["node_modules/@siglum/engine/src/worker.js", "public/siglum/worker.js"],
  ["node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdfjs/pdf.worker.min.mjs"],
];

for (const [from, to] of files) {
  mkdirSync(dirname(to), { recursive: true }); // create the folder if it's missing
  copyFileSync(from, to);
  console.log(`[copy-workers] ${from} -> ${to}`);
}

// BibTeX ends with 1 when it only had something to say (a \cite it doesn't know, an entry without a year) and made the
// bibliography all the same. The engine takes that for a failure and stops the paper; LaTeX prints [?] and goes on.
{
  const worker = "public/siglum/worker.js";
  const strict = "if (bib.exit_code !== 0) {";
  const code = readFileSync(worker, "utf8");
  if (code.split(strict).length !== 2) throw new Error("[copy-workers] the engine's BibTeX check has changed: look at it again");
  writeFileSync(worker, code.replace(strict, "if (bib.exit_code > 1) {"));
}
