"use client";

import { useEffect, useRef, useState } from "react";
import { findGraphInSource } from "@/lib/graphs/paper"; // finds any figure by its \label{fig:<id>}
import { DEFAULT_IMAGE_SETTINGS, MAX_IMAGES, imageId, imageToLatex, settingsFromFigure, type ImageSettings } from "@/lib/images/figure";
import { deleteImage, listImages, loadImage, uploadImage, type StoredImage } from "@/lib/images/store";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 text-sm text-paper outline-none focus:border-paper/60";
const BUTTON =
  "border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-accent";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ERROR = "text-xs text-[#F687B3]";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

function ImageCard({
  image,
  url,
  settings,
  onSettings,
  placed,
  onInsert,
  onUpdate,
  onRemoveFromPaper,
  onDelete,
}: {
  image: StoredImage;
  url: string | undefined;
  settings: ImageSettings;
  onSettings: (s: ImageSettings) => void;
  placed: string | null; // this image's figure code in the paper, or null if it isn't there
  onInsert: (latex: string) => void;
  onUpdate: (latex: string) => void;
  onRemoveFromPaper: () => void;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const latex = imageToLatex(image.name, settings);
  const upToDate = placed !== null && placed === latex;
  return (
    <div className="flex flex-col gap-3 border border-paper/15 p-4">
      <div className="flex h-44 items-center justify-center bg-paper/5">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview, not a page image
          <img src={url} alt={settings.caption || image.name} className="max-h-44 max-w-full object-contain" />
        ) : (
          <span className="text-xs uppercase text-paper/40">Loading…</span>
        )}
      </div>
      <div className="flex justify-between text-[10px] uppercase text-paper/40">
        <span className="font-mono normal-case">{image.name}</span>
        <span>{Math.max(1, Math.round(image.size / 1024))} KB</span>
      </div>
      <label className="block">
        <span className={LABEL}>Caption</span>
        <input
          className={INPUT}
          maxLength={200}
          placeholder="Western blot of …"
          value={settings.caption}
          onChange={(e) => onSettings({ ...settings, caption: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && placed !== null && !upToDate) {
              e.preventDefault();
              onUpdate(latex); // Return updates the paper
            }
          }}
        />
      </label>
      <label className="block">
        <span className={`${LABEL} flex justify-between`}>
          Width
          <span className="font-mono text-paper/70">{Math.round(settings.width * 100)}% of the text width</span>
        </span>
        <input
          type="range"
          min={20}
          max={100}
          step={5}
          value={Math.round(settings.width * 100)}
          onChange={(e) => onSettings({ ...settings, width: Number(e.target.value) / 100 })}
          className="w-full accent-[#F9F21F]"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {placed === null ? (
          <button className={PRIMARY} onClick={() => onInsert(latex)}>
            Insert into LaTeX →
          </button>
        ) : upToDate ? (
          <span className="border border-paper/30 px-3 py-2 text-xs uppercase text-paper/70">✓ In paper</span>
        ) : (
          <button className={PRIMARY} onClick={() => onUpdate(latex)}>
            Update in paper ↻
          </button>
        )}
        {placed !== null && (
          <button className={BUTTON} onClick={onRemoveFromPaper}>
            Remove from paper
          </button>
        )}
        <span className="ml-auto flex gap-3">
          {confirm ? (
            <>
              <button className={SMALL} onClick={onDelete}>
                Delete image
              </button>
              <button className={SMALL} onClick={() => setConfirm(false)}>
                Keep
              </button>
            </>
          ) : (
            <button className={SMALL} onClick={() => setConfirm(true)}>
              Delete
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

export default function ImagesPanel({
  documentId,
  source,
  onInsert,
  onUpdateInPaper,
  onRemoveFromPaper,
}: {
  documentId: string;
  source: string; // the paper's LaTeX, to know which images are in it
  onInsert: (latex: string) => void;
  onUpdateInPaper: (id: string, latex: string) => void;
  onRemoveFromPaper: (id: string) => void;
}) {
  const [images, setImages] = useState<StoredImage[] | null>(null); // null = still loading
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<Record<string, ImageSettings>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    listImages(documentId)
      .then((list) => alive && setImages(list))
      .catch((e) => {
        if (!alive) return;
        setImages([]);
        setErrors([messageOf(e)]);
      });
    return () => {
      alive = false;
    };
  }, [documentId]);

  // Thumbnails (loadImage remembers each download, so asking again is free).
  useEffect(() => {
    for (const img of images ?? []) {
      loadImage(documentId, img.name)
        .then((l) => setUrls((u) => (u[img.name] === l.url ? u : { ...u, [img.name]: l.url })))
        .catch(() => {});
    }
  }, [images, documentId]);

  const placedCode = (name: string) => {
    const p = findGraphInSource(source, imageId(name));
    return p ? source.slice(p.start, p.end) : null;
  };
  // Settings you've changed here; otherwise what the paper says; otherwise the defaults.
  const settingsFor = (name: string) => {
    if (settings[name]) return settings[name];
    const code = placedCode(name);
    return code ? settingsFromFigure(code) : DEFAULT_IMAGE_SETTINGS;
  };

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).slice(0, MAX_IMAGES);
    const problems: string[] = [];
    for (let k = 0; k < list.length; k++) {
      setBusy(`Uploading ${k + 1} of ${list.length}…`);
      try {
        const img = await uploadImage(documentId, list[k]);
        setImages((old) => [...(old ?? []), img]);
      } catch (e) {
        problems.push(`${list[k].name}: ${messageOf(e)}`);
      }
    }
    setBusy("");
    setErrors(problems);
  }

  async function remove(name: string) {
    onRemoveFromPaper(imageId(name)); // deleting an image also takes it out of the paper
    try {
      await deleteImage(documentId, name);
      setImages((old) => (old ?? []).filter((i) => i.name !== name));
    } catch (e) {
      setErrors([`${name}: ${messageOf(e)}`]);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!busy) upload(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center gap-3 border border-dashed px-6 py-10 text-center transition-colors ${dragging ? "border-accent bg-accent/5" : "border-paper/30"}`}
        >
          <p className="text-sm uppercase text-paper/80">Drop images here</p>
          <button className={BUTTON} disabled={!!busy} onClick={() => fileInput.current?.click()}>
            Choose files
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) upload(e.target.files);
              e.target.value = ""; // so choosing the same file again still works
            }}
          />
          <p className="max-w-md text-xs leading-5 text-paper/40">
            PNG or JPEG work best. Big photos are shrunk to 2000 px, and hidden data like GPS location is removed. Up to {MAX_IMAGES} per paper.
          </p>
          {busy && <p className="text-xs uppercase text-accent">{busy}</p>}
        </div>

        {errors.map((e, i) => (
          <p key={i} className={ERROR}>
            {e}
          </p>
        ))}

        {images === null ? (
          <p className="text-xs uppercase text-paper/40">Loading images…</p>
        ) : images.length === 0 ? (
          <p className="text-sm text-paper/50">No images yet. Drop a photo, a gel, a micrograph, or a figure made in other software.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {images.map((img) => (
              <ImageCard
                key={img.name}
                image={img}
                url={urls[img.name]}
                settings={settingsFor(img.name)}
                onSettings={(s) => setSettings((old) => ({ ...old, [img.name]: s }))}
                placed={placedCode(img.name)}
                onInsert={onInsert}
                onUpdate={(latex) => onUpdateInPaper(imageId(img.name), latex)}
                onRemoveFromPaper={() => onRemoveFromPaper(imageId(img.name))}
                onDelete={() => remove(img.name)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
