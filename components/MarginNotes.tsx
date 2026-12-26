"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import Link from "next/link";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import ReportLink from "@/components/ReportLink";
import { MARGIN_MAX, type MarginNote } from "@/lib/social/margin";
import Rose from "@/components/Rose";
import NameFirst from "@/components/NameFirst";
import { NeedsName } from "@/lib/profile/name";
import { say } from "@/lib/say";
import CharCount from "@/components/CharCount";
import { shortDate } from "@/lib/date";
import { whatWentWrong } from "@/lib/wrong";

// One page's margin. A strip down the page's right edge: every note left there shows as its writer's crest,
// at the height it was written; press a crest to read the note. Press an empty spot to write one of your own,
// in at most 140 characters (Fermat's margin was too narrow too).

const CARD = "absolute right-8 z-10 w-[min(264px,calc(100vw-5rem))] -translate-y-1/2 border border-[#d9d9d9] bg-white px-3.5 py-3 text-left text-[#073642] shadow-[0_10px_30px_rgba(0,0,0,0.35)]";
const within = (y: number) => `${Math.min(92, Math.max(8, y * 100))}%`; // a card stays on its page

export type MarginActions = {
  me: string | null; // who's reading (null: signed out)
  canErase: (note: MarginNote) => boolean;
  onAdd: (page: number, y: number, body: string) => Promise<void>;
  onErase: (id: string) => Promise<void>;
};

export default function PageMargin({ page, notes, actions, inset = 0 }: { page: number; notes: MarginNote[]; actions: MarginActions; inset?: number }) {
  const strip = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<number | null>(null); // where the pointer is, as a fraction of the page's height
  const [draft, setDraft] = useState<{ y: number; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null); // the note being read
  const [erasing, setErasing] = useState(false); // pressed erase: asked once more
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false); // pressed "write it" without a public name: asked for one
  const reading = notes.find((n) => n.id === open) ?? null;

  const spot = (e: MouseEvent | PointerEvent) => {
    const box = strip.current?.getBoundingClientRect();
    return box && box.height > 0 ? Math.min(0.985, Math.max(0.015, (e.clientY - box.top) / box.height)) : 0.5;
  };
  // Escape, or a press anywhere else, puts the card away.
  useEffect(() => {
    if (!draft && !open) return;
    const away = (e: globalThis.MouseEvent) => {
      if (!strip.current?.contains(e.target as Node)) {
        setOpen(null);
        if (!busy) setDraft((d) => (d && !d.text.trim() ? null : d));
      }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      setDraft(null);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [draft, open, busy]);

  // Sent here for one of them (/p/<slug>#note-<id>, from a notification): it opens, in view.
  const sent = useRef(false);
  useEffect(() => {
    const id = /^#note-([0-9a-f-]{36})$/.exec(window.location.hash)?.[1];
    if (sent.current || !id || !notes.some((n) => n.id === id)) return;
    sent.current = true;
    const frame = requestAnimationFrame(() => {
      setOpen(id);
      strip.current?.querySelector(`[data-note="${id}"]`)?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [notes]);

  const write = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setError(null);
    try {
      await actions.onAdd(page, draft.y, draft.text);
      setDraft(null);
      say("written in the margin");
    } catch (e) {
      if (e instanceof NeedsName) setNaming(true);
      else setError(whatWentWrong(e, "The note couldn't be written."));
    } finally {
      setBusy(false);
    }
  };
  const erase = async (id: string) => {
    setBusy(true);
    try {
      await actions.onErase(id);
      setOpen(null);
      say("erased");
    } catch {
      setError("That couldn't be erased.");
    } finally {
      setBusy(false);
    }
  };
  const begin = (y: number) => {
    setOpen(null);
    setError(null);
    setDraft({ y, text: "" });
  };

  return (
    <div
      ref={strip}
      data-margin={page}
      style={{ right: inset }} // (px: a phone shows the page without its white margins)
      className="absolute inset-y-0 z-[5] w-7 cursor-copy transition-colors hover:bg-[rgba(181,137,0,0.07)]"
      onPointerMove={(e) => e.pointerType === "mouse" && setGhost(spot(e))}
      onPointerLeave={() => setGhost(null)}
      onClick={(e) => e.target === e.currentTarget && begin(spot(e))}
    >
      {/* where a note would go */}
      {ghost !== null && !draft && !reading && (
        <span aria-hidden="true" className="pointer-events-none absolute right-1 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-dashed border-[#b58900] text-[12px] leading-none text-[#b58900]" style={{ top: `${ghost * 100}%` }}>
          +
        </span>
      )}

      {notes.map((note) => (
        <button
          key={note.id}
          data-note={note.id}
          type="button"
          aria-describedby={open === note.id ? `note-${note.id}` : undefined}
          onClick={() => {
            setDraft(null);
            setErasing(false);
            setOpen(open === note.id ? null : note.id);
          }}
          aria-expanded={open === note.id}
          aria-label={`A note in the margin by ${note.authorName}`}
          title={`${note.authorName}: ${note.body}`}
          className={`absolute right-1 -translate-y-1/2 cursor-pointer rounded-full transition-transform hover:scale-125 ${open === note.id ? "scale-125 ring-2 ring-[#b58900]" : ""}`}
          style={{ top: `${note.y * 100}%` }}
        >
          <CrestMark seed={note.authorId} size={20} />
        </button>
      ))}
      {/* (for the keyboard: nothing to see until it's focused, then a label in the margin) */}
      <button type="button" onClick={() => begin(0.5)} className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:right-1 focus-visible:top-1 focus-visible:z-10 focus-visible:bg-ink focus-visible:px-2 focus-visible:py-1.5 focus-visible:font-mono focus-visible:text-[12.5px] focus-visible:text-paper">
        write a note in the margin of page {page}
      </button>

      {/* a note, read */}
      {reading && (
        <div id={`note-${reading.id}`} role="note" className={`${CARD} cursor-auto`} style={{ top: within(reading.y) }} onClick={(e) => e.stopPropagation()}>
          <p className="text-[16.5px] italic leading-snug [overflow-wrap:anywhere]">
            <MathText inline text={reading.body} />
          </p>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-2 font-mono text-[12px] text-[#5b6b70]">
            <span>
              —{" "}
              <Link href={`/u/${reading.authorId}`} className="text-[#5b6b70] underline-offset-2 hover:underline">
                {reading.authorName}
              </Link>,{" "}
              {shortDate(reading.createdAt)}
            </span>
            {actions.me && actions.me !== reading.authorId && (
              <span className="[--color-muted:#5b6b70] [--color-paper:#073642] [--color-rule:#c9c9c9]">
                <ReportLink small kind="margin note" targetId={reading.id} paperId={reading.paperId} />
              </span>
            )}
            {actions.canErase(reading) && (
              <button type="button" onClick={() => (erasing ? erase(reading.id) : setErasing(true))} disabled={busy} className="ml-auto text-[#5b6b70] underline-offset-2 transition-colors hover:text-error hover:underline">
                {erasing ? "erase for good" : "erase"}
              </button>
            )}
          </p>
          {error && <p className="mt-1 font-mono text-[12px] text-[#9b1c1c]">{error}</p>}
        </div>
      )}

      {/* a note, being written */}
      {draft &&
        (actions.me && naming ? (
          // (the site's own colors: it's the same line as everywhere else, on a card of its own)
          <div className="absolute right-1 w-[250px] cursor-auto border border-rule bg-ink p-4" style={{ top: within(draft.y) }} onClick={(e) => e.stopPropagation()}>
            <NameFirst onCancel={() => setNaming(false)} then={() => (setNaming(false), write())} />
          </div>
        ) : actions.me ? (
          <form
            className={`${CARD} cursor-auto`}
            style={{ top: within(draft.y) }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              write();
            }}
          >
            <textarea
              value={draft.text}
              onChange={(e) => setDraft({ y: draft.y, text: e.target.value.replace(/\n/g, " ").slice(0, MARGIN_MAX) })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  write();
                }
              }}
              rows={3}
              autoFocus
              placeholder="a note in the margin, for everyone…"
              aria-label={`A note in the margin of page ${page}`}
              className="w-full resize-none border-0 bg-transparent p-0 text-[16.5px] italic leading-snug text-[#073642] outline-none placeholder:text-[#76705c]"
            />
            <div className="mt-2 flex items-center gap-2.5 border-t border-[#e4dcc4] pt-2 font-mono text-[12px]">
              <CharCount length={draft.text.length} max={MARGIN_MAX} className="text-[#5b6b70]" />
              <button type="submit" disabled={busy || !draft.text.trim()} className="ml-auto border border-[#073642] bg-[#073642] px-2 py-1 text-white transition-opacity disabled:opacity-40">
                {busy ? <Rose /> : "write it"}
              </button>
              <button type="button" onClick={() => setDraft(null)} className="text-[#5b6b70] underline-offset-2 hover:underline">
                cancel
              </button>
            </div>
            {draft.text.length >= MARGIN_MAX && <p className="mt-1.5 font-mono text-[12px] text-[#5b6b70]">% this margin is too narrow to contain more.</p>}
            {error && <p className="mt-1.5 font-mono text-[12px] text-[#9b1c1c]">{error}</p>}
          </form>
        ) : (
          <div className={`${CARD} cursor-auto`} style={{ top: within(draft.y) }} onClick={(e) => e.stopPropagation()}>
            <p className="mt-2 font-mono text-[12px]">
              <Link href="/sign-in" className="text-[#7a5c00] underline-offset-2 hover:underline">
                sign in to write here
              </Link>
            </p>
          </div>
        ))}
    </div>
  );
}
