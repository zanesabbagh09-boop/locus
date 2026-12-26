// The TeX engine the site uses, run from a script: its own small server and a Chrome with no window. Used by the test
// papers (scripts/test-papers.ts) and the test world's seed (qa/world/seed.ts).
//   TEX_PROFILE=<folder> keeps the browser's profile between runs, and with it the engine (about 40 MB).
import http from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext } from "playwright";

const root = path.resolve(__dirname, "..");
export type Result = { success: boolean; error: string | null; log: string; pdf: number[] | null; engineLog: string[] };

// The page: the engine as the app loads it (lib/compiler/siglum.ts), and the same compile call.
const PAGE = `<!doctype html><meta charset="utf-8"><title>tex</title>
<script type="importmap">{"imports":{"@siglum/engine":"/nm/@siglum/engine/src/index.js","@siglum/filesystem":"/nm/@siglum/filesystem/dist/index.js","blake3-wasm/browser.js":"/blake3.js"}}</script>
<script src="/nm/xzwasm/dist/package/xzwasm.js"></script>
<script type="module">
import { SiglumCompiler, resolveRuntime } from "@siglum/engine";
const log = [];
let engine;
window.startEngine = async () => {
  const runtime = await resolveRuntime();
  engine = new SiglumCompiler({ ...runtime, workerUrl: "/siglum/worker.js", onLog: (m) => log.push(m) });
  await engine.init();
  return runtime.releaseId;
};
window.compile = async (input, again) => {
  if (!again) await engine.clearCache(); // forget the packages earlier compiles fetched: each paper as on a device that has compiled nothing else
  log.length = 0;
  const { [input.mainFile]: main, ...others } = input.files;
  for (const name in others) if (Array.isArray(others[name])) others[name] = new Uint8Array(others[name]); // (a picture, sent as numbers)
  const r = await engine.compile(main, { engine: "pdflatex", mainFile: input.mainFile, additionalFiles: others });
  return { success: r.success, error: r.error ?? null, log: r.log ?? "", pdf: r.pdf ? Array.from(r.pdf) : null, engineLog: [...log] };
};
window.ready = true;
</script>`;

// The engine's own files, from node_modules (the worker as scripts/copy-workers.mjs left it in public/).
export function serve(): Promise<{ origin: string; close: () => void }> {
  const modules = path.join(root, "node_modules");
  const types: Record<string, string> = { ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost").pathname;
    if (url === "/") return void res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
    if (url === "/blake3.js") return void res.writeHead(200, { "content-type": "text/javascript" }).end('throw new Error("off, as in the app (stubs/blake3-browser.js)");');
    const file = url === "/siglum/worker.js" ? path.join(root, "public/siglum/worker.js") : url.startsWith("/nm/") ? path.normalize(path.join(modules, url.slice(4))) : "";
    try {
      if (!file.startsWith(modules + path.sep) && url !== "/siglum/worker.js") throw new Error("not served");
      res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ origin: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => server.close() })));
}

// Chrome if it's installed, else the Chromium that `npx playwright install chromium` fetches.
export async function openBrowser(): Promise<{ context: BrowserContext; close: () => Promise<void> }> {
  const profile = process.env.TEX_PROFILE;
  let last: unknown;
  for (const channel of ["chrome", undefined]) {
    try {
      if (profile) {
        const context = await chromium.launchPersistentContext(path.resolve(profile), { channel, headless: true });
        return { context, close: () => context.close() };
      }
      const browser: Browser = await chromium.launch({ channel, headless: true });
      return { context: await browser.newContext(), close: () => browser.close() };
    } catch (err) {
      last = err;
    }
  }
  throw new Error(`no browser to run the engine in (install Chrome, or run: npx playwright install chromium)\n${String(last).split("\n")[0]}`);
}
