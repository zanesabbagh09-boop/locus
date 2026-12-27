// npx -y tsx scripts/draw-gallery.ts: draws the ready-made molecules, circuits and circuit parts of \chemistry and
// \physics with the real TeX engine, into public/drawings/*.png (ink on nothing; the panel gives them the text's color).
// Run it again after changing one of those lists. Needs the network the first time (the engine, about 40 MB).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openBrowser, serve, type Result } from "./engine";
import { GALLERY } from "../lib/chem/structure";
import { CIRCUIT_GALLERY } from "../lib/physics/circuit";
import { PARTS } from "../lib/physics/parts";
import { circuitSource, structureSource } from "../lib/tex/preview";
import { drawingName } from "../lib/tex/drawingName";

const root = path.resolve(__dirname, "..");
const out = path.join(root, "public/drawings");
const simplekv = readFileSync(path.join(root, "public/tex/simplekv.tex"), "utf8");
const jobs = [
  ...GALLERY.map((g) => ({ name: g.name, files: { "main.tex": structureSource(g.code), "simplekv.tex": simplekv } })),
  ...CIRCUIT_GALLERY.map((g) => ({ name: g.name, files: { "main.tex": circuitSource(g.code) } })),
  ...PARTS.map((p) => ({ name: `part ${p.kind}`, files: { "main.tex": circuitSource(`\\draw (0,0) to[${p.kind}] (2,0);`) } })),
];

async function main() {
  mkdirSync(out, { recursive: true });
  const { origin, close } = await serve();
  const browser = await openBrowser();
  const page = await browser.context.newPage();
  await page.goto(origin);
  await page.waitForFunction("window.ready");
  await page.evaluate("window.startEngine()");
  for (const job of jobs) {
    const r = (await page.evaluate((input) => (window as unknown as { compile: (i: unknown, again: boolean) => Promise<Result> }).compile(input, true), { mainFile: "main.tex", files: job.files })) as Result;
    if (!r.pdf) throw new Error(`${job.name}: ${r.error}\n${r.log.slice(-600)}`);
    const png = (await page.evaluate(
      `(async (bytes) => {
        const pdfjs = await import("/nm/pdfjs-dist/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/nm/pdfjs-dist/build/pdf.worker.mjs";
        const pg = await (await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise).getPage(1);
        const base = pg.getViewport({ scale: 1 });
        const v = pg.getViewport({ scale: Math.min(1800 / base.width, 1000 / base.height, 14) });
        const c = document.createElement("canvas"); c.width = Math.ceil(v.width); c.height = Math.ceil(v.height);
        await pg.render({ canvas: c, viewport: v }).promise;
        const img = c.getContext("2d").getImageData(0, 0, c.width, c.height), d = img.data;
        for (let i = 0; i < d.length; i += 4) { d[i + 3] = 255 - Math.min(d[i], d[i + 1], d[i + 2]); d[i] = d[i + 1] = d[i + 2] = 0; }
        const o = document.createElement("canvas"); o.width = c.width; o.height = c.height; o.getContext("2d").putImageData(img, 0, 0);
        return o.toDataURL("image/png").split(",")[1];
      })(${JSON.stringify(r.pdf)})`,
    )) as string;
    const file = path.join(out, `${drawingName(job.name)}.png`);
    writeFileSync(file, Buffer.from(png, "base64"));
    console.log(path.relative(root, file));
  }
  await browser.close();
  close();
}
main();
