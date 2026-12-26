"use client";

import { useEffect, useRef } from "react";
import BraceInput from "@/components/BraceInput";
import { useTypedEarly } from "@/lib/useTypedEarly";
import { FOCUS_SEARCH } from "@/components/Shortcuts";

// Discover's search, written like a command: \search{…}. "/" jumps to it from anywhere on the page; Esc clears it.
export default function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  useTypedEarly(input, value, onChange);

  // "/" pressed on another page (components/Shortcuts.tsx) came here to search: the cursor waits in the box.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(FOCUS_SEARCH)) {
        sessionStorage.removeItem(FOCUS_SEARCH);
        input.current?.focus();
      }
    } catch {
      // no storage: nothing was asked
    }
  }, []);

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
    <div role="search" className="w-full sm:w-auto">
      <BraceInput
        command="search"
        id="discover-search"
        type="search"
        inputRef={input}
        value={value}
        onChange={onChange}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            e.currentTarget.blur();
          }
        }}
        placeholder="papers, ideas, people"
        label="Search papers, ideas and people"
        after={
          value ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                input.current?.focus();
              }}
              aria-label="Clear the search"
              className="locus-control locus-icon locus-bare ml-2 shrink-0"
            >
              ×
            </button>
          ) : (
            <kbd title="press / to search" className="locus-kbd ml-2 hidden shrink-0 lg:inline-block">
              /
            </kbd>
          )
        }
      />
    </div>
  );
}
