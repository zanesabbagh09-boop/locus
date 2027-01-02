"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { VoteTally } from "@/components/PostActions";
import ListRow, { Fact, fieldOptions, ListBar, Pick, Save } from "@/components/calm/ListRow";
import SiteHeader from "@/components/SiteHeader";
import BraceInput from "@/components/BraceInput";
import CrestMark from "@/components/Crest";
import TexPreview from "@/components/TexPreview";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { fieldFromSlug, fieldSlug, fieldsOf } from "@/lib/fields";
import { even, searchTerms } from "@/lib/search";
import { readFilters, searchHref, type Filters, type Hit, type Sort } from "@/lib/searchResults";
import { hrefOf, useSearch, useShown } from "@/lib/useSearch";
import { useImpressions } from "@/lib/track/useImpressions";
import { markOpened } from "@/lib/social/opened";

// /search: everything published, narrowed by words, field, date, author, figures and code. What's asked is the page's
// address, so a search can be shared, and Back undoes a filter. Results change as you type.
const SORTS: Sort[] = ["relevance", "newest", "top"];
const KINDS = [["", "everything"], ["papers", "papers"], ["ideas", "ideas"]] as const;
const NOTHING = { get: () => null };

export default function SearchPage({ asked }: { asked?: null }) {
  return asked === null ? <Page linked={readFilters(NOTHING)} waiting /> : <Live />;
}
function Live() {
  return <Page linked={readFilters(useSearchParams())} />;
}

function Page({ linked, waiting = false }: { linked: Filters; waiting?: boolean }) {
  // What's asked now. The page leads and the address follows; it's read back when it changes by anything but this page
  // (Back, a link, a search from the bar).
  const [f, setF] = useState(linked);
  const wrote = useRef(new Set<string>());
  const address = searchHref(linked);
  useEffect(() => {
    if (wrote.current.has(address)) return;
    const next = window.setTimeout(() => setF(readFilters(new URLSearchParams(address.split("?")[1] ?? ""))), 0);
    return () => window.clearTimeout(next);
  }, [address]);
  useEffect(() => {
    const back = () => setF(readFilters(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // (typing replaces the address a moment later, so Back leaves the search; a filter is a step of its own, at once)
  function go(change: Partial<Filters>, typing = false) {
    const next = { ...f, ...change };
    setF(next);
    window.clearTimeout(timer.current);
    const write = () => {
      const href = searchHref(next);
      wrote.current.add(href);
      window.history[typing ? "replaceState" : "pushState"](null, "", href);
    };
    if (typing) timer.current = window.setTimeout(write, 250);
    else write();
  }

  const narrowed = [f.from || f.to, f.by, f.figures, f.code].filter(Boolean).length;
  const [open, setOpen] = useState(false);
  const { results, stale, failed, retry, more, adding } = useSearch(waiting ? null : f);
  const shown = useShown();
  const rows = useImpressions("search");
  const terms = searchTerms(results?.meant || f.q);
  const hits = shown(results?.hits ?? []);
  const q = f.q.trim();
  const head = q ? q : "search.";
  useEffect(() => {
    if (!waiting) document.title = q ? `${q}, search | locus` : "search | locus";
  }, [q, waiting]);

  return (
    <>
      <SiteHeader asked={{ q: f.q, onChange: (q) => go({ q }, true) }} />
      <main className="calm-page min-h-dvh flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className={`locus-head line-clamp-2 [overflow-wrap:anywhere] ${q ? "lowercase" : ""}`}>
            {q && <span className="sr-only">Results for </span>}
            {head}
          </h1>
          {/* (on a wide screen it's in the bar) */}
          <div className="mt-6 lg:hidden">
            <BraceInput command="search" id="page-search" type="search" value={f.q} onChange={(q) => go({ q }, true)} placeholder="papers, ideas, people" label="Search papers, ideas and people" onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          </div>

          <div className="mt-4">
            <ListBar label="What to show" chosen={f.kind} onPick={(k) => go({ kind: k as Filters["kind"] })} tabs={KINDS.map(([key, name]) => ({ key, name }))}>
              <Pick label="Field" value={f.field ? (fieldFromSlug(f.field) ?? "") : ""} onPick={(name) => go({ field: name && fieldSlug(name) })} options={fieldOptions((name) => (results ? results.fields[name] || (fieldFromSlug(f.field) === name ? null : 0) : null))} />
              <Pick label="In what order" value={f.sort} onPick={(sort) => go({ sort: sort as Sort })} options={SORTS.map((s) => [s, s === "relevance" ? "best match" : s === "top" ? "most upvoted" : s] as const)} />
              <button type="button" className="calm-act text-[16px]" aria-expanded={open} aria-controls="search-more" onClick={() => setOpen(!open)}>
                filters{narrowed > 0 && ` (${narrowed})`}
              </button>
            </ListBar>
          </div>
          {open && (
            <div id="search-more" className="locus-meta flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-rule py-3 text-soft">
              <label className="flex min-h-10 items-center gap-2">
                from
                <input type="date" className="h-10 border-b border-rule-strong bg-transparent font-mono text-[14px] text-paper" value={f.from} max={f.to || undefined} onChange={(e) => go({ from: e.target.value })} />
              </label>
              <label className="flex min-h-10 items-center gap-2">
                to
                <input type="date" className="h-10 border-b border-rule-strong bg-transparent font-mono text-[14px] text-paper" value={f.to} min={f.from || undefined} onChange={(e) => go({ to: e.target.value })} />
              </label>
              <BraceInput command="author" id="search-by" value={f.by} onChange={(by) => go({ by }, true)} placeholder="a name" label="Written by" className="text-[14px]!" />
              <label className="flex min-h-10 items-center gap-2">
                <input type="checkbox" className="h-4 w-4 cursor-pointer accent-[var(--color-accent)]" checked={f.figures} onChange={(e) => go({ figures: e.target.checked })} />
                has figures
              </label>
              <label className="flex min-h-10 items-center gap-2">
                <input type="checkbox" className="h-4 w-4 cursor-pointer accent-[var(--color-accent)]" checked={f.code} onChange={(e) => go({ code: e.target.checked })} />
                has code
              </label>
              {narrowed > 0 && (
                <button type="button" className="locus-link text-paper" onClick={() => go({ from: "", to: "", by: "", figures: false, code: false })}>
                  clear these
                </button>
              )}
            </div>
          )}

          {failed && <LoadError what="the search" onRetry={retry} className="mt-10" />}
          {!results && !failed && <Waiting className="mt-10">% looking…</Waiting>}
          {results && !failed && (
            <div ref={rows} aria-busy={stale} className={stale ? "opacity-60 transition-opacity delay-200" : ""}>
              <p role="status" className="locus-meta mt-5 min-h-[1.5em] text-muted">
                {results.count === 0 ? "" : `% ${results.count.toLocaleString()} ${results.count === 1 ? "result" : "results"}`}
                {results.count > 0 && results.meant && ` for “${results.meant}”. nothing has “${q}” as it's written`}
              </p>
              {results.people.length > 0 && !f.kind && (
                <ul aria-label="People" className="mt-2 flex flex-wrap gap-x-8 gap-y-1">
                  {results.people.map((p) => (
                    <li key={p.id}>
                      <Link href={`/u/${p.id}`} className="flex min-h-11 items-center gap-2.5 text-[18px] font-bold text-paper underline-offset-4 hover:underline">
                        <CrestMark seed={p.id} size={24} />
                        {p.name}
                        <span className="locus-meta font-normal text-muted">
                          {p.papers} {p.papers === 1 ? "paper" : "papers"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {hits.length > 0 && (
                <ol>
                  {hits.map((h) => (
                    <Row key={h.id} h={h} terms={terms} />
                  ))}
                </ol>
              )}
              {results.count === 0 && (
                <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-soft">
                  <span>
                    % nothing matches{q && ` “${q}”`}
                    {(f.field || f.kind || narrowed > 0) && " with these filters"}.
                  </span>
                  {(f.field || f.kind || narrowed > 0) && (
                    <button type="button" className="locus-link text-paper" onClick={() => go({ field: "", kind: "", from: "", to: "", by: "", figures: false, code: false })}>
                      search everything
                    </button>
                  )}
                  {!(f.field || f.kind || narrowed > 0) && (
                    <Link href="/discover" className="locus-link text-paper font-mono">
                      {"\\discover"}
                    </Link>
                  )}
                </p>
              )}
              {results.hits.length < results.count && (
                <p className="locus-meta mt-1 flex min-h-11 flex-wrap items-center gap-x-6 text-muted">
                  <button type="button" onClick={more} disabled={adding} className="locus-link text-paper disabled:opacity-60">
                    more
                  </button>
                  <span>
                    % {results.hits.length} of {results.count.toLocaleString()}
                  </span>
                </p>
              )}
            </div>
          )}
        </section>
      </main>
    </>
  );
}

// The words looked for, brighter, in a line cut from the text.
function Lit({ text, terms }: { text: string; terms: string[] }) {
  const words = terms.flatMap((t) => t.split(" ")).filter((t) => t.length > 1);
  return text.split(/(\s+)/).map((bit, i) => (words.some((w) => even(bit).includes(w)) ? <span key={i} className="text-paper">{bit}</span> : bit));
}

function Row({ h, terms }: { h: Hit; terms: string[] }) {
  return (
    <ListRow
      lined
      kind={h.kind}
      id={h.id}
      href={hrefOf(h)}
      title={h.title}
      by={{ id: h.authorId, name: h.authorName }}
      at={h.at}
      field={fieldsOf(h)}
      shown={h.authorId}
      onOpen={h.kind === "idea" ? () => markOpened("idea", h.id) : undefined}
      line={h.line && (h.tex ? <TexPreview text={h.line} /> : <Lit text={h.line} terms={terms} />)}
    >
      <VoteTally up={h.up} />
      {h.cited > 0 && <Fact>cited by {h.cited.toLocaleString()}</Fact>}
      <Save kind={h.kind} id={h.id} />
    </ListRow>
  );
}
