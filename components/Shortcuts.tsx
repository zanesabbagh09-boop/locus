"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useModal } from "@/lib/keyboard";
import { onDiscover } from "@/lib/home";
import { toggleSaved } from "@/lib/social/saves";

// The site's keys. "?" shows them on a hairline sheet; Esc closes it. "/" goes to the bar's search
// (components/BarSearch.tsx); g then d, l or w goes to \discover, \later or \write; c starts a new document. j and k
// step through the papers and ideas on a page (anything with data-post-key), ↵ opens the one you're on, l keeps it and b builds on it. s asks you a question at random (\spark).
// None of them fires while you're typing (a text box, the LaTeX editor, the command line), with a modifier held,
// or inside another site's frame (/embed).

const KEYS: { keys: string[]; what: string }[] = [
  { keys: ["?"], what: "these keys" },
  { keys: ["/"], what: "search" },
  { keys: ["j"], what: "the next paper, idea or page" },
  { keys: ["k"], what: "the one before" },
  { keys: ["↵"], what: "open it" },
  { keys: ["l"], what: "\\readlater" },
  { keys: ["b"], what: "\\buildon" },
  { keys: ["s"], what: "\\spark, a question at random" },
  { keys: ["u"], what: "undo, while it's offered" },
  { keys: ["g", "d"], what: "\\discover" },
  { keys: ["g", "l"], what: "\\later" },
  { keys: ["g", "w"], what: "\\write" },
  { keys: ["c"], what: "\\create, a new document" },
  { keys: ["\\"], what: "the command line (or ⌘K)" },
  { keys: ["esc"], what: "close" },
];
const EDITOR_KEYS: typeof KEYS = [
  { keys: ["⌘", "↵"], what: "\\compile" },
  { keys: ["⌥", "↵"], what: "show this line in the pdf" },
  { keys: ["⌘", "B"], what: "bold" },
  { keys: ["⌘", "I"], what: "italic" },
  { keys: ["⌘", "⇧", "F"], what: "only the text" },
  { keys: ["esc", "tab"], what: "out of the text" },
];
const GO: Record<string, string> = { d: "/discover", l: "/later", w: "/library" };
// One-letter keys can be turned off (for speech input, or a keyboard that gets knocked): kept in this browser.
const OFF = "locus-keys-off";
const lettersOff = () => {
  try {
    return localStorage.getItem(OFF) === "1";
  } catch {
    return false;
  }
};
const setLettersOff = (off: boolean) => {
  try {
    if (off) localStorage.setItem(OFF, "1");
    else localStorage.removeItem(OFF);
  } catch {
    // no storage: they stay on
  }
};

// Is the reader typing somewhere? (The same test the command line uses.)
function typingIn(el: Element | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  return !!e.closest?.(".monaco-editor") || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable || !!e.closest?.('[role="textbox"], [role="combobox"], [role="searchbox"]');
}

// The row a key is about: the one pointed at if the mouse moved last, the one holding the focus if a key did, else the
// page's own paper. (Focus alone isn't enough: a post hands it back to its button, and the reader has since moved on.)
// (Pages you were just on stay in the document, hidden: only what's on screen counts.)
const ROW = "[data-post-key]";
const onScreen = (what: string) => [...document.querySelectorAll<HTMLElement>(what)].filter((el) => el.checkVisibility());
let pointing = false;
const rowNow = () => {
  const [held, under] = [document.activeElement?.closest<HTMLElement>(ROW), onScreen(`${ROW}:hover`).at(-1)];
  return (pointing ? (under ?? held) : (held ?? under)) ?? onScreen("[data-page-key]")[0];
};
function step(by: 1 | -1) {
  const rows = onScreen(ROW);
  if (rows.length === 0) {
    // a paper: its next page, or the one before
    const pages = onScreen("[data-page]");
    const tops = pages.map((p) => p.getBoundingClientRect().top - 130); // (under the two bars)
    const to = by === 1 ? pages[tops.findIndex((t) => t > 8)] : pages[tops.findLastIndex((t) => t < -8)];
    if (to) window.scrollBy({ top: to.getBoundingClientRect().top - 124 });
    return;
  }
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
  const [off, setOff] = useState(false); // (as shown on the sheet; the keys read it where it's kept)

  useEffect(() => {
    let g = 0; // when "g" was pressed: the next key within a second and a bit says where
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || window.location.pathname.startsWith("/embed")) return;
      if (e.key === "Escape") return setOpen(false);
      if (typingIn(e.target as Element) || (e.key !== "?" && lettersOff()) || document.querySelector('[role="dialog"][aria-modal="true"]:not([data-keys])')) return;
      const key = e.key;
      if (key === "?") {
        e.preventDefault();
        setOff(lettersOff());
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
      if (key === "j" || key === "k") return ((pointing = false), step(key === "j" ? 1 : -1));
      if (key === "l") {
        const row = rowNow();
        const [kind, id] = (row?.dataset.postKey ?? row?.dataset.pageKey ?? "").split(/:(.*)/);
        if (id && (kind === "paper" || kind === "idea")) void toggleSaved(kind, id);
        return;
      }
      if (key === "b") {
        const build = rowNow()?.querySelector<HTMLElement>('[data-action="build on"]');
        if (build) e.preventDefault(); // (or the box it opens starts with a b in it)
        return build?.click();
      }
      if (key === "s") {
        e.preventDefault();
        setOpen(false);
        if (onDiscover()) window.location.hash = "spark";
        else router.push("/discover#spark");
        return;
      }
      if (key === "u") return document.querySelector<HTMLElement>("[data-toast]")?.click();
      if (key === "Enter" && document.activeElement?.matches(ROW)) return document.activeElement.querySelector<HTMLElement>("[data-open]")?.click();
      if (key === "c") {
        e.preventDefault();
        setOpen(false);
        router.push("/create");
      } else if (key === "/") {
        e.preventDefault();
        setOpen(false);
        const own = onScreen("#page-search")[0]; // (/search has the box in the page)
        if (own) return own.focus();
        const box = onScreen("[data-topbar] .locus-find")[0];
        const input = box?.querySelector<HTMLInputElement>("[data-bar-search]");
        if (!input) return router.push("/search"); // (a page with no bar: the editor)
        if (input.checkVisibility()) input.focus();
        else box.querySelector("button")?.click();
      }
    };
    // (a page scrolled by j brings a row under a still mouse: only a real move counts)
    const onMove = (e: PointerEvent) => void ((e.movementX || e.movementY) && (pointing = true));
    const onTab = (e: KeyboardEvent) => void (e.key === "Tab" && (pointing = false));
    window.addEventListener("keydown", onKey);
    window.addEventListener("keydown", onTab, true);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onTab, true);
      window.removeEventListener("pointermove", onMove);
    };
  }, [router]);

  // Open: the sheet takes the focus and keeps it; closed: it goes back where it was.
  useModal(sheet, open);
  useEffect(() => {
    if (open) sheet.current?.focus();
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
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[420px] overflow-y-auto border border-rule bg-ink px-6 pb-5 pt-5 text-paper outline-none"
      >
        <div className="flex items-baseline justify-between">
          <h2 id="keys-title" className="calm-h2">
            <span className="normal-case tracking-normal">{"\\keys"}</span>
          </h2>
          <button type="button" onClick={() => setOpen(false)} className="locus-meta min-h-10 text-muted hover:text-paper">
            esc
          </button>
        </div>
        <dl className="mt-3 border-t border-rule">
          {(document.querySelector("[data-editor]")?.checkVisibility() ? [...EDITOR_KEYS, ...KEYS.filter((k) => /[?\\]|esc/.test(k.keys[0]))] : KEYS).map(({ keys, what }) => (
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
        <p className="locus-meta mt-4 flex items-center justify-between gap-4 text-muted">
          <span>% {off ? "off, but for ? and \\" : "none of them fires while you're typing."}</span>
          <button type="button" onClick={() => (setLettersOff(!off), setOff(!off))} className="locus-link min-h-10 shrink-0 text-soft hover:text-paper">
            turn them {off ? "on" : "off"}
          </button>
        </p>
      </div>
    </div>
  );
}
