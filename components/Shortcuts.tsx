"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toggleSaved } from "@/lib/social/saves";

// The site's keys. "?" shows them on a hairline sheet; Esc closes it. "/" goes to Discover's search (on Discover,
// SearchBox takes it itself); g then d, l or w goes to \discover, \later or \write; c starts a new document. j and k
// step through the papers and ideas on a page (anything with data-post-key), ↵ opens the one you're on and l keeps it.
// None of them fires while you're typing (a text box, the LaTeX editor, the command line), with a modifier held,
// or inside another site's frame (/embed).

const KEYS: { keys: string[]; what: string }[] = [
  { keys: ["?"], what: "these keys" },
  { keys: ["/"], what: "search" },
  { keys: ["j"], what: "the next paper or idea" },
  { keys: ["k"], what: "the one before" },
  { keys: ["↵"], what: "open it" },
  { keys: ["l"], what: "\\readlater" },
  { keys: ["g", "d"], what: "\\discover" },
  { keys: ["g", "l"], what: "\\later" },
  { keys: ["g", "w"], what: "\\write" },
  { keys: ["c"], what: "\\create, a new document" },
  { keys: ["\\"], what: "the command line (or ⌘K)" },
  { keys: ["esc"], what: "close" },
];
const GO: Record<string, string> = { d: "/", l: "/later", w: "/library" };
export const FOCUS_SEARCH = "locus-focus-search"; // (sessionStorage: SearchBox focuses itself when it finds this)

// Is the reader typing somewhere? (The same test the command line uses.)
function typingIn(el: Element | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  return !!e.closest?.(".monaco-editor") || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable || !!e.closest?.('[role="textbox"], [role="combobox"], [role="searchbox"]');
}

// The row a key is about: the one holding the focus, else the one pointed at, else the page's own paper.
// (Pages you were just on stay in the document, hidden: only what's on screen counts.)
const ROW = "[data-post-key]";
const onScreen = (what: string) => [...document.querySelectorAll<HTMLElement>(what)].filter((el) => el.checkVisibility());
const rowNow = () => document.activeElement?.closest<HTMLElement>(ROW) ?? onScreen(`${ROW}:hover`).at(-1) ?? onScreen("[data-page-key]")[0];
function step(by: 1 | -1) {
  const rows = onScreen(ROW);
  const at = rows.indexOf(document.activeElement?.closest<HTMLElement>(ROW) as HTMLElement);
  const next = at >= 0 ? rows[at + by] : by === 1 ? (rows.find((r) => r.getBoundingClientRect().top >= 0) ?? rows[0]) : rows.findLast((r) => r.getBoundingClientRect().top < 0);
  if (!next) return;
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: next.offsetHeight > window.innerHeight * 0.8 ? "start" : "center" });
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
      if (key === "j" || key === "k") return step(key === "j" ? 1 : -1);
      if (key === "l") {
        const row = rowNow();
        const [kind, id] = (row?.dataset.postKey ?? row?.dataset.pageKey ?? "").split(/:(.*)/);
        if (id && (kind === "paper" || kind === "idea")) void toggleSaved(kind, id);
        return;
      }
      if (key === "Enter" && document.activeElement?.matches(ROW)) return document.activeElement.querySelector<HTMLElement>("[data-open]")?.click();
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
