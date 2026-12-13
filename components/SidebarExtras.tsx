"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { documentStore } from "@/lib/documents";
import { texToPlain } from "@/lib/tex/plain";

// The documents you were last writing: "keep writing", under \\write in the top bar and on the \\write page.
// (SidebarRecent is the old sidebar's list; nothing shows it now.)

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
      <p className="font-mono text-[12px] text-muted">% keep writing</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {state.list.map((d) => (
          <li key={d.id}>
            <Link href={`/documents/${d.id}`} className="group flex items-baseline gap-2 text-[15px] leading-6 text-soft transition-colors hover:text-paper">
              <span className="min-w-0 flex-1 truncate underline-offset-4 group-hover:underline">{d.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-muted">{ago(d.at, state.now)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// The same three, as rows of the menu under \\write (components/SiteHeader.tsx). Nothing at all when there are none.
export function RecentDrafts() {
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
    <>
      <p className="locus-eyebrow locus-drop-label mt-1 border-t border-rule pt-3">keep writing</p>
      {state.list.map((d) => (
        <Link key={d.id} href={`/documents/${d.id}`} className="locus-drop-row">
          <span className="min-w-0 flex-1 truncate font-sans text-[14.5px]">{d.title}</span>
          <span className="shrink-0 text-[11px] text-muted">{ago(d.at, state.now)}</span>
        </Link>
      ))}
    </>
  );
}
