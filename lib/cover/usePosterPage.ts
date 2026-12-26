"use client";
// Keeps a poster cover's page in step with its settings: whenever the words, the look, the picture or the paper's
// shape change, the poster is drawn again at page size, stored with the paper's images, and its name written into
// the cover's block (cover.ts), where \includegraphics puts it on page 1. It runs in the editor whether or not the
// \cover panel is open, so a new title reaches the cover too.
//
// The page is a stored image, so it needs an account. Without one the PDF keeps the stand-in cover and the panel
// says why; the poster can still be saved as a picture from the panel.
import { useEffect, useRef, useState } from "react";
import { addDrawnImage, deleteImage, loadImage } from "@/lib/images/store";
import { posterSpec, type Cover, type PaperColors } from "./cover";
import { pageSize } from "./poster";
import { posterPicture, renderPoster } from "./renderPoster";

// Two 32-bit FNV-1a hashes of a string, as 14 letters and digits: the same poster always gives the same one.
function fingerprint(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ (c + i), 0x811c9dc5);
  }
  return (a >>> 0).toString(36).padStart(7, "0") + (b >>> 0).toString(36).padStart(7, "0");
}

export type PosterPage = { status: "off" | "drawing" | "ready" | "signin" | "error"; message: string };
const OFF: PosterPage = { status: "off", message: "" };

export function usePosterPage({
  cover,
  title,
  author,
  pageColor,
  textColor,
  pageAspect,
  documentId,
  ready,
  onPage,
}: {
  cover: Cover | null;
  title: string;
  author: string;
  pageColor: PaperColors["page"]; // the paper's own, from \design
  textColor: PaperColors["text"];
  pageAspect: number; // the paper's width / height
  documentId: string;
  ready: boolean; // the draft is loaded (nothing is drawn or stored before that)
  onPage: (page: string, of: string) => void; // write the page's name, and what it was drawn from, into the cover
}): PosterPage {
  const [state, setState] = useState<PosterPage>(OFF);
  const spec = cover ? posterSpec(cover, { title, author, colors: { page: pageColor, text: textColor } }) : null;
  const picture = cover?.picture ?? null;
  // What the page is drawn from. The same words and look on the same paper shape: the same page.
  const drawnFrom = spec ? JSON.stringify([spec, picture, Math.round(pageAspect * 1000)]) : "";
  const of = drawnFrom ? fingerprint(drawnFrom) : ""; // (short: it's kept in the paper's source)
  const page = cover?.page ?? null;
  const pageOf = cover?.pageOf ?? "";
  const done = useRef<{ of: string; name: string; told: number } | null>(null); // the last page stored here
  const write = useRef(onPage);
  useEffect(() => {
    write.current = onPage;
  });

  useEffect(() => {
    if (!ready || !of) return;
    let cancelled = false;
    const current = !!page && pageOf === of;
    const timer = setTimeout(
      async () => {
        try {
          if (current && page) {
            // (the file can be gone: an undo brings back an older cover, whose page was replaced)
            const there = await loadImage(documentId, page).then(() => true, () => false);
            if (cancelled) return;
            if (there) return setState({ status: "ready", message: "" });
          }
          // Stored a moment ago but not yet in the source (the editor wasn't ready to take it): say it again.
          if (done.current && done.current.of === of && done.current.name !== page && done.current.told < 3) {
            done.current.told++;
            return write.current(done.current.name, of);
          }
          setState({ status: "drawing", message: "" });
          const spec = JSON.parse(drawnFrom)[0];
          const bitmap = await posterPicture(documentId, picture);
          const blob = await renderPoster(spec, bitmap, pageSize(pageAspect));
          bitmap?.close();
          if (cancelled) return;
          const stored = await addDrawnImage(documentId, blob, "jpg", !!page);
          if (cancelled) {
            deleteImage(documentId, stored.name).catch(() => {}); // (already out of date: a newer one is coming)
            return;
          }
          done.current = { of, name: stored.name, told: 1 };
          write.current(stored.name, of);
          if (page) deleteImage(documentId, page).catch(() => {}); // the one it replaces
        } catch (e) {
          if (cancelled) return;
          const message = e instanceof Error ? e.message : "The cover couldn't be saved.";
          setState({ status: /sign in/i.test(message) ? "signin" : "error", message });
        }
      },
      current ? 0 : 1200, // (while typing or dragging: once it's been still for a moment)
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, of, drawnFrom, page, pageOf, picture, pageAspect, documentId]);

  return ready && of ? state : OFF; // (no poster: nothing to say, whatever the last one's state was)
}
