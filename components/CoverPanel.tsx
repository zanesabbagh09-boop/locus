"use client";
// \cover: a cover page, page 1 of the PDF. The panel edits the cover's block in the source (lib/cover/cover.ts):
// every change writes that block again and the preview compiles like any other edit.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Choice, ERROR, INPUT, LABEL, SMALL } from "@/components/panelUi";
import { NEW_COVER, type Cover, type CoverLayout } from "@/lib/cover/cover";
import { FRAGMENT_FONTS } from "@/lib/latex/fragmentFonts";
import { uploadImage } from "@/lib/images/store";
import { TEXT_SWATCHES } from "@/lib/design/options";
import Rose from "@/components/Rose";

const LAYOUTS: { value: CoverLayout; label: string }[] = [
  { value: "classic", label: "classic" },
  { value: "image", label: "full-bleed" },
  { value: "minimal", label: "minimal" },
];

function Section({ name, open = false, children }: { name: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group/section border-t border-rule">
      <summary className="flex cursor-pointer list-none items-baseline gap-3 py-3 font-mono text-[13px] transition-colors hover:text-paper [&::-webkit-details-marker]:hidden">
        <span className="w-3 shrink-0 text-muted transition-transform group-open/section:rotate-90">▸</span>
        <span className="shrink-0 text-paper">{name}</span>
      </summary>
      <div className="flex flex-col gap-4 pb-5 pl-6">{children}</div>
    </details>
  );
}

function Field({ label, value, placeholder, onChange, area = false, mono = false }: { label: string; value: string; placeholder?: string; onChange: (v: string) => void; area?: boolean; mono?: boolean }) {
  const cls = `${INPUT} ${mono ? "font-mono text-[13px]" : ""}`;
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      {area ? (
        <textarea rows={mono ? 2 : 4} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`${cls} resize-y leading-6`} />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cls} />
      )}
    </label>
  );
}

// A color: the paper's (none chosen), a few swatches, the field's color, or any color.
function ColorPick({ label, value, swatches, onPick }: { label: string; value: string | null; swatches: { value: string; name: string }[]; onPick: (v: string | null) => void }) {
  return (
    <div>
      <span className={LABEL}>{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => onPick(null)} aria-pressed={value === null} className={`h-7 border px-2 font-mono text-[11.5px] lowercase ${value === null ? "border-accent text-paper" : "border-rule text-muted hover:border-accent hover:text-accent"}`}>
          paper&rsquo;s
        </button>
        {swatches.map((s) => (
          <button
            key={s.value + s.name}
            type="button"
            title={s.name}
            aria-label={s.name}
            onClick={() => onPick(s.value)}
            className={`h-7 w-7 border ${value?.toLowerCase() === s.value.toLowerCase() ? "border-2 border-accent" : "border-rule-strong"}`}
            style={{ background: s.value }}
          />
        ))}
        <span className="relative ml-1 h-7 w-10 border border-rule-strong" style={{ background: value ?? "transparent" }} title="Any color">
          <input type="color" value={value ?? "#888888"} onChange={(e) => onPick(e.target.value.toUpperCase())} aria-label={`${label}: any color`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </span>
      </div>
    </div>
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
      setError(e instanceof Error ? e.message : "That picture couldn't be added.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div>
      <span className={LABEL}>{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="border border-rule px-3 py-1.5 font-mono text-[12.5px] lowercase text-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-40">
          {busy ? <><Rose label={null} /> uploading</> : name ? "replace" : "upload"}
        </button>
        {name && (
          <>
            <span className="font-mono text-[12px] text-muted">{name}</span>
            <button type="button" onClick={() => onPick(null, null)} className={SMALL}>
              remove
            </button>
          </>
        )}
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => take(e.target.files?.[0])} />
      </div>
      {error && <p className={`${ERROR} mt-2`}>{error}</p>}
    </div>
  );
}

export default function CoverPanel({
  cover,
  defaults,
  documentId,
  fieldColor,
  onChange,
}: {
  cover: Cover | null; // null: no cover
  defaults: { title: string; author: string; abstract: string }; // the paper's (what empty fields use)
  documentId: string;
  fieldColor: string; // the paper's field color, offered as a swatch
  onChange: (next: Cover | null) => void;
}) {
  const last = useRef<Cover>(cover ?? NEW_COVER); // turned off and on again: the same cover comes back
  useEffect(() => {
    if (cover) last.current = cover;
  }, [cover]);
  const set = (patch: Partial<Cover>) => cover && onChange({ ...cover, ...patch });
  const swatches = [...TEXT_SWATCHES, { value: fieldColor, name: "Field" }];

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <h2 className="font-mono text-[13px] text-paper">\cover</h2>
        <Choice
          options={[
            { value: "off", label: "off" },
            { value: "on", label: "on" },
          ]}
          value={cover ? "on" : "off"}
          onPick={(v) => onChange(v === "on" ? last.current : null)}
        />
      </div>

      {cover ? (
        <>
          <div className="pb-5">
            <span className={LABEL}>layout</span>
            <Choice options={LAYOUTS} value={cover.layout} onPick={(layout) => set({ layout })} />
          </div>

          <Section name="words" open>
            <Field label="title" value={cover.title} placeholder={defaults.title || "Untitled"} onChange={(title) => set({ title })} />
            {cover.layout !== "minimal" && <Field label="subtitle" value={cover.subtitle} onChange={(subtitle) => set({ subtitle })} />}
            <Field label="author" value={cover.author} placeholder={defaults.author} onChange={(author) => set({ author })} />
            <Field label="date" value={cover.date} placeholder="today" onChange={(date) => set({ date })} />
            {cover.layout === "classic" && (
              <>
                <Field label="notice line" value={cover.notice} placeholder="independent study, not affiliated with…" onChange={(notice) => set({ notice })} />
                <Field label="abstract" area value={cover.abstract} placeholder={defaults.abstract || "the paper's abstract"} onChange={(abstract) => set({ abstract })} />
                <Field label="keywords" value={cover.keywords} onChange={(keywords) => set({ keywords })} />
                <Field label="doi" mono value={cover.doi} placeholder="10.5555/…" onChange={(doi) => set({ doi })} />
                <Field label="links" area mono value={cover.links} placeholder="one per line" onChange={(links) => set({ links })} />
              </>
            )}
          </Section>

          {cover.layout !== "minimal" && (
            <Section name="pictures" open={cover.layout === "image"}>
              {cover.layout === "image" ? (
                <Picture label="background" name={cover.background} documentId={documentId} onPick={(background, backgroundAspect) => set({ background, backgroundAspect })} />
              ) : (
                <Picture label="small image" round name={cover.smallImage} documentId={documentId} onPick={(smallImage) => set({ smallImage })} />
              )}
            </Section>
          )}

          <Section name="look">
            <ColorPick label="text color" value={cover.textColor} swatches={swatches} onPick={(textColor) => set({ textColor })} />
            {cover.layout !== "minimal" && <ColorPick label="accent color" value={cover.accentColor} swatches={swatches} onPick={(accentColor) => set({ accentColor })} />}
            <label className="block">
              <span className={LABEL}>font</span>
              <select value={cover.font} onChange={(e) => set({ font: e.target.value })} className={`${INPUT} font-mono text-[13px]`}>
                <option value="">the paper&rsquo;s</option>
                {FRAGMENT_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          </Section>
        </>
      ) : null}
    </div>
  );
}
