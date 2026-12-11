"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Bloom3D from "@/components/Bloom3D";
import { FIELDS, fieldHex } from "@/lib/fields";
import { dayInk, dayText } from "@/lib/locus/dayColor";
import { useTheme } from "@/lib/useTheme";
import { useFieldColors } from "@/lib/fieldColors";

// The site's small flowers. Each is the same flower as Discover's, in three dimensions and made of points
// of light (components/Bloom3D.tsx), with its petals standing for something on the page:
//   DocFlower (the library): a petal per document. A published paper is an open petal in its field's color;
//     a draft is a bud. Point at a petal to see which it is; press it to open the document.
//   Rose: a petal per kind of thing, as long as there are many of it. FieldRose (a profile) is one with the
//     eight fields; notifications has one with what happened to your work. Press a petal to see only that.
//   StepFlower: a petal per thing to do. A bud until it's done, then it opens (sign-in: one per digit of
//     your code; settings: one per part of your profile; templates: one per template).
// They turn slowly, and can be dragged around.

const hexOf = (color: string | undefined) => (color && /#[0-9a-f]{6}/i.exec(color)?.[0]) || "accent";

export type DocPetal = { id: string; title: string; field: string; published: boolean; note: string }; // note: "draft · edited dec 5"

export function DocFlower({ docs, size = 300 }: { docs: DocPetal[]; size?: number }) {
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const router = useRouter();
  const [on, setOn] = useState<string | null>(null);
  const shown = docs.slice(0, 36); // the newest 36: more than that and the petals are slivers
  const lit = shown.find((d) => d.id === on);
  return (
    <figure className="flex flex-col items-center">
      <Bloom3D
        size={size}
        height={Math.round(size * 0.9)}
        title="Your documents, as a flower: one petal each"
        lit={on}
        onPoint={setOn}
        onPick={(id) => router.push(`/documents/${id}`)}
        petals={
          shown.length
            ? shown.map((d) => ({ key: d.id, color: d.field ? fieldHex(d.field) : "#9e9e9e", open: d.published ? 1 : 0.16, length: d.published ? 1 : 0.8, pickable: true, name: `${d.title}: ${d.note}` }))
            : FIELDS.map((f) => ({ key: f, color: "#616161", open: 0.08, length: 0.7 })) // nothing written yet: eight buds, waiting
        }
      />
      <figcaption className="mt-2 h-10 max-w-[19rem] text-center font-mono text-[12px] leading-5 text-muted">
        {lit ? (
          <>
            <span className="block truncate text-[13px] text-paper">{lit.title}</span>
            {lit.note}
          </>
        ) : shown.length ? (
          <>
            % one petal per document. drag to turn it.
            <br />
            open = published · bud = draft
          </>
        ) : (
          <>% it grows a petal for every document you write.</>
        )}
      </figcaption>
    </figure>
  );
}

export type RosePetal = { key: string; label: string; color: string; count: number };

// `wide` is no longer needed (the labels are drawn inside the flower's own space); kept so callers don't change.
export function Rose({
  petals,
  active,
  onPick,
  size = 300,
  noun,
  title,
  shape,
}: {
  petals: RosePetal[];
  active: string | null;
  onPick: (key: string | null) => void;
  size?: number;
  wide?: number;
  noun?: [string, string]; // what a petal counts ("post", "posts"), for screen readers
  title: string;
  shape?: { curl?: number; plump?: number }; // someone's own flower (their crest's shape)
}) {
  const [on, setOn] = useState<string | null>(null);
  const day = useTheme() === "white"; // (day: names a step deeper, to read on white; Bloom3D deepens the petals itself)
  const most = Math.max(1, ...petals.map((p) => p.count));
  return (
    <div className="flex w-full min-w-0 flex-col items-center">
      <Bloom3D
        size={size}
        height={Math.round(size * 0.8)}
        title={title}
        shape={shape}
        lit={on ?? active}
        onPoint={setOn}
        onPick={(key) => onPick(active === key ? null : key)}
        petals={petals.map((p) => ({ key: p.key, color: hexOf(p.color), open: p.count ? 1 : 0.1, length: p.count ? 0.3 + 0.7 * (p.count / most) : 0.45, pickable: p.count > 0 }))}
      />
      {/* which petal is which: each name in its petal's color, with how many. Pointing at one lights its petal; pressing it does what pressing the petal does. */}
      <ul className="mt-1 flex max-w-[26rem] flex-wrap justify-center gap-x-4 gap-y-1 font-mono text-[12.5px]">
        {petals.map((p) => {
          const lit = (on ?? active) === p.key;
          return (
            <li key={p.key}>
              <button
                type="button"
                disabled={!p.count}
                aria-pressed={active === p.key}
                aria-label={noun ? `${p.label}: ${p.count} ${p.count === 1 ? noun[0] : noun[1]}` : `${p.label}: ${p.count}`}
                onClick={() => onPick(active === p.key ? null : p.key)}
                onPointerEnter={() => p.count > 0 && setOn(p.key)}
                onPointerLeave={() => setOn(null)}
                onFocus={() => p.count > 0 && setOn(p.key)}
                onBlur={() => setOn(null)}
                className={`flex items-center gap-1.5 underline-offset-4 transition-opacity ${p.count ? "hover:underline" : "opacity-40"} ${lit ? "underline" : ""}`}
                style={{ color: p.count ? (day ? dayText(p.color) : p.color) : undefined }}
              >
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${p.count ? "" : "border border-rule-strong"}`} style={{ background: p.count ? (day ? dayInk(p.color) : p.color) : undefined }} />
                {p.label.toLowerCase()}
                {p.count > 0 && <span className="text-muted">{p.count}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function FieldRose({ counts, active, onPick, size = 300, shape }: { counts: Record<string, number>; active: string | null; onPick: (field: string | null) => void; size?: number; shape?: { curl?: number; plump?: number } }) {
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  return <Rose petals={FIELDS.map((f) => ({ key: f, label: f, color: fieldHex(f), count: counts[f] ?? 0 }))} active={active} onPick={onPick} size={size} shape={shape} noun={["post", "posts"]} title="Their work by field, as a flower" />;
}

export type Step = { key: string; label?: string; done: boolean; color?: string };

// A petal per step: a bud until the step is done, then it opens.
// `turning`: the whole flower spins faster (something is on its way).
export function StepFlower({ steps, size = 220, turning, title }: { steps: Step[]; size?: number; wide?: number; turning?: boolean; title: string }) {
  const named = steps.some((s) => s.label);
  return (
    <span className="inline-flex max-w-full flex-col items-center">
      <Bloom3D size={size} height={Math.round(size * (named ? 0.8 : 0.92))} title={title} spin={turning ? 9 : 1} petals={steps.map((s) => ({ key: s.key, color: hexOf(s.color), open: s.done ? 1 : 0.12 }))} />
      {/* the steps by name: a filled dot once it's done */}
      {named && (
        <span className="mt-1 flex max-w-[24rem] flex-wrap justify-center gap-x-4 gap-y-1 font-mono text-[12.5px]">
          {steps.map((s) => (
            <span key={s.key} className={`flex items-center gap-1.5 transition-colors duration-300 ${s.done ? "text-accent" : "text-muted"}`}>
              <span aria-hidden="true" className={`h-2 w-2 rounded-full transition-colors duration-300 ${s.done ? "bg-accent" : "border border-rule-strong"}`} />
              {s.label}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
