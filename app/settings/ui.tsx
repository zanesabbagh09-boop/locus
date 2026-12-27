"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ERROR } from "@/components/panelUi";
import Rose from "@/components/Rose";
import { whatWentWrong } from "@/lib/wrong";

// The pieces every settings row is made of: a section headed like LaTeX, rows with a label (and at most one short
// line) on the left and the control on the right, and a small mark that says it saved, or what went wrong.

// 16px type in the boxes: phones zoom into anything smaller when you tap it.
export const FIELD =
  "w-full border border-rule bg-transparent px-3 py-2.5 text-[16px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
export const SELECT = `${FIELD} pr-8 font-mono text-[14px] sm:w-60`;

export function Section({ id, cmd, note, children }: { id: string; cmd: string; note: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-[calc(var(--bar-h)+24px)] border-t border-rule pb-6 pt-6">
      <h2 id={`${id}-h`} className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-mono text-[17px] text-paper">{cmd}</span>
        <span className="calm-small">{note}</span>
      </h2>
      <div className="mt-2 flex flex-col">{children}</div>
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
  if (status.state === "saving") return <span className="inline-flex items-center gap-1.5 font-mono text-[13px] text-muted"><Rose label={null} /> saving</span>;
  if (status.state === "saved")
    return (
      <span role="status" className="inline-flex items-center gap-1.5 font-mono text-[13px] text-muted">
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
        <Tag {...(htmlFor ? { htmlFor } : {})} id={labelId} className="block text-[16px] leading-6 text-paper">
          {label}
        </Tag>
        {hint && <p className="mt-0.5 max-w-[52ch] text-[13.5px] leading-5 text-muted">{hint}</p>}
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
    <button type="button" aria-pressed={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="locus-control locus-icon text-[15px]">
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
  const id = useId();
  return (
    <Row label={label} hint={hint} status={status} htmlFor={id}>
      <select id={id} className={SELECT} value={value} disabled={disabled} onChange={(e) => save(() => onSave(e.target.value))}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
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
