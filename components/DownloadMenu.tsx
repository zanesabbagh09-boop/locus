"use client";
// \download: the paper as a PDF, its pages as pictures (as printed, or made for a phone screen), its LaTeX, or
// everything in one .zip. In the editor's top bar (a dropdown) and in its phone menu (the same list, inline).
import { useRef, useState, type CSSProperties } from "react";
import { useMenu } from "@/lib/keyboard";
import { zip } from "@/lib/documents/exportZip";
import Rose from "@/components/Rose";

type Entry = { name: string; data: Uint8Array };

// A title as a file name: kept readable (spaces, capitals, accents), without what any computer refuses in one.
export function safeTitle(title: string): string {
  return (
    title
      .normalize("NFC")
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+|\.+$/g, "")
      .slice(0, 80)
      .trim() || "untitled"
  );
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // (some browsers start the download after click returns)
}

const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
// "page 1" … "page 7"; from ten pages on, "page 01", so they also sort in order by name
const numbered = (k: number, of: number) => String(k + 1).padStart(of >= 10 ? String(of).length : 1, "0");
// A phone with a share sheet that takes files: pictures go there (straight to Photos), not to Downloads.
const sharesFiles = (files: File[]) =>
  typeof navigator !== "undefined" && !!navigator.canShare && matchMedia("(pointer: coarse)").matches && navigator.canShare({ files });

const ITEM = "min-h-10 w-full pointer-coarse:min-h-11 px-3 py-2 text-left font-mono text-[14px] text-soft transition-colors hover:bg-panel hover:text-paper disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-soft";
const BAR = "locus-bar-link gap-2 text-[16px]!"; // (its color: the wrapper's)

export default function DownloadMenu({
  title,
  pdfUrl,
  drafting,
  tex,
  everything,
  inline = false,
  onPicked,
}: {
  title: string;
  pdfUrl: string | null; // null: no PDF to give (not compiled yet, or the last compile failed)
  drafting: boolean; // graphs still finishing: nothing to give until they have
  tex: () => string;
  everything: () => Promise<Entry[]>; // the .tex, the design file, the images, the bibliography (the PDF is added here)
  inline?: boolean; // the phone menu: the list under the button, not floating
  onPicked?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useMenu(box, open, () => setOpen(false));
  const [busy, setBusy] = useState(""); // what's being made, shown on the button
  const [error, setError] = useState("");
  const [handOver, setHandOver] = useState<{ files: File[]; zipName: string } | null>(null); // pictures ready, waiting for a tap to share
  const name = safeTitle(title);

  async function pdf(): Promise<Blob> {
    if (!pdfUrl) throw new Error("Compile the paper first.");
    return (await fetch(pdfUrl)).blob();
  }

  // Several pictures: to the share sheet on a phone; otherwise one .zip (or the one picture as it is).
  // True when it's waiting for one more tap (the button that shares them).
  async function give(files: File[], zipName: string): Promise<boolean> {
    if (sharesFiles(files)) {
      try {
        await navigator.share({ files });
        return false;
      } catch (e) {
        if ((e as Error).name === "AbortError") return false; // closed the sheet
        // Making the pictures took longer than the browser lets a tap count: one more tap, then it opens.
        if ((e as Error).name === "NotAllowedError") {
          setHandOver({ files, zipName });
          return true;
        }
      }
    }
    if (files.length === 1) save(files[0], files[0].name);
    else save(zip(await Promise.all(files.map(async (f) => ({ name: f.name, data: await bytes(f) })))), zipName);
    return false;
  }

  // (In the phone menu, the menu stays open while it works, so its progress, an error, or the button that shares
  // the pictures can be seen; it closes once there's nothing more to show.)
  async function run(label: string, job: () => Promise<boolean | void>) {
    setOpen(false);
    setError("");
    setBusy(label);
    let waiting = false;
    let failed = false;
    try {
      waiting = (await job()) === true;
    } catch (e) {
      failed = true;
      setError(e instanceof Error ? e.message : "That download didn't work.");
    } finally {
      setBusy("");
    }
    if (!waiting && !failed) onPicked?.();
  }

  const pictures = (kind: "pages" | "phone") =>
    run("rendering…", async () => {
      const { pagePngs, phonePngs } = await import("@/lib/pdf/pageImages");
      const blobs = await (kind === "pages" ? pagePngs : phonePngs)(await pdf(), (done, of) => setBusy(`rendering ${done}/${of}…`));
      const files = blobs.map((b, k) => new File([b], `${name} page ${numbered(k, blobs.length)}.png`, { type: "image/png" }));
      return give(files, `${name}${kind === "phone" ? " for phones" : " pages"}.zip`);
    });

  const items: { label: string; needsPdf: boolean; act: () => void }[] = [
    { label: "PDF", needsPdf: true, act: () => run("…", async () => save(await pdf(), `${name}.pdf`)) },
    { label: "images (PNG)", needsPdf: true, act: () => pictures("pages") },
    { label: "for phones (PNG)", needsPdf: true, act: () => pictures("phone") },
    { label: "LaTeX (.tex)", needsPdf: false, act: () => run("…", async () => save(new Blob([tex()], { type: "text/plain" }), `${name}.tex`)) },
    {
      label: "everything (.zip)",
      needsPdf: true,
      act: () => run("packing…", async () => save(zip([...(await everything()), { name: `${name}.pdf`, data: await bytes(await pdf()) }]), `${name}.zip`)),
    },
  ];

  const list = (
    <div role="menu" data-menu="" className={inline ? "flex flex-col border-l border-rule pl-2" : "absolute right-0 top-full z-40 mt-1 flex w-48 flex-col border border-rule-strong bg-ink p-1.5"}>
      {items.map((it) => (
        <button key={it.label} role="menuitem" type="button" disabled={it.needsPdf && !pdfUrl} onClick={it.act} className={ITEM}>
          {it.label}
        </button>
      ))}
    </div>
  );

  if (drafting)
    return (
      <span className={`${inline ? ITEM : BAR} pointer-events-none flex items-center gap-2 !text-muted`} aria-disabled="true" title="The graphs are being finished">
        {"\\download"} <Rose label={null} /> <span className="text-[14px]">finishing graphs…</span>
      </span>
    );

  return (
    <div
      className={inline ? "flex flex-col" : "relative"}
      style={{ "--tone": "var(--field-economics)" } as CSSProperties}
      ref={box}
    >
      {handOver ? (
        <button type="button" className={inline ? ITEM : BAR} onClick={async () => {
            const h = handOver;
            setHandOver(null);
            if (!(await give(h.files, h.zipName))) onPicked?.();
          }}>
          {`save ${handOver.files.length} ${handOver.files.length === 1 ? "image" : "images"}`}
        </button>
      ) : (
        <button type="button" aria-haspopup="menu" aria-expanded={open} disabled={!!busy} onClick={() => setOpen((o) => !o)} className={`${inline ? ITEM : BAR} disabled:text-muted`}>
          {busy ? <><Rose label={null} /> {busy === "…" ? "\\download" : busy.replace(/…$/, "")}</> : "\\download"}
        </button>
      )}
      {open && list}
      {error && <span role="alert" className={`${inline ? "px-3" : "absolute right-0 top-full mt-1 w-56 border border-rule bg-ink p-2"} font-mono text-[14px] text-error`}>{error}</span>}
    </div>
  );
}
