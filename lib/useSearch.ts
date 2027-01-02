"use client";

import { useEffect, useState } from "react";
import { PAGE, writeFilters, type Filters, type Hit, type Results } from "@/lib/searchResults";
import { useHidden } from "@/lib/settings/useMuted";

// Asking /api/search. An answer is kept for this visit, so going back over what was typed doesn't ask again.
const kept = new Map<string, Results>();
async function ask(address: string, signal?: AbortSignal): Promise<Results> {
  const have = kept.get(address);
  if (have) return have;
  const res = await fetch(address, { signal });
  if (!res.ok) throw new Error(`search answered ${res.status}`);
  const found = (await res.json()) as Results;
  if (kept.size > 60) kept.clear();
  kept.set(address, found);
  return found;
}

// What matches, asked a moment after the last key. The last answer stays while the next one is on its way (`stale`),
// so results change in place. f: null asks nothing.
export function useSearch(f: Partial<Filters> | null, most = PAGE, wait = 140) {
  const words = f ? writeFilters(f) : null;
  const address = words === null ? null : `/api/search?${words}${words && "&"}most=${most}`;
  const [got, setGot] = useState<{ address: string; results: Results } | null>(null);
  const [failed, setFailed] = useState<string | null>(null); // the address that couldn't be answered
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (address === null) return;
    const stop = new AbortController();
    const timer = window.setTimeout(
      () => {
        ask(address, stop.signal)
          .then((results) => {
            if (stop.signal.aborted) return;
            setFailed(null);
            setGot({ address, results });
          })
          .catch(() => !stop.signal.aborted && setFailed(address));
      },
      kept.has(address) ? 0 : wait,
    );
    return () => {
      stop.abort();
      window.clearTimeout(timer);
    };
  }, [address, wait, again]);

  // The next page, added under the ones here.
  const [adding, setAdding] = useState(false);
  async function more() {
    if (!got || !address || adding) return;
    setAdding(true);
    try {
      const next = await ask(`${got.address}&skip=${got.results.hits.length}`);
      setGot((now) => {
        if (now?.address !== got.address) return now;
        const have = new Set(now.results.hits.map((h) => h.id));
        const results = { ...now.results, hits: [...now.results.hits, ...next.hits.filter((h) => !have.has(h.id))] };
        kept.set(now.address, results);
        return { ...now, results };
      });
      setFailed(null);
    } catch {
      setFailed(address);
    }
    setAdding(false);
  }
  return { results: address === null ? null : (got?.results ?? null), stale: got?.address !== address, failed: failed !== null && failed === address, retry: () => (setFailed(null), setAgain((n) => n + 1)), more, adding };
}

// Without what you've muted or blocked.
export function useShown() {
  const hidden = useHidden();
  return (hits: Hit[]) => (hidden.any ? hits.filter((h) => !hidden.person(h.authorId) && !hidden.words(`${h.title}\n${h.line}`)) : hits);
}
export const hrefOf = (h: Hit) => (h.kind === "paper" ? `/p/${h.slug}` : `/discover#post-${h.id}`);
export const kindOf = (h: Hit) => (h.kind === "paper" ? "paper" : h.title.trim().endsWith("?") ? "question" : "idea");
