import type { SiglumCompiler } from "@siglum/engine";
import type { Compiler, CompileInput, CompileResult } from "./types";
import { getEngineStatus, setEngineStatus } from "./engineStatus";

// ---------- Engine startup (happens once) ----------

// The first time on a device, the engine and the files a first paper needs come down from the engine's
// server: about 60 MB read (37 MB over the wire). The engine keeps them (the program in Cache Storage, its
// file bundles and packages in the browser's private file system, each named for the TeX Live release they
// belong to), so later visits read them from disk and start in well under a second. Everything here is about
// that first time: starting the download as early as possible (warmEngine, called as soon as someone lands on
// /create or opens a draft), fetching what the first compile will need alongside the program instead of
// after it, and counting the bytes as they arrive, so the editor can say how far along it is.
let enginePromise: Promise<SiglumCompiler> | null = null;

export function warmEngine(): Promise<SiglumCompiler> {
  if (!enginePromise) {
    enginePromise = startEngine();
    // If startup fails (e.g. offline), forget the failed attempt so the next compile (or \retry) tries again.
    enginePromise.catch(() => {
      enginePromise = null;
    });
  }
  return enginePromise;
}

// Whether this device has the engine already (forgetOldReleases writes it down once one has run here).
export function engineIsHere(): boolean {
  try {
    return localStorage.getItem("locus-tex-release") !== null;
  } catch {
    return false;
  }
}
// On a phone, or a line that's slow or paid for by the byte, 40 MB and more isn't fetched for a look: it waits for
// something to typeset (the first change, or \compile).
export function engineShouldWait(): boolean {
  if (engineIsHere()) return false;
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection;
  return !!line?.saveData || line?.type === "cellular" || /2g|3g/.test(line?.effectiveType ?? "") || window.matchMedia("(pointer: coarse)").matches;
}

async function startEngine(): Promise<SiglumCompiler> {
  if (getEngineStatus().phase !== "ready") setEngineStatus({ phase: "starting" });
  try {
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

    const plan = await planFirstCompile(engine, runtime).catch(() => null); // (no plan: the engine still fetches what it needs, just without a total)
    countDownloads(new URL(runtime.baseUrl).origin, plan?.sizes ?? new Map());
    await Promise.all([
      engine.init(), // the program, and the bundles every pdfLaTeX run needs
      // the other bundles and the packages the first paper uses, at the same time (the bundles go into the
      // HTTP cache, where the engine's worker finds them; the packages into the engine's own package cache)
      ...(plan?.prefetch ?? []).map((url) => fetch(url).then((r) => r.arrayBuffer()).catch(() => null)),
      plan?.packages.length ? engine.ctanFetcher.batchFetchPackages(plan.packages).catch(() => null) : null,
    ]);
    stopCounting();
    setEngineStatus({ phase: "ready" });
    forgetOldReleases(runtime.baseUrl);
    return engine;
  } catch (err) {
    stopCounting();
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    setEngineStatus({ phase: "failed", offline, message: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

const RELEASE = /\/releases\/(tl\d{4}-[a-f0-9]{16})(?:\/|$)/;
type Runtime = Awaited<ReturnType<typeof import("@siglum/engine").resolveRuntime>>;

// What this device still has to download before its first PDF, and how big each part is: the program (unless
// Cache Storage has it), the bundles a fresh paper needs (unless they're in the private file system), and the
// packages it pulls in (sizes unknown until they arrive). Worked out from the starter paper, which is what a
// first compile is; a paper that uses more fetches the rest when it compiles.
async function planFirstCompile(engine: SiglumCompiler, runtime: Runtime) {
  const [{ buildCompileInput }, { DEFAULT_DESIGN, DEFAULT_METADATA, STARTER_SOURCE }] = await Promise.all([import("@/lib/design/buildCompileInput"), import("@/lib/documents/defaults")]);
  const files = ((await (await fetch(runtime.manifestUrl)).json()) as { files: Record<string, { size: number }> }).files;
  const bm = engine.bundleManager;
  await bm.loadManifest();
  await bm.loadBundleDeps();
  const input = buildCompileInput(STARTER_SOURCE, DEFAULT_DESIGN, DEFAULT_METADATA);
  const { [input.mainFile]: main, ...others } = input.files;
  const source = String(main);
  const { bundles } = bm.checkPackages(source, "pdflatex");
  const { ctanPackages, additionalBundles } = bm.prescanForCtanPackages(source, "pdflatex", others, input.mainFile, bundles);
  const release = runtime.baseUrl.match(RELEASE)?.[1] ?? "";
  const kept = await keptBundles(release);
  const eager = new Set((bm as unknown as { bundleDeps?: { engines?: Record<string, { required?: string[] }> } }).bundleDeps?.engines?.pdflatex?.required ?? []);
  const missing = [...new Set([...bundles, ...additionalBundles])].filter((b) => !kept.has(b) && files[`${b}.data.gz`]);

  const sizes = new Map<string, number>();
  if (!(await caches.match(runtime.wasmUrl).catch(() => undefined))) sizes.set(runtime.wasmUrl, files["wasm/busytex.wasm"]?.size ?? 0);
  for (const b of missing) sizes.set(`${runtime.bundlesUrl}/${b}.data.gz`, files[`${b}.data.gz`].size);
  return {
    sizes,
    prefetch: missing.filter((b) => !eager.has(b)).map((b) => `${runtime.bundlesUrl}/${b}.data.gz`),
    packages: ctanPackages,
  };
}

// The bundles this release already has on this device (the engine's worker keeps them as
// bundle-cache/bundles/<release>-<name>.data in the origin's private file system).
async function keptBundles(release: string): Promise<Set<string>> {
  const kept = new Set<string>();
  try {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("bundle-cache")).getDirectoryHandle("bundles");
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) {
      if (name.startsWith(`${release}-`) && name.endsWith(".data")) kept.add(name.slice(release.length + 1, -5));
    }
  } catch {} // (nothing kept yet)
  return kept;
}

// ---------- Counting the download ----------

// While the engine starts, every response from its server to this page is read through a counter. A file
// whose size the plan knows counts toward the total from the start; any other (a package) adds its size the
// moment its headers say it (or, if they don't, as it arrives). Each address is counted once, however many
// times it's read.
let counter: { origin: string; sizes: Map<string, number>; seen: Set<string>; got: number; total: number; open: number } | null = null;
let shown = 0;
let wrapped = false;

function report() {
  if (!counter) return;
  const now = performance.now();
  const done = counter.open === 0 && counter.got >= counter.total;
  if (!done && now - shown < 100) return; // (ten times a second is plenty for one line of text)
  shown = now;
  setEngineStatus(done ? { phase: "starting" } : { phase: "downloading", got: counter.got, total: counter.total });
}

function countDownloads(origin: string, sizes: Map<string, number>) {
  let total = 0;
  sizes.forEach((n) => (total += n));
  counter = { origin, sizes, seen: new Set(), got: 0, total, open: 0 };
  if (total > 0) setEngineStatus({ phase: "downloading", got: 0, total });
  if (wrapped) return;
  wrapped = true;
  const plain = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await plain(input, init);
    const c = counter;
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!c || !res.ok || !res.body || !url.startsWith(c.origin) || c.seen.has(url)) return res;
    c.seen.add(url);
    const said = res.headers.get("content-encoding") ? 0 : Number(res.headers.get("content-length")) || 0; // (an encoded body's length isn't what's read)
    const known = c.sizes.has(url) || said > 0;
    if (!c.sizes.has(url)) c.total += said;
    c.open++;
    report();
    const counted = res.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, out) {
          c.got += chunk.byteLength;
          if (!known) c.total += chunk.byteLength;
          report();
          out.enqueue(chunk);
        },
        flush() {
          c.open--;
          report();
        },
      }),
    );
    // The same response, read through the counter. (The body is already decoded, so the headers that
    // describe the wire encoding are dropped: the engine keeps some of these in Cache Storage.)
    const headers = new Headers(res.headers);
    headers.delete("content-encoding");
    headers.delete("content-length");
    return new Response(counted, { status: res.status, statusText: res.statusText, headers });
  };
}

function stopCounting() {
  counter = null;
}

// ---------- One release at a time ----------

// Every file the engine keeps carries its TeX Live release in its name or address, so a new release never reads
// an old one's files; but nothing deletes them either. The first time a new release is running here, whatever
// the old ones left (the program in Cache Storage, bundles and manifests in the private file system) goes.
function forgetOldReleases(baseUrl: string) {
  const current = baseUrl.match(RELEASE)?.[1];
  if (!current) return;
  try {
    if (localStorage.getItem("locus-tex-release") === current) return;
  } catch {
    return;
  }
  const old = (name: string) => {
    const r = name.match(/tl\d{4}-[a-f0-9]{16}/)?.[0];
    return r !== undefined && r !== current;
  };
  const later = (work: () => void) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(work) : setTimeout(work, 2000)); // (Safari has no idle callback)
  later(async () => {
    try {
      for (const name of await caches.keys()) {
        if (!name.startsWith("siglum")) continue;
        const cache = await caches.open(name);
        for (const req of await cache.keys()) if (old(req.url)) await cache.delete(req);
      }
      type Dir = FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemHandle]> };
      const sweep = async (dir: Dir, depth: number): Promise<void> => {
        for await (const [name, handle] of dir.entries()) {
          if (old(name)) await dir.removeEntry(name, { recursive: true }).catch(() => {});
          else if (handle.kind === "directory" && depth < 4) await sweep(handle as Dir, depth + 1);
        }
      };
      await sweep((await navigator.storage.getDirectory()) as Dir, 0);
      localStorage.setItem("locus-tex-release", current);
    } catch {} // (tried again next visit)
  });
}

// ---------- Stopping ----------

// TeX can run forever (a \loop that never ends), and the engine's worker answers nothing until it's done. Stopping puts
// that worker away; the next compile starts a new one from what's on this device, in about a second.
let stopRunning: ((why: string) => void) | null = null;
export const stopCompile = () => stopRunning?.("The compile was stopped. If it never finishes, look for a \\loop or a macro that calls itself.");
const LONGEST = 115_000; // the engine gives up on an answer at 120 s, and would leave its worker running

// ---------- The compiler itself ----------

export const siglumCompiler: Compiler = {
  name: "siglum",

  async compile(input: CompileInput): Promise<CompileResult> {
    try {
      const engine = await warmEngine();

      // Split the project into "the file TeX starts from" and "everything else".
      const { [input.mainFile]: mainSource, ...otherFiles } = input.files;
      if (typeof mainSource !== "string") throw new Error("The main file must be text");

      const running = engine.compile(mainSource, {
        engine: "pdflatex",
        mainFile: input.mainFile,
        additionalFiles: otherFiles,
      });
      const stopped = new Promise<string>((resolve) => (stopRunning = resolve));
      const limit = setTimeout(() => stopRunning?.("This took more than two minutes, so it was stopped. Look for a \\loop or a macro that calls itself."), LONGEST);
      const result = await Promise.race([running, stopped]).finally(() => {
        clearTimeout(limit);
        stopRunning = null;
      });
      if (typeof result === "string") {
        running.catch(() => {});
        engine.terminate();
        enginePromise = null;
        return { ok: false, error: result, log: "" };
      }

      if (!result.success) {
        return { ok: false, error: result.error, log: result.log ?? "" };
      }
      const blob = new Blob([result.pdf], { type: "application/pdf" });
      const pdfUrl = URL.createObjectURL(blob);

      // (old links are freed by whoever asked for them: several PDFs, the paper and molecule previews, can be on screen at once)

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