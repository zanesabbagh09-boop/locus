"use client";
// \cover: a cover page, page 1 of the PDF. The panel edits the cover's block in the source (lib/cover/cover.ts):
// every change writes that block again and the preview compiles like any other edit.
//
// Two kinds of cover. The posters (stack, plate, banner, split) are drawn here from words and one picture, large
// type first, and go into the PDF as a picture filling page 1 (lib/cover/poster.ts, usePosterPage.ts). The typeset
// ones (classic, full-bleed, minimal) are set by LaTeX. Neither asks for any LaTeX.
import { useEffect, useRef, useState } from "react";
import { Check, Choice, ERROR, Foot, HINT, More, Panel, Pick, QUIET, Range, Remove, Row, Section, Swatches, TextBox } from "@/components/panel";
import { NEW_COVER, posterSpec, type Cover, type CoverLayout, type PaperColors } from "@/lib/cover/cover";
import { FONT_NAMES, LOOK, PHONE, POSTER_LAYOUTS, contrast, drawPoster, isPoster, pageSize, type Faces, type PosterLayout, type PosterSpec, type Treatment } from "@/lib/cover/poster";
import { loadPosterFonts } from "@/lib/cover/posterFonts";
import { posterPicture, renderPoster } from "@/lib/cover/renderPoster";
import type { PosterPage } from "@/lib/cover/usePosterPage";
import { PAGE_SWATCHES } from "@/lib/design/options";
import { FRAGMENT_FONTS } from "@/lib/latex/fragmentFonts";
import { uploadImage } from "@/lib/images/store";
import { TEXT_SWATCHES } from "@/lib/design/options";
import Rose from "@/components/Rose";
import { whatWentWrong } from "@/lib/wrong";

type Typeset = Exclude<CoverLayout, PosterLayout>;
const LAYOUTS: { value: Typeset; label: string }[] = [
  { value: "classic", label: "classic" },
  { value: "image", label: "full-bleed" },
  { value: "minimal", label: "minimal" },
];
const TREATMENTS: { value: Treatment; label: string; title: string }[] = [
  { value: "original", label: "as it is", title: "The picture as you uploaded it" },
  { value: "bw", label: "black & white", title: "Black and white, like a print" },
  { value: "fade", label: "faded edges", title: "Its edges fade into the page" },
  { value: "dots", label: "dots", title: "Redrawn as dots, like the rest of locus" },
];
const PER_LINE = [
  { value: "0", label: "auto" },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
];
// The look a poster layout starts from: its own font, whatever the last one had. (Colors stay as they are.)
const TEMPLATE: Partial<Cover> = { posterFont: "", follows: true };
const DOCUMENT_COLORS: Partial<Cover> = { pageColor: null, textColor: null, accentColor: null };

// A color: the document's (none chosen), a few swatches, the field's color, or any color. own: what the document's is.
function ColorPick({ label, value, swatches, onPick, none = "from the document", own }: { label: string; value: string | null; swatches: { value: string; name: string }[]; onPick: (v: string | null) => void; none?: string; own?: string }) {
  return (
    <Row label={label}>
      <Swatches label={label} swatches={swatches} value={value} own={own} none={{ label: none, onPick: () => onPick(null) }} onPick={(v) => onPick(swatches.some((s) => s.value === v) ? v : v.toUpperCase())} />
    </Row>
  );
}

// A picture cut to a circle (transparent corners), as a PNG: the classic cover's small round image.
async function roundPicture(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height, 800);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const g = canvas.getContext("2d")!;
  g.beginPath();
  g.arc(side / 2, side / 2, side / 2, 0, Math.PI * 2);
  g.clip();
  const crop = Math.min(bitmap.width, bitmap.height);
  g.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, side, side);
  bitmap.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't cut the picture."))), "image/png"));
  return new File([blob], "round.png", { type: "image/png" });
}

function Picture({ label, name, documentId, round = false, onPick }: { label: string; name: string | null; documentId: string; round?: boolean; onPick: (name: string | null, aspect: number | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function take(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const bitmap = await createImageBitmap(file);
      const aspect = bitmap.width / bitmap.height;
      bitmap.close();
      const stored = await uploadImage(documentId, round ? await roundPicture(file) : file);
      onPick(stored.name, round ? 1 : aspect);
    } catch (e) {
      setError(whatWentWrong(e, "That picture couldn't be added."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <Row label={label}>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="locus-control lowercase">
          {busy ? <><Rose label={null} /> uploading</> : name ? "replace" : "upload"}
        </button>
        {name && (
          <>
            <span className="font-mono text-[14px] text-muted">{name}</span>
            <button type="button" onClick={() => onPick(null, null)} className={QUIET}>
              remove
            </button>
          </>
        )}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => take(e.target.files?.[0])} />
      </div>
      {error && <p className={`${ERROR} mt-2`}>{error}</p>}
    </Row>
  );
}

// ---------- the posters ----------

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const fileTitle = (t: string) => t.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "untitled";

// One poster drawn on a canvas as wide as its box, sharp on any screen. Dragging moves the picture.
export function PosterCanvas({ spec, picture, faces, aspect, onDrag, label, className = "" }: { spec: PosterSpec; picture: ImageBitmap | null; faces: Faces | null; aspect: number; onDrag?: (dx: number, dy: number) => void; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || !faces || !width) return;
    const frame = requestAnimationFrame(() => {
      const w = Math.round(Math.min(1400, width * Math.min(2, window.devicePixelRatio || 1)));
      const h = Math.round(w / aspect);
      if (el.width !== w) el.width = w;
      if (el.height !== h) el.height = h;
      const g = el.getContext("2d");
      if (g) drawPoster(g, w, h, spec, picture, faces);
    });
    return () => cancelAnimationFrame(frame);
  }, [spec, picture, faces, aspect, width]);
  const from = useRef<{ x: number; y: number } | null>(null);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={`block w-full ${onDrag && picture ? "cursor-grab touch-none active:cursor-grabbing" : ""} ${className}`}
      style={{ aspectRatio: String(aspect) }}
      onPointerDown={(e) => {
        if (!onDrag || !picture) return;
        from.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!from.current || !onDrag || !width) return;
        onDrag((e.clientX - from.current.x) / (width * 0.25), (e.clientY - from.current.y) / (width * 0.25));
        from.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
    />
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function PosterCover({
  cover,
  defaults,
  documentId,
  swatches,
  pageAspect,
  page,
  set,
}: {
  cover: Cover;
  defaults: { title: string; author: string; colors: PaperColors };
  documentId: string;
  swatches: { value: string; name: string }[];
  pageAspect: number;
  page: PosterPage;
  set: (patch: Partial<Cover>) => void;
}) {
  const [faces, setFaces] = useState<Faces | null>(null);
  const [picture, setPicture] = useState<ImageBitmap | null>(null);
  const [shape, setShape] = useState<"page" | "phone">("page");
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    loadPosterFonts().then((f) => live && setFaces(f), () => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    posterPicture(documentId, cover.picture).then((bitmap) => (live ? setPicture(bitmap) : bitmap?.close()));
    return () => {
      live = false;
    };
  }, [documentId, cover.picture]);

  const spec = posterSpec(cover, defaults);
  if (!spec) return null;
  const readable = contrast(spec.bg, spec.ink) >= 4.5;
  const picked = cover.pageColor !== null || cover.textColor !== null || cover.accentColor !== null;
  const aspect = shape === "page" ? pageAspect : PHONE.w / PHONE.h;

  async function save(kind: "page" | "phone") {
    if (!spec) return;
    setSaving(kind);
    setError("");
    try {
      const blob = await renderPoster(spec, picture, kind === "page" ? pageSize(pageAspect) : PHONE, "image/png");
      saveFile(blob, `${fileTitle(spec.title)} cover${kind === "phone" ? " for phones" : ""}.png`);
    } catch (e) {
      setError(whatWentWrong(e, "The cover couldn't be saved."));
    } finally {
      setSaving("");
    }
  }

  return (
    <>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <Choice
            options={[
              { value: "page", label: "page" },
              { value: "phone", label: "phone" },
            ]}
            value={shape}
            onPick={setShape}
          />
          <span className={HINT} role="status">
            {page.status === "drawing" ? (
              <>
                <Rose label={null} /> into the pdf
              </>
            ) : page.status === "ready" ? (
              "% page 1 of the pdf"
            ) : page.status === "signin" ? (
              "% sign in to put it in the pdf"
            ) : page.status === "error" ? (
              <span className="text-error">{page.message}</span>
            ) : null}
          </span>
        </div>
        <div className={`mx-auto border border-rule ${shape === "phone" ? "max-w-[260px]" : "max-w-[440px]"}`}>
          <PosterCanvas
            spec={spec}
            picture={picture}
            faces={faces}
            aspect={aspect}
            label={`The cover: ${spec.title.replace(/\n/g, " ")}`}
            onDrag={(dx, dy) => set({ pictureX: clamp(cover.pictureX + dx, -1, 1), pictureY: clamp(cover.pictureY + dy, -1, 1) })}
          />
        </div>
        {!readable && <p className={`${ERROR} mt-2`}>the text is hard to read on that page color.</p>}
      </div>

      <More name="words" open>
        <TextBox label="title" rows={2} hint="enter starts a new line" value={cover.title} placeholder={defaults.title || "Untitled"} onChange={(title) => set({ title })} />
        <Range label="title size" value={cover.size} min={0.5} max={1} step={0.02} show={cover.size >= 1 ? "as big as fits" : `${Math.round(cover.size * 100)}%`} onChange={(size) => set({ size })} />
        <Row label="words per line">
          <Choice options={PER_LINE} value={String(cover.perLine)} onPick={(v) => set({ perLine: Number(v) })} />
        </Row>
        {cover.layout !== "stack" && <TextBox label="subtitle" value={cover.subtitle} onChange={(subtitle) => set({ subtitle })} />}
        <TextBox label="author" value={cover.author} placeholder={defaults.author} onChange={(author) => set({ author })} />
        <TextBox label="date" value={cover.date} placeholder={spec.date} onChange={(date) => set({ date })} />
        <Check label="show the author and date" on={cover.byline} onChange={(byline) => set({ byline })} />
        {(cover.layout === "plate" || cover.layout === "banner") && <TextBox label="tagline" value={cover.tagline} onChange={(tagline) => set({ tagline })} />}
        {(cover.layout === "stack" || cover.layout === "split") && <TextBox label="handle" value={cover.handle} placeholder="@you" onChange={(handle) => set({ handle })} />}
      </More>

      <More name="picture" open>
        <Picture label="picture" name={cover.picture} documentId={documentId} onPick={(name) => set({ picture: name, pictureX: 0, pictureY: 0, pictureZoom: 1 })} />
        <p className={HINT}>% only pictures you have the right to use.</p>
        {cover.picture && (
          <>
            <Row label="drawn">
              <Choice options={TREATMENTS} value={cover.treatment} onPick={(treatment) => set({ treatment })} />
            </Row>
            <Range label="zoom" value={cover.pictureZoom} min={1} max={3} step={0.05} show={`${cover.pictureZoom.toFixed(2)}×`} onChange={(pictureZoom) => set({ pictureZoom })} />
            <p className={HINT}>% drag the cover to move the picture.</p>
            {cover.treatment === "dots" && <ColorPick label="dot color" none="text's" value={cover.accentColor} swatches={swatches} onPick={(accentColor) => set({ accentColor })} />}
          </>
        )}
      </More>

      <More name="look">
        <ColorPick label="page color" own={defaults.colors.page} value={cover.pageColor} swatches={[{ value: "#000000", name: "Black" }, ...PAGE_SWATCHES, ...swatches.slice(-1)]} onPick={(pageColor) => set({ pageColor, follows: true })} />
        <ColorPick label="text color" own={defaults.colors.text} value={cover.textColor} swatches={swatches} onPick={(textColor) => set({ textColor, follows: true })} />
        {picked && (
          <button type="button" onClick={() => set(DOCUMENT_COLORS)} className={`${QUIET} self-start`}>
            use document colors
          </button>
        )}
        <Row label="font">
          <Pick label="Font" value={cover.posterFont} options={[{ value: "", label: "the template's" }, ...FONT_NAMES]} onPick={(v) => set({ posterFont: v as Cover["posterFont"] })} />
        </Row>
        {cover.layout !== "split" && (
          <Check label="lines between the parts" on={cover.rules} onChange={(rules) => set({ rules })} />
        )}
      </More>

      <More name="save as a picture">
        <div className="flex flex-wrap gap-2">
          {(["page", "phone"] as const).map((kind) => (
            <button key={kind} type="button" disabled={!!saving || !faces} onClick={() => save(kind)} className="locus-control lowercase">
              {saving === kind ? <Rose label={null} /> : null} {kind === "page" ? "page size" : "for phones, 1080 × 1920"}
            </button>
          ))}
        </div>
        {error && <p className={ERROR}>{error}</p>}
      </More>
    </>
  );
}

// The four posters to choose from, each drawn with this paper's own title.
function PosterChoice({ cover, defaults, pageAspect, onPick }: { cover: Cover; defaults: { title: string; author: string; colors: PaperColors }; pageAspect: number; onPick: (layout: PosterLayout) => void }) {
  const [faces, setFaces] = useState<Faces | null>(null);
  useEffect(() => {
    let live = true;
    loadPosterFonts().then((f) => live && setFaces(f), () => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
      {POSTER_LAYOUTS.map((layout) => {
        const spec = posterSpec({ ...cover, ...TEMPLATE, layout, picture: null, size: 1, perLine: 0, treatment: "original" }, defaults);
        const on = cover.layout === layout;
        return (
          <button key={layout} type="button" aria-pressed={on} onClick={() => onPick(layout)} className={`group/poster block border text-left transition-colors ${on ? "border-accent" : "border-rule hover:border-rule-strong"}`}>
            {spec && <PosterCanvas spec={spec} picture={null} faces={faces} aspect={pageAspect} label={`The ${layout} poster`} />}
            <span className={`block border-t px-2 py-1.5 text-[14px] lowercase leading-4 ${on ? "border-accent text-paper" : "border-rule text-soft group-hover/poster:text-paper"}`}>{LOOK[layout].name}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function CoverPanel({
  cover,
  defaults,
  documentId,
  fieldColor,
  pageAspect,
  page,
  onChange,
  onDone,
}: {
  cover: Cover | null; // null: no cover
  defaults: { title: string; author: string; abstract: string; colors: PaperColors }; // the paper's (what empty fields use)
  documentId: string;
  fieldColor: string; // the paper's field color, offered as a swatch
  pageAspect: number; // the paper's width / height
  page: PosterPage; // a poster's page in the PDF: being drawn, in, or why not
  onChange: (next: Cover | null) => void;
  onDone: () => void; // back to the LaTeX
}) {
  // What \insert puts in: a poster to start from, or the cover that was just taken out.
  const [kept, setKept] = useState<Cover>(cover ?? NEW_COVER);
  if (cover && cover !== kept) setKept(cover);
  // The panel shows a change at once and writes it to the paper a moment later: a dragged picture or a slider
  // would otherwise rewrite the source at every step.
  const [patch, setPatch] = useState<Partial<Cover> | null>(null); // changes shown but not yet written
  const waiting = useRef<{ patch: Partial<Cover>; timer: ReturnType<typeof setTimeout> } | null>(null);
  const latest = useRef({ cover, onChange });
  useEffect(() => {
    latest.current = { cover, onChange };
  });
  const flush = useRef(() => {});
  useEffect(() => {
    flush.current = () => {
      const w = waiting.current;
      if (!w) return;
      clearTimeout(w.timer);
      waiting.current = null;
      const now = latest.current.cover;
      if (now) latest.current.onChange({ ...now, ...w.patch }); // (onto the cover as it is now: its page may be newer)
      setPatch(null);
    };
    return () => flush.current(); // leaving the panel: nothing typed is lost
  }, []);
  const shown = cover && patch ? { ...cover, ...patch } : (cover ?? kept);
  const set = (next: Partial<Cover>) => {
    if (!cover) return setKept({ ...kept, ...next });
    const all = { ...waiting.current?.patch, ...next };
    if (waiting.current) clearTimeout(waiting.current.timer);
    waiting.current = { patch: all, timer: setTimeout(() => flush.current(), 250) };
    setPatch(all);
  };
  const pickLayout = (layout: CoverLayout) => set(isPoster(layout) ? { layout, ...TEMPLATE } : { layout });
  const swatches = [...TEXT_SWATCHES, { value: fieldColor, name: "Field" }];

  const names = { title: defaults.title, author: defaults.author, colors: defaults.colors };

  return (
    <Panel
      title="make a cover page"
      cmd="\cover"
      foot={
        cover ? (
          <Foot action="\done" onPress={onDone} note="% page 1 of the paper, changes as you do">
            <Remove
              what="take it out"
              onRemove={() => {
                flush.current();
                onChange(null);
              }}
            />
          </Foot>
        ) : (
          <Foot action="\insert" onPress={() => onChange(kept)} note="% goes before everything, as page 1" />
        )
      }
    >
      <Section name="poster">
        <PosterChoice cover={shown} defaults={names} pageAspect={pageAspect} onPick={pickLayout} />
      </Section>
      <Row label="or typeset">
        <Choice options={LAYOUTS} value={isPoster(shown.layout) ? null : shown.layout} onPick={pickLayout} />
      </Row>
      {isPoster(shown.layout) ? (
        <PosterCover cover={shown} defaults={names} documentId={documentId} swatches={swatches} pageAspect={pageAspect} page={page} set={set} />
      ) : (
        <>
          <More name="words" open>
            <TextBox label="title" value={shown.title} placeholder={defaults.title || "Untitled"} onChange={(title) => set({ title })} />
            {shown.layout !== "minimal" && <TextBox label="subtitle" value={shown.subtitle} onChange={(subtitle) => set({ subtitle })} />}
            <TextBox label="author" value={shown.author} placeholder={defaults.author} onChange={(author) => set({ author })} />
            <TextBox label="date" value={shown.date} placeholder="today" onChange={(date) => set({ date })} />
            {shown.layout === "classic" && (
              <>
                <TextBox label="notice line" value={shown.notice} placeholder="independent study, not affiliated with…" onChange={(notice) => set({ notice })} />
                <TextBox label="abstract" rows={4} value={shown.abstract} placeholder={defaults.abstract || "the paper's abstract"} onChange={(abstract) => set({ abstract })} />
                <TextBox label="keywords" value={shown.keywords} onChange={(keywords) => set({ keywords })} />
                <TextBox label="doi" code value={shown.doi} placeholder="10.5555/…" onChange={(doi) => set({ doi })} />
                <TextBox label="links" rows={2} code value={shown.links} placeholder="one per line" onChange={(links) => set({ links })} />
              </>
            )}
          </More>

          {shown.layout !== "minimal" && (
            <More name="pictures" open={shown.layout === "image"}>
              {shown.layout === "image" ? (
                <Picture label="background" name={shown.background} documentId={documentId} onPick={(background, backgroundAspect) => set({ background, backgroundAspect })} />
              ) : (
                <Picture label="small image" round name={shown.smallImage} documentId={documentId} onPick={(smallImage) => set({ smallImage })} />
              )}
            </More>
          )}

          <More name="look">
            <ColorPick label="text color" value={shown.textColor} swatches={swatches} onPick={(textColor) => set({ textColor })} />
            {shown.layout !== "minimal" && <ColorPick label="accent color" value={shown.accentColor} swatches={swatches} onPick={(accentColor) => set({ accentColor })} />}
            <Row label="font">
              <Pick label="Font" value={shown.font} options={[{ value: "", label: "the paper's" }, ...FRAGMENT_FONTS.map((f) => ({ value: f.name, label: f.name }))]} onPick={(font) => set({ font })} />
            </Row>
          </More>
        </>
      )}
    </Panel>
  );
}
