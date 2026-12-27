// npx -y tsx scripts/draw-templates.ts: the first page of each template (lib/templates), typeset by the real TeX engine
// through the wrapper the editor uses, into public/templates/<id>.png. Run it again after changing a template.
// TEX_PROFILE=<folder> keeps the engine between runs (about 40 MB).
import { writeFileSync } from "node:fs";
import path from "node:path";
import { buildCompileInput } from "../lib/design/buildCompileInput";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "../lib/documents/defaults";
import { TEMPLATES } from "../lib/templates";
import { openBrowser, serve, type Result } from "./engine";

const SHORT_SIDE = 1360; // px: sharp at 600 wide on a screen of twice the density

async function main() {
  const { origin, close } = await serve();
  const browser = await openBrowser();
  const page = await browser.context.newPage();
  await page.goto(origin);
  await page.waitForFunction("window.ready");
  await page.evaluate("window.startEngine()");
  for (const t of TEMPLATES) {
    const input = buildCompileInput(t.source, { ...DEFAULT_DESIGN, ...t.design }, { ...DEFAULT_METADATA, title: t.title, abstract: t.abstract });
    const r = (await page.evaluate(`window.compile(${JSON.stringify(input)}, true)`)) as Result;
    if (!r.pdf) throw new Error(`${t.id}: ${r.error}\n${r.log.slice(-600)}`);
    const png = (await page.evaluate(
      `(async (bytes) => {
        const pdfjs = await import("/nm/pdfjs-dist/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/nm/pdfjs-dist/build/pdf.worker.mjs";
        const pg = await (await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise).getPage(1);
        const base = pg.getViewport({ scale: 1 });
        const v = pg.getViewport({ scale: ${SHORT_SIDE} / Math.min(base.width, base.height) });
        const c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
        await pg.render({ canvas: c, viewport: v }).promise;
        return c.toDataURL("image/png").split(",")[1];
      })(${JSON.stringify(r.pdf)})`,
    )) as string;
    const file = path.join(path.resolve(__dirname, ".."), "public/templates", `${t.id}.png`);
    writeFileSync(file, Buffer.from(png, "base64"));
    console.log(t.id, r.success ? "" : "(with errors)");
  }
  await browser.close();
  close();
}
main();
