"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Pick } from "@/components/Pick";
import { fieldColor } from "@/lib/fields";
import { ERROR } from "@/components/panelUi";
import Rose from "@/components/Rose";
import { whatWentWrong } from "@/lib/wrong";

// The pieces every settings row is made of: a section that folds, rows with a label (and at most one short
// line) on the left and the control on the right, and a small mark that says it saved, or what went wrong.

// 16px type in the boxes: phones zoom into anything smaller when you tap it.
export const FIELD =
  "w-full border border-rule bg-transparent min-h-11 px-3 py-2.5 text-[17px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";

// The sections, in the order they're listed, each with its color (the site's eight, round again; the danger zone is red).
// `mine`: only for someone signed in.
export const SECTIONS = [
  { id: "account", name: "account", color: fieldColor("Mathematics"), mine: true },
  { id: "profile", name: "profile", color: fieldColor("Physics"), mine: true },
  { id: "writing", name: "writing", color: fieldColor("Computer Science"), mine: false },
  { id: "appearance", name: "appearance", color: fieldColor("Economics"), mine: false },
  { id: "notifications", name: "notifications", color: fieldColor("Biology"), mine: true },
  { id: "feed", name: "feed", color: fieldColor("Psychology"), mine: true },
  { id: "privacy", name: "privacy", color: fieldColor("Other"), mine: true },
  { id: "blocked", name: "blocked", color: fieldColor("Mathematics"), mine: true },
  { id: "security", name: "security", color: fieldColor("Physics"), mine: true },
  { id: "data", name: "your data", color: fieldColor("Computer Science"), mine: false },
  { id: "danger", name: "danger zone", color: fieldColor("Philosophy"), mine: true },
];
export const OpenSection = createContext(""); // the id of the one on screen

// A section: its name over a line in its color, on screen when it's the one picked. (The others stay on the page unseen,
// so what's half typed in one is still there.)
export function Section({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const open = useContext(OpenSection) === id;
  return (
    <section hidden={!open} aria-labelledby={`${id}-name`} className="locus-toned" style={{ "--tone": SECTIONS.find((s) => s.id === id)?.color } as CSSProperties}>
      <h2 id={`${id}-name`} className="calm-title border-b-2 border-(--tone) pb-3">
        {name}
      </h2>
      <div className="flex flex-col pt-2">{children}</div>
    </section>
  );
}

export type Status = { state: "idle" } | { state: "saving" } | { state: "saved" } | { state: "error"; message: string };

// How a save went, for the row's mark. "saved" goes away after a moment.
export function useSaver() {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function save(job: () => Promise<unknown>) {
    window.clearTimeout(timer.current);
    setStatus({ state: "saving" });
    try {
      await job();
      setStatus({ state: "saved" });
      timer.current = window.setTimeout(() => setStatus({ state: "idle" }), 2500);
      return true;
    } catch (e) {
      setStatus({ state: "error", message: whatWentWrong(e, "That didn't save.") });
      return false;
    }
  }
  return { status, save, setStatus };
}

export function Mark({ status }: { status: Status }) {
  if (status.state === "saving") return <span className="inline-flex items-center gap-1.5 font-mono text-[14px] text-muted"><Rose label={null} /> saving</span>;
  if (status.state === "saved")
    return (
      <span role="status" className="inline-flex items-center gap-1.5 font-mono text-[14px] text-muted">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-paper" /> saved
      </span>
    );
  if (status.state === "error")
    return (
      <span role="alert" className={ERROR}>
        {status.message.charAt(0).toLowerCase() + status.message.slice(1)}
      </span>
    );
  return null;
}

// One setting: what it is on the left, the control on the right. On phones, the control goes under.
export function Row({ label, hint, status, children, htmlFor, labelId, wide = false }: { label: string; hint?: ReactNode; status?: Status; children: ReactNode; htmlFor?: string; labelId?: string; wide?: boolean }) {
  const Tag = htmlFor ? "label" : "span";
  return (
    <div className={`grid items-start gap-x-8 gap-y-2.5 border-t border-rule py-4 first:border-t-0 ${wide ? "" : "sm:grid-cols-[minmax(0,1fr)_auto]"}`}>
      <div className="min-w-0">
        <Tag {...(htmlFor ? { htmlFor } : {})} id={labelId} className="block text-[17px] leading-6 text-paper">
          {label}
        </Tag>
        {hint && <p className="mt-0.5 max-w-[52ch] text-[14.5px] leading-5 text-muted">{hint}</p>}
        {status && status.state !== "idle" && (
          <p className="mt-1">
            <Mark status={status} />
          </p>
        )}
      </div>
      <div className={`min-w-0 ${wide ? "" : "sm:justify-self-end"}`}>{children}</div>
    </div>
  );
}

// On or off, as a square box with a tick.
export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="locus-control locus-icon text-[16px]">
      <span aria-hidden="true" className={on ? "" : "opacity-0"}>
        ✓
      </span>
    </button>
  );
}

// A row that's just on/off, saved the moment it changes.
export function SwitchRow({ label, hint, on, onSave, disabled }: { label: string; hint?: ReactNode; on: boolean; onSave: (on: boolean) => Promise<unknown>; disabled?: boolean }) {
  const { status, save } = useSaver();
  return (
    <Row label={label} hint={hint} status={status}>
      <Switch on={on} label={label} disabled={disabled} onChange={(next) => save(() => onSave(next))} />
    </Row>
  );
}

// Pick one of a few, as a segmented strip, saved at once.
export function ChoiceRow<T extends string>({ label, hint, value, options, onSave, disabled }: { label: string; hint?: ReactNode; value: T; options: { value: T; label: string }[]; onSave: (value: T) => Promise<unknown>; disabled?: boolean }) {
  const { status, save } = useSaver();
  const id = useId();
  return (
    <Row label={label} hint={hint} status={status} labelId={id}>
      <div role="group" aria-labelledby={id} className="locus-tabs">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} disabled={disabled} onClick={() => value !== o.value && save(() => onSave(o.value))} className="locus-control">
            {o.label}
          </button>
        ))}
      </div>
    </Row>
  );
}

// A drop-down, saved at once.
export function SelectRow({ label, hint, value, options, onSave, disabled }: { label: string; hint?: ReactNode; value: string; options: { value: string; label: string }[]; onSave: (value: string) => Promise<unknown>; disabled?: boolean }) {
  const { status, save } = useSaver();
  return (
    <Row label={label} hint={hint} status={status}>
      <div className="w-full sm:w-60">
        <Pick boxed label={label} value={value} disabled={disabled} onPick={(v) => v !== value && save(() => onSave(v))} options={options.map((o) => [o.value, o.label] as const)} />
      </div>
    </Row>
  );
}

// A text box saved a moment after you stop typing, and when you leave it. `check` says what's wrong before saving.
export function TextRow({
  label,
  hint,
  value,
  onSave,
  check,
  placeholder,
  maxLength,
  multiline,
  disabled,
  extra,
  wide,
}: {
  label: string;
  hint?: ReactNode;
  value: string;
  onSave: (value: string) => Promise<unknown>;
  check?: (value: string) => string;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  disabled?: boolean;
  extra?: ReactNode;
  wide?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null); // null: showing what's saved
  const shown = typed ?? value;
  const { status, save, setStatus } = useSaver();
  const timer = useRef<number | undefined>(undefined);
  const id = useId();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function commit(next: string) {
    window.clearTimeout(timer.current);
    if (next.trim() === value.trim()) return setTyped(null);
    const problem = check?.(next.trim()) ?? "";
    if (problem) return setStatus({ state: "error", message: problem });
    save(() => onSave(next.trim())).then((ok) => ok && setTyped(null));
  }
  function type(next: string) {
    setTyped(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(next), 1200);
  }
  const box = multiline ? (
    <textarea id={id} className={`${FIELD} resize-y leading-7`} rows={3} value={shown} maxLength={maxLength} placeholder={placeholder} disabled={disabled} onChange={(e) => type(e.target.value)} onBlur={(e) => commit(e.target.value)} />
  ) : (
    <input
      id={id}
      className={`${FIELD} ${wide ? "" : "sm:w-72"}`}
      value={shown}
      maxLength={maxLength}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => type(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && commit(e.currentTarget.value)}
    />
  );
  return (
    <Row label={label} hint={hint} status={status} htmlFor={id} wide={wide || multiline}>
      {box}
      {extra}
    </Row>
  );
}
