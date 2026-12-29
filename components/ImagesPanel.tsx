"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ERROR, Foot, HINT, More, Panel, Preview, Range, Remove, Section, TextBox } from "@/components/panel";
import Rose from "@/components/Rose";
import { findGraphInSource } from "@/lib/graphs/paper"; // finds any figure by its \label{fig:<id>}
import { DEFAULT_IMAGE_SETTINGS, MAX_IMAGES, imageId, imageToLatex, settingsFromFigure, type ImageSettings } from "@/lib/images/figure";
import { deleteImage, listImages, loadImage, uploadImage, type StoredImage } from "@/lib/images/store";
import { insertSpot, spotNote } from "@/lib/latex/insertSpot";
import { whatWentWrong } from "@/lib/wrong";

const messageOf = (e: unknown) => whatWentWrong(e, "Something went wrong");

// \images: drop a picture, pick it in the grid, say what it shows and how wide it is, put it in.
export default function ImagesPanel({
  documentId,
  source,
  cursor,
  onInsert,
  onUpdateInPaper,
  onRemoveFromPaper,
}: {
  documentId: string;
  source: string; // the paper's LaTeX, to know which images are in it
  cursor: number | null; // where in it you were writing
  onInsert: (latex: string) => void;
  onUpdateInPaper: (id: string, latex: string) => void;
  onRemoveFromPaper: (id: string) => void;
}) {
  const [images, setImages] = useState<StoredImage[] | null>(null); // null = still loading
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<Record<string, ImageSettings>>({});
  const [picked, setPicked] = useState<string | null>(null);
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

  const placeOf = (name: string) => findGraphInSource(source, imageId(name));
  // Settings you've changed here; otherwise what the paper says; otherwise the defaults.
  const settingsFor = (name: string) => {
    if (settings[name]) return settings[name];
    const p = placeOf(name);
    return p ? settingsFromFigure(source.slice(p.start, p.end)) : DEFAULT_IMAGE_SETTINGS;
  };

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).slice(0, MAX_IMAGES);
    const problems: string[] = [];
    for (let k = 0; k < list.length; k++) {
      setBusy(list.length > 1 ? `uploading ${k + 1} of ${list.length}` : "uploading");
      try {
        const img = await uploadImage(documentId, list[k]);
        setImages((old) => [...(old ?? []), img]);
        setPicked(img.name);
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

  const list = images ?? [];
  // The one you clicked or just added; else the newest that isn't in the paper yet.
  const image = list.find((i) => i.name === picked) ?? list.findLast((i) => !placeOf(i.name)) ?? list.at(-1) ?? null;
  const its = image ? settingsFor(image.name) : DEFAULT_IMAGE_SETTINGS;
  const change = (patch: Partial<ImageSettings>) => image && setSettings((old) => ({ ...old, [image.name]: { ...its, ...patch } }));
  const place = image ? placeOf(image.name) : null;
  const latex = image ? imageToLatex(image.name, its) : "";
  const same = place !== null && source.slice(place.start, place.end) === latex;
  const press = () => {
    if (!image || same || busy) return;
    if (place) onUpdateInPaper(imageId(image.name), latex);
    else onInsert(latex);
  };
  const width = Math.round(its.width * 100);
  const needsSignIn = errors.some((e) => /sign in to use images/i.test(e)); // not a mistake: say how, kindly
  const full = list.length >= MAX_IMAGES;

  return (
    <Panel
      title="add a picture"
      cmd="\images"
      onEnter={press}
      foot={
        <Foot
          action={place ? "\\update" : "\\insert"}
          disabled={!image || same || !!busy}
          onPress={press}
          note={!image ? "% add a picture first" : place ? `% ${same ? "is" : "stays"} at line ${source.slice(0, place.start).split("\n").length}` : spotNote(insertSpot(source, cursor))}
        >
          {image && place && <Remove key={image.name} what="take it out" onRemove={() => onRemoveFromPaper(imageId(image.name))} />}
        </Foot>
      }
    >
      <div>
        <button
          type="button"
          disabled={!!busy || full}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!busy && !full) upload(e.dataTransfer.files);
          }}
          className={`flex w-full flex-col items-center justify-center gap-1.5 border border-dashed px-6 text-center transition-colors hover:border-accent ${list.length ? "py-6" : "py-14"} ${dragging ? "border-accent bg-ink" : "border-rule-strong"}`}
        >
          <span className="text-[17px] text-paper">{full ? `that's all ${MAX_IMAGES} a paper can hold` : "drop pictures here, or click to choose"}</span>
          <span className={HINT}>{busy ? <><Rose label={null} /> {busy}</> : "png or jpeg. where it was taken is removed"}</span>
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
        {needsSignIn ? (
          <p className={`mt-2 ${HINT}`}>
            % pictures are kept in your account.{" "}
            <Link href={`/sign-in?next=${encodeURIComponent(`${typeof window === "undefined" ? "/library" : window.location.pathname}?keep=1`)}`} className="text-paper underline underline-offset-4">
              \sign-in
            </Link>
          </p>
        ) : (
          errors.map((e, i) => (
            <p key={i} className={`mt-2 ${ERROR}`}>
              {e}
            </p>
          ))
        )}
      </div>

      {images === null && <Rose />}
      {list.length > 0 && image && (
        <>
          <Section name="your pictures" aside={<span className="text-muted">{list.length} of {MAX_IMAGES}</span>}>
            <div className="grid grid-cols-3 gap-2 @md:grid-cols-4">
              {list.map((img) => {
                const on = img.name === image.name;
                return (
                  <button key={img.name} type="button" aria-pressed={on} aria-label={settingsFor(img.name).caption || img.name} onClick={() => setPicked(img.name)} className={`flex flex-col border text-left transition-colors ${on ? "border-accent" : "border-rule hover:border-rule-strong"}`}>
                    <span className="flex h-20 w-full items-center justify-center overflow-hidden p-1.5">
                      {urls[img.name] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview, not a page image
                        <img src={urls[img.name]} alt="" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <Rose />
                      )}
                    </span>
                    <span className={`w-full truncate border-t px-2 py-1.5 text-[14px] leading-4 ${on ? "border-accent text-paper" : "border-rule text-soft"}`}>{placeOf(img.name) ? "in the paper" : settingsFor(img.name).caption || "not in yet"}</span>
                  </button>
                );
              })}
            </div>
          </Section>
          <Preview>
            {urls[image.name] ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview, not a page image
              <img src={urls[image.name]} alt={its.caption || image.name} style={{ width: `${width}%` }} className="max-h-80 object-contain" />
            ) : (
              <Rose />
            )}
            {its.caption.trim() && <figcaption className="text-center text-[16px] text-soft">{its.caption}</figcaption>}
          </Preview>
          <TextBox label="caption" max={200} value={its.caption} placeholder="what it shows" onChange={(caption) => change({ caption })} />
          <Range label="how wide" min={20} max={100} step={5} value={width} show={`${width}% of the text`} onChange={(w) => change({ width: w / 100 })} />
          <More>
            <div className="flex items-baseline justify-between gap-4">
              <p className={HINT}>
                {image.name}, {Math.max(1, Math.round(image.size / 1024))} kb
              </p>
              <Remove key={image.name} what="delete this picture" sure="delete for good" onRemove={() => remove(image.name)} />
            </div>
          </More>
        </>
      )}
    </Panel>
  );
}
