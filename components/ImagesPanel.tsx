"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { findGraphInSource } from "@/lib/graphs/paper"; // finds any figure by its \label{fig:<id>}
import { DEFAULT_IMAGE_SETTINGS, MAX_IMAGES, imageId, imageToLatex, settingsFromFigure, type ImageSettings } from "@/lib/images/figure";
import { deleteImage, listImages, loadImage, uploadImage, type StoredImage } from "@/lib/images/store";
import { ERROR, HINT, Heading, LABEL, PRIMARY, SLIDER, SMALL } from "@/components/panelUi";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

// One image, shown the way it will sit in the paper: the picture, its caption typed right under it,
// how wide it is, and one clear next step.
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
  const width = Math.round(settings.width * 100);
  return (
    <figure className="flex flex-col border border-rule bg-ink">
      <div className="flex h-48 items-center justify-center p-3">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview, not a page image
          <img src={url} alt={settings.caption || image.name} className="max-h-full max-w-full object-contain" />
        ) : (
          <Rose />
        )}
      </div>
      <figcaption className="flex items-baseline gap-3 border-t border-rule px-3 pt-2.5">
        <span className="shrink-0 font-mono text-[12px] text-muted">\caption</span>
        <input
          aria-label="Caption"
          maxLength={200}
          placeholder="what it shows"
          value={settings.caption}
          onChange={(e) => onSettings({ ...settings, caption: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && placed !== null && !upToDate) {
              e.preventDefault();
              onUpdate(latex); // Return updates the paper
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-paper outline-none placeholder:text-muted"
        />
      </figcaption>
      <div className="flex flex-col gap-3 px-3 pb-3 pt-3">
        <div className="flex items-baseline justify-between gap-3 font-mono text-[11.5px] text-muted">
          <span className="truncate">{image.name}</span>
          <span className="shrink-0">{Math.max(1, Math.round(image.size / 1024))} kb</span>
        </div>
        <label className="block">
          <span className={`${LABEL} flex justify-between`}>
            width
            <span className="text-muted">{width}% of the text</span>
          </span>
          <input type="range" min={20} max={100} step={5} value={width} onChange={(e) => onSettings({ ...settings, width: Number(e.target.value) / 100 })} className={SLIDER} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {placed === null ? (
            <button className={PRIMARY} onClick={() => onInsert(latex)}>
              insert into paper
            </button>
          ) : upToDate ? (
            <span className="flex items-center gap-2 px-1 font-mono text-[12.5px] text-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-hue-green" />
              in your paper
            </span>
          ) : (
            <button className={PRIMARY} onClick={() => onUpdate(latex)} title="Replaces this figure's code in your paper">
              update in paper ↻
            </button>
          )}
          <span className="ml-auto flex items-center gap-3">
            {placed !== null && (
              <button className={SMALL} onClick={onRemoveFromPaper}>
                take out of paper
              </button>
            )}
            {confirm ? (
              <>
                <button className={`${SMALL} !text-error`} onClick={onDelete}>
                  delete for good
                </button>
                <button className={SMALL} onClick={() => setConfirm(false)}>
                  keep
                </button>
              </>
            ) : (
              <button className={SMALL} onClick={() => setConfirm(true)}>
                delete
              </button>
            )}
          </span>
        </div>
      </div>
    </figure>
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
      setBusy(`uploading ${k + 1} of ${list.length}…`);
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

  const count = images?.length ?? 0;
  const needsSignIn = errors.some((e) => /sign in to use images/i.test(e)); // not a mistake: say how, kindly
  return (
    <div className="@container h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <Heading cmd="\images" note={count ? `${count} of ${MAX_IMAGES}: photos, gels, micrographs, figures from other software` : "photos, gels, micrographs, figures from other software"} />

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
          className={`flex flex-col items-center justify-center gap-2 border border-dashed px-6 text-center transition-colors ${count ? "py-6" : "py-12"} ${
            dragging ? "border-accent bg-ink" : "border-rule-strong"
          }`}
        >
          <p className="text-[16px] text-soft">
            drop images here, or{" "}
            <button type="button" disabled={!!busy} onClick={() => fileInput.current?.click()} className="font-mono text-[14px] text-accent underline-offset-4 hover:underline disabled:opacity-40">
              {"\\choose"} files
            </button>
          </p>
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
          <p className={HINT}>png or jpeg, big photos shrink to 2000 px, hidden data (like gps location) is removed, up to {MAX_IMAGES} per paper</p>
          {busy && <p className="font-mono text-[12px] text-accent">{busy}</p>}
        </div>

        {needsSignIn ? (
          <p className={HINT}>
            % images are saved to your account, so adding them needs you signed in.{" "}
            <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
              \sign-in
            </Link>
          </p>
        ) : (
          errors.map((e, i) => (
            <p key={i} className={ERROR}>
              {e}
            </p>
          ))
        )}

        {images === null ? (
          <Waiting>% loading images…</Waiting>
        ) : images.length > 0 ? (
          <div className="grid gap-4 @xl:grid-cols-2">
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
        ) : null}
      </div>
    </div>
  );
}
