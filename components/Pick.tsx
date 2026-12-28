"use client";

import { useRef, useState, type ReactNode } from "react";
import { useMenu } from "@/lib/keyboard";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";

// The site's own drop-down, in place of the computer's: a list of words, and for a field its square of color beside
// its name. Two of them: Pick takes one (a list's filter, its order), Fields takes several (what a paper is about).
const isField = (value: string) => (FIELDS as readonly string[]).includes(value);

export const Square = ({ field, className = "" }: { field: string; className?: string }) => <span aria-hidden="true" className={`inline-block h-3 w-3 shrink-0 ${className}`} style={{ background: fieldMark(field) }} />;

type Options = readonly (readonly [value: string, name: string])[];
function Drop({ label, chosen, options, many = false, wide = many, disabled, onPress, look, children }: { label: string; chosen: string[]; options: Options; many?: boolean; wide?: boolean; disabled?: boolean; onPress: (value: string) => void; look: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string | null>(null); // which way it opens: toward the room there is
  const [tall, setTall] = useState(448); // and how tall it can be there
  useMenu(box, open !== null, () => setOpen(null));
  const toggle = () => {
    if (open !== null || !box.current) return setOpen(null);
    const at = box.current.getBoundingClientRect();
    // (the room is the window's, less whatever frame it sits in cuts off)
    let [top, bottom] = [0, window.innerHeight];
    for (let el = box.current.parentElement; el && el !== document.body; el = el.parentElement) {
      if (getComputedStyle(el).overflowY === "visible") continue;
      const frame = el.getBoundingClientRect();
      [top, bottom] = [Math.max(top, frame.top), Math.min(bottom, frame.bottom)];
    }
    const [above, below] = [at.top - top, bottom - at.bottom];
    const up = below < Math.min(options.length * 44 + 24, 448) && above > below;
    setTall(Math.max(120, Math.min(448, (up ? above : below) - 12)));
    setOpen(`${up ? "bottom-full mb-1" : "top-full mt-1"} ${at.left + at.width / 2 < window.innerWidth / 2 ? "left-0" : "right-0"}`);
  };
  return (
    <div ref={box} className={`relative ${wide ? "w-full" : ""}`}>
      <button type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open !== null} aria-label={`${label}: ${options.filter(([v]) => chosen.includes(v)).map(([, name]) => name).join(", ") || "none"}`} onClick={toggle} className={look}>
        {children}
      </button>
      {open !== null && (
        <div data-menu="" role="menu" aria-label={label} className={`absolute z-40 overflow-y-auto border border-rule-strong bg-ink p-1.5 ${wide ? "w-full" : "w-max min-w-48 max-w-[calc(100vw-3rem)]"} ${open}`} style={{ maxHeight: tall }}>
          {options.map(([value, name]) => {
            const on = chosen.includes(value);
            return (
              <button
                key={value}
                type="button"
                role={many ? "menuitemcheckbox" : "menuitemradio"}
                aria-checked={on}
                onClick={() => {
                  onPress(value);
                  if (many) return;
                  setOpen(null);
                  box.current?.querySelector("button")?.focus({ preventScroll: true });
                }}
                className={`flex min-h-10 w-full items-center gap-3 px-2.5 text-left text-[16px] transition-colors pointer-coarse:min-h-11 ${on ? "bg-[color-mix(in_oklab,var(--tone),var(--color-ink)_74%)] font-bold text-paper" : "text-soft hover:bg-panel hover:text-paper focus-visible:bg-panel"}`}
                style={{ "--tone": isField(value) ? fieldColor(value) : "var(--color-faint)" } as React.CSSProperties}
              >
                {isField(value) && <Square field={value} />}
                <span className="flex-1">{name}</span>
                <svg aria-hidden="true" width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="currentColor" strokeWidth="1.8" className={on ? "" : "invisible"}>
                  <path d="M1 5.2 4.4 8.6 11 1.4" />
                </svg>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const BOXED = "flex min-h-11 w-full items-center gap-3 border border-rule bg-ink px-3 py-2 text-left text-[16px] text-paper outline-none transition-colors hover:border-accent focus-visible:border-accent aria-expanded:border-accent disabled:opacity-40";
const Chevron = () => (
  <svg aria-hidden="true" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0 text-muted">
    <path d="m1 1 4 4 4-4" />
  </svg>
);

// boxed: a setting in a form, not a word in a line of filters.
export function Pick({ label, value, onPick, options, boxed = false, disabled }: { label: string; value: string; onPick: (value: string) => void; options: Options; boxed?: boolean; disabled?: boolean }) {
  return (
    <Drop label={label} chosen={[value]} options={options} onPress={onPick} wide={boxed} disabled={disabled} look={boxed ? BOXED : "calm-pick flex items-center gap-2 whitespace-nowrap"}>
      {isField(value) && <Square field={value} className="h-2.5! w-2.5!" />}
      <span className={`truncate ${boxed ? "flex-1" : ""}`}>{options.find(([v]) => v === value)?.[1] ?? label.toLowerCase()}</span>
      {boxed && <Chevron />}
    </Drop>
  );
}

// The fields a paper is in, in the order they were pressed: the first is its color.
const ALL: Options = FIELDS.map((f) => [f, f.toLowerCase()] as const);
export function Fields({ value, onChange, disabled }: { value: string[]; onChange: (fields: string[]) => void; disabled?: boolean }) {
  return (
    <Drop
      many
      label="Fields"
      chosen={value}
      options={ALL}
      disabled={disabled}
      onPress={(f) => onChange(value.includes(f) ? value.filter((x) => x !== f) : [...value, f])}
      look={BOXED}
    >
      <span className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
        {value.length === 0 && <span className="text-soft">choose fields</span>}
        {value.map((f) => (
          <span key={f} className="flex items-center gap-2">
            <Square field={f} />
            {f.toLowerCase()}
          </span>
        ))}
      </span>
      <Chevron />
    </Drop>
  );
}

// A post's fields, said in their colors. (The first alone, for one that has one.)
export function FieldNames({ fields, plain = false }: { fields: string[]; plain?: boolean }) {
  return fields.map((f) => (
    <span key={f} style={{ color: plain ? undefined : fieldColor(f) }}>
      {f.toLowerCase()}
    </span>
  ));
}
