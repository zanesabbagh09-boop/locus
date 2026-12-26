"use client";

import { useSyncExternalStore } from "react";
import { currentMuted, NO_MUTES, subscribeMuted, wordFilter, type Muted } from "./people";

const SERVER = { ready: false, me: null, muted: NO_MUTES };
// What you've muted and blocked, kept up to date.
export const useMuted = () => useSyncExternalStore(subscribeMuted, currentMuted, () => SERVER);

// Is this author (or this text) hidden from you? Accounts you muted or blocked, and the muted words.
export function useHidden() {
  return hiddenBy(useMuted().muted);
}
// (the same, for inside a memo: `muted` stays the same object until it changes)
export function hiddenBy(muted: Muted) {
  const people = new Set([...muted.accounts.map((a) => a.accountId), ...muted.blocked]);
  const words = wordFilter(muted.words.map((w) => w.word));
  return { person: (id: string | null | undefined) => !!id && people.has(id), words, any: people.size > 0 || muted.words.length > 0 };
}
