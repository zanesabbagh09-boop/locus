"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import MiniLocus from "@/components/MiniLocus";
import { documentStore } from "@/lib/documents";
import { texToPlain } from "@/lib/tex/plain";

// What fills the middle of the sidebar: the documents you were last writing, the plant of everything (small), and a tip.

type Recent = { id: string; title: string; at: number };
// Kept for a little while: the sidebar is drawn again on every page, and the list rarely changes.
let remembered: { at: number; list: Recent[] } | null = null;

function ago(ms: number, now: number) {
  const min = Math.round((now - ms) / 60_000);
  if (min < 2) return "now";
  if (min < 60) return `${min}m`;
  if (min < 60 * 24) return `${Math.round(min / 60)}h`;
  if (min < 60 * 24 * 14) return `${Math.round(min / (60 * 24))}d`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
}

// The three documents you edited last, to pick up where you left off.
export function SidebarRecent() {
  const [state, setState] = useState<{ list: Recent[]; now: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const show = (list: Recent[]) => !cancelled && setState({ list, now: Date.now() });
    if (remembered && Date.now() - remembered.at < 20_000) {
      const list = remembered.list;
      const frame = requestAnimationFrame(() => show(list));
      return () => cancelAnimationFrame(frame);
    }
    documentStore
      .list()
      .then((docs) => {
        const list = docs.slice(0, 3).map((d) => ({ id: d.id, title: texToPlain(d.metadata.title).trim() || "Untitled", at: d.updatedAt }));
        remembered = { at: Date.now(), list };
        show(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  if (!state || state.list.length === 0) return null;
  return (
    <div className="mt-8">
      <p className="font-mono text-[12px] text-faint">% keep writing</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {state.list.map((d) => (
          <li key={d.id}>
            <Link href={`/documents/${d.id}`} className="group flex items-baseline gap-2 text-[15px] leading-6 text-soft transition-colors hover:text-paper">
              <span className="min-w-0 flex-1 truncate underline-offset-4 group-hover:underline">{d.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-faint">{ago(d.at, state.now)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}


// The plant of everything, small (the same data as \locus): a ring marks where the page you're on lives
// on it. Press it for the whole map. Only when the window is tall enough, and not on the map's own page.
export function SidebarBloom() {
  const [at, setAt] = useState<{ path: string; tall: boolean } | null>(null);
  const [room, setRoom] = useState(false); // is there room for it under what's above? (it takes what's left)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(min-height: 820px) and (min-width: 1024px)");
    const read = () => setAt({ path: window.location.pathname, tall: media.matches });
    const frame = requestAnimationFrame(read);
    media.addEventListener("change", read);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", read);
    };
  }, []);
  const wanted = !!at?.tall && !at.path.startsWith("/locus");
  useEffect(() => {
    const el = box.current;
    if (!el || !wanted) return;
    const measured = new ResizeObserver(() => setRoom(el.clientHeight >= 112));
    measured.observe(el);
    return () => measured.disconnect();
  }, [wanted]);
  if (!wanted || !at) return null;
  return (
    <div ref={box} className="mt-4 hidden max-h-[176px] min-h-0 flex-1 flex-col overflow-hidden [@media(min-height:820px)]:flex">
      {room && (
        <Link href="/locus" title="The locus of everything. The ring is where this page is on it." className="group flex min-h-0 flex-1 flex-col">
          <MiniLocus path={at.path} detail={0.2} speed={0.7} className="min-h-0 w-full flex-1 border border-rule bg-black transition-colors group-hover:border-accent" />
          <span className="mt-1.5 shrink-0 font-mono text-[11.5px] text-faint transition-colors group-hover:text-accent">% you are here · \locus →</span>
        </Link>
      )}
    </div>
  );
}
