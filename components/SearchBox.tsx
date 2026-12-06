"use client";

import { useEffect, useRef } from "react";

// Discover's search, written like a command: \search{…}. "/" jumps to it from anywhere on the page; Esc clears it.
export default function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return; // typing somewhere else
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex w-full min-w-0 items-baseline font-mono text-[14px] pointer-coarse:text-base" role="search">
      <label htmlFor="discover-search" className="shrink-0 cursor-text">
        <span className="text-muted">{"\\search"}</span>
        <span className="text-faint">{"{"}</span>
      </label>
      <input
        ref={input}
        id="discover-search"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            e.currentTarget.blur();
          }
        }}
        placeholder="papers, ideas, people"
        aria-label="Search papers, ideas and people"
        autoComplete="off"
        spellCheck={false}
        className="w-0 min-w-0 flex-1 bg-transparent px-0.5 text-paper placeholder:text-faint focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <span className="shrink-0 text-faint">{"}"}</span>
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          aria-label="Clear the search"
          className="ml-2 shrink-0 text-faint transition-colors hover:text-paper"
        >
          ×
        </button>
      ) : (
        <kbd aria-hidden="true" className="ml-2 hidden shrink-0 border border-rule px-1 text-[11px] leading-4 text-faint lg:inline">
          /
        </kbd>
      )}
    </div>
  );
}
