"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { Choice } from "@/components/BarResults";
import { searchHref } from "@/lib/searchResults";
import { hrefOf, useSearch, useShown } from "@/lib/useSearch";
import { useTypedEarly } from "@/lib/useTypedEarly";

const BarResults = dynamic(() => import("@/components/BarResults"), { ssr: false });
const ROWS = 6;

// Search, in the bar of every page: \search{…}, with what matches under it as you type. ↑ and ↓ go through it, ↵ opens
// the one picked, or the whole search when none is (/search). "/" puts the cursor here (components/Shortcuts.tsx).
// On a narrow screen it's a magnifying glass, and the box takes the bar's place while it's open.
// `asked`: /search itself, whose words these are; it shows what matches in the page, so nothing opens here.
export type Asked = { q: string; onChange: (q: string) => void };
export default function BarSearch({ asked }: { asked?: Asked }) {
  const router = useRouter();
  const list = useId();
  const frame = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState("");
  const typed = asked ? asked.q : own;
  const setTyped = asked ? asked.onChange : setOwn;
  const [open, setOpen] = useState(false); // the results are showing
  const [out, setOut] = useState(false); // narrow: the box is out
  const [at, setAt] = useState(-1);
  useTypedEarly(input, typed, (q: string) => {
    setTyped(q);
    if (document.activeElement === input.current) setOpen(true);
  });
  const { results, failed } = useSearch(open && !asked && typed.trim() ? { q: typed.trim() } : null, ROWS);
  const shown = useShown();

  const all = searchHref({ q: typed.trim() });
  const choices: Choice[] = !results
    ? []
    : [
        ...results.people.slice(0, 2).map((p) => ({ key: p.id, href: `/u/${p.id}`, person: p })),
        ...shown(results.hits).map((hit) => ({ key: hit.id, href: hrefOf(hit), hit })),
        ...(results.count > ROWS ? [{ key: "all", href: all, all: `all ${results.count} results` }] : []),
      ];

  const shut = useCallback(() => {
    setOpen(false);
    setOut(false);
    setAt(-1);
  }, []);
  useEffect(() => {
    if (!open && !out) return;
    const away = (e: Event) => {
      if (e.target instanceof Node && !frame.current?.contains(e.target)) shut();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, out, shut]);

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (choices.length === 0) return;
      e.preventDefault();
      setAt((i) => (e.key === "ArrowDown" ? (i + 1) % choices.length : i <= 0 ? choices.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (asked) return input.current?.blur();
      const to = choices[at]?.href ?? (typed.trim() ? all : "/search");
      shut();
      input.current?.blur();
      router.push(to);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      // the first press closes the list and clears it, still in the box; with nothing left to close, it leaves
      const something = open && typed !== "" && !asked;
      if (something) setTyped("");
      shut();
      if (!something) input.current?.blur();
    }
  }

  return (
    <div
      ref={frame}
      role="search"
      className={`locus-find ${asked ? "max-lg:hidden!" : ""}`}
      data-out={out || undefined}
      onBlur={(e) => {
        if (e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) shut();
      }}
    >
      <button
        type="button"
        aria-label="Search"
        aria-expanded={out}
        className="locus-control locus-icon locus-find-open"
        onClick={() => {
          setOut(true);
          requestAnimationFrame(() => input.current?.focus());
        }}
      >
        <svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <circle cx="7.6" cy="7.6" r="4.9" />
          <path d="M11.2 11.2l4.3 4.3" strokeLinecap="round" />
        </svg>
      </button>
      <div className="locus-find-box">
        <span aria-hidden="true" className="shrink-0">
          {"\\search{"}
        </span>
        <input
          ref={input}
          data-bar-search
          type="search"
          role="combobox"
          aria-expanded={open && choices.length > 0}
          aria-controls={list}
          aria-autocomplete="list"
          aria-activedescendant={at >= 0 && choices[at] ? `${list}-${at}` : undefined}
          aria-label="Search papers, ideas and people"
          placeholder="papers, ideas, people"
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setOpen(true);
            setAt(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        <span aria-hidden="true" className="shrink-0">
          {"}"}
        </span>
        <kbd aria-hidden="true" className="locus-kbd locus-find-key">
          /
        </kbd>
        <button type="button" aria-label="Close search" className="locus-control locus-icon locus-bare locus-find-shut" onClick={() => (setTyped(""), shut())}>
          ×
        </button>
      </div>
      {open && !asked && typed.trim() !== "" && (results || failed) && (
        <div className="locus-found">
          <BarResults id={list} choices={choices} at={at} results={results} failed={failed} onPick={shut} onPoint={setAt} />
        </div>
      )}
    </div>
  );
}
