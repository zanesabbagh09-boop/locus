"use client";

import Link from "next/link";
import type { SaveState } from "@/lib/documents/openDraft";

const LINK = "text-paper underline underline-offset-4 transition-colors hover:text-accent";

// Under the editor's header while what's on screen isn't stored: why, and the way out of it. Nothing while it's saved.
export default function UnsavedBar({ state, onTheirs, onMine }: { state: SaveState; onTheirs: () => void; onMine: () => void }) {
  if (state.is === "saved" || state.is === "saving") return null;
  return (
    <div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-b border-rule bg-panel px-4 py-2 font-mono text-[12.5px] text-soft sm:px-6">
      {state.is === "offline" ? (
        <span>no connection. keep this tab open: it saves by itself when you&apos;re back.</span>
      ) : state.is === "signed-out" ? (
        <>
          <span>you signed out, so this draft isn&apos;t being saved.</span>
          <Link href="/sign-in" target="_blank" className={LINK}>
            sign in again
          </Link>
        </>
      ) : state.is === "conflict" ? (
        <>
          <span>a newer copy of this draft was saved in another tab.</span>
          <button type="button" onClick={onTheirs} className={LINK}>
            open the newer one
          </button>
          <button type="button" onClick={onMine} className={LINK}>
            keep this one
          </button>
        </>
      ) : state.is === "failed" ? (
        <span>
          this draft isn&apos;t saved: <span className="text-error">{state.why}</span>
        </span>
      ) : null}
    </div>
  );
}
