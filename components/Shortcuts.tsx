"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// The site's keys. "?" shows them on a hairline sheet; Esc closes it. "/" goes to Discover's search (on Discover,
// SearchBox takes it itself); g then d, l or w goes to \discover, \locus or \write; c starts a new document.
// None of them fires while you're typing (a text box, the LaTeX editor, the command line), with a modifier held,
// or inside another site's frame (/embed).

const KEYS: { keys: string[]; what: string }[] = [
  { keys: ["?"], what: "these keys" },
  { keys: ["/"], what: "search" },
  { keys: ["g", "d"], what: "\\discover" },
  { keys: ["g", "l"], what: "\\locus" },
  { keys: ["g", "w"], what: "\\write" },
  { keys: ["c"], what: "\\create, a new document" },
  { keys: ["h"], what: "on \\locus, show or hide the words" },
  { keys: ["\\"], what: "the command line (or ⌘K)" },
  { keys: ["esc"], what: "close" },
];
const GO: Record<string, string> = { d: "/", l: "/locus", w: "/library" };
export const FOCUS_SEARCH = "locus-focus-search"; // (sessionStorage: SearchBox focuses itself when it finds this)

// Is the reader typing somewhere? (The same test the command line uses.)
export function typingIn(el: Element | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  return !!e.closest?.(".monaco-editor") || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable || !!e.closest?.('[role="textbox"], [role="combobox"], [role="searchbox"]');
}

export default function Shortcuts() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const was = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let g = 0; // when "g" was pressed: the next key within a second and a bit says where
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || window.location.pathname.startsWith("/embed")) return;
      if (e.key === "Escape") return setOpen(false);
      if (typingIn(e.target as Element) || document.querySelector('[role="dialog"][aria-modal="true"]:not([data-keys])')) return;
      const key = e.key;
      if (key === "?") {
        e.preventDefault();
        was.current = document.activeElement as HTMLElement | null;
        setOpen((o) => !o);
        return;
      }
      if (g && Date.now() - g < 1200 && GO[key]) {
        e.preventDefault();
        g = 0;
        setOpen(false);
        router.push(GO[key]);
        return;
      }
      g = key === "g" ? Date.now() : 0;
      if (key === "c") {
        e.preventDefault();
        setOpen(false);
        router.push("/create");
      } else if (key === "/" && !document.getElementById("discover-search")) {
        e.preventDefault();
        setOpen(false);
        try {
          sessionStorage.setItem(FOCUS_SEARCH, "1");
        } catch {
          // no storage: Discover opens without the cursor in its search
        }
        router.push("/");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  // Open: the sheet takes the focus; closed: it goes back where it was.
  useEffect(() => {
    if (open) sheet.current?.focus();
    else was.current?.focus?.();
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-ink/80 p-6" onClick={() => setOpen(false)}>
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="keys-title"
        data-keys
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Tab") e.preventDefault(); // one control: focus stays on the sheet
        }}
        className="w-full max-w-[420px] border border-rule bg-ink px-6 pb-5 pt-5 text-paper outline-none"
      >
        <div className="flex items-baseline justify-between">
          <h2 id="keys-title" className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\keys"}</span>
          </h2>
          <button type="button" onClick={() => setOpen(false)} className="locus-meta min-h-10 text-muted hover:text-paper">
            esc
          </button>
        </div>
        <dl className="mt-3 border-t border-rule">
          {KEYS.map(({ keys, what }) => (
            <div key={what} className="flex items-center justify-between gap-6 border-b border-rule py-2.5">
              <dt className="flex gap-1.5">
                {keys.map((k, i) => (
                  <kbd key={i} className="locus-meta inline-flex min-w-7 justify-center border border-rule-strong px-1.5 text-paper">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="locus-meta text-soft">{what}</dd>
            </div>
          ))}
        </dl>
        <p className="locus-meta mt-4 text-muted">% none of them fires while you&apos;re typing.</p>
      </div>
    </div>
  );
}
