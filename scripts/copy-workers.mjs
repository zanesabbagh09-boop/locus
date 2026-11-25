// Copies browser worker files from node_modules into public/, so they always
// match the exact versions of the installed packages.
// Runs automatically after every `npm install` (the "postinstall" script in package.json).

import { copyFileSync, mkdirSync } from "node:fs";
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