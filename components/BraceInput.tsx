"use client";
// A text box written as a command: \search{papers, ideas, people}, \find{a title, a field}.
// It's as wide as its placeholder or what's typed in it, whichever is longer (in ch: the face is monospaced), up to
// MAX, so the whole placeholder and the closing } always show; on a phone it takes the whole line.
import { type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from "react";

const MAX = 44; // ch: past this, the text scrolls inside the box

export default function BraceInput({
  command,
  value,
  onChange,
  placeholder,
  label,
  id,
  inputRef,
  onKeyDown,
  type = "text",
  after,
  className = "",
}: {
  command: string; // "search" → \search{
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string; // what a screen reader hears
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  type?: "text" | "search";
  after?: ReactNode; // after the }: a clear button, a key hint
  className?: string;
}) {
  const chars = Math.min(MAX, Math.max(placeholder.length, value.length + 1)); // +1 once typing: room for the caret
  return (
    <div className={`group/brace flex min-h-10 w-full min-w-0 items-center font-mono text-[14px] text-muted outline-offset-2 outline-accent has-[input:focus-visible]:relative has-[input:focus-visible]:z-10 has-[input:focus-visible]:outline-2 pointer-coarse:text-base sm:w-auto ${className}`}>
      {/* focus: the braces light up and the text gets an accent underline (the ring is drawn round the whole command, not the input) */}
      <label htmlFor={id} className="shrink-0 cursor-text transition-colors group-has-[input:focus-visible]/brace:text-paper">
        {"\\" + command + "{"}
      </label>
      <input
        ref={inputRef}
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        style={{ "--chars": `${chars}ch` } as CSSProperties}
        className="min-h-10 min-w-0 flex-1 self-stretch border-b border-transparent bg-transparent px-0.5 font-mono text-paper outline-none transition-colors placeholder:text-muted focus-visible:border-accent sm:w-[calc(var(--chars)+0.25rem)] sm:flex-none [&::-webkit-search-cancel-button]:hidden"
      />
      <span className="shrink-0 pl-0.5 transition-colors group-has-[input:focus-visible]/brace:text-paper">{"}"}</span>
      {after}
    </div>
  );
}
