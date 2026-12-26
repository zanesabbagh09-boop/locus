"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import FilterRow from "@/components/FilterRow";
import SiteHeader from "@/components/SiteHeader";
import BraceInput from "@/components/BraceInput";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import ReadLater from "@/components/ReadLater";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import { FIELDS, fieldColor, fieldMark, fieldSlug } from "@/lib/fields";
import When from "@/components/When";
import { even, searchTerms } from "@/lib/search";
import { readFilters, searchHref, type Filters, type Hit, type Sort } from "@/lib/searchResults";
import { hrefOf, kindOf, useSearch, useShown } from "@/lib/useSearch";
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
  const total = Object.values(results?.fields ?? {}).reduce((a, b) => a + b, 0);
  const q = f.q.trim();
  const head = q ? q : "search.";
  useEffect(() => {
    if (!waiting) document.title = q ? `${q}, search | locus` : "search | locus";
  }, [q, waiting]);

  return (
    <>
      <SiteHeader asked={{ q: f.q, onChange: (q) => go({ q }, true) }} />
      <main className="min-h-dvh flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className={`locus-head mt-4 line-clamp-2 [overflow-wrap:anywhere] ${q ? "lowercase" : ""}`}>
            {q && <span className="sr-only">Results for </span>}
            {head}
          </h1>
          {/* (on a wide screen it's in the bar) */}
          <div className="mt-6 lg:hidden">
            <BraceInput command="search" id="page-search" type="search" value={f.q} onChange={(q) => go({ q }, true)} placeholder="papers, ideas, people" label="Search papers, ideas and people" onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          </div>

          <div className="mt-6 flex justify-between gap-x-4 border-y border-rule">
            <FilterRow label="What to show, and in what order" className="min-w-0">
              {SORTS.map((s) => (
                <button key={s} type="button" aria-pressed={f.sort === s} onClick={() => go({ sort: s })}>
                  {s}
                </button>
              ))}
              <span aria-hidden="true" className="mx-2 my-3 w-px shrink-0 bg-rule-strong" />
              {KINDS.map(([k, name]) => (
                <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => go({ kind: k })}>
                  {name}
                </button>
              ))}
            </FilterRow>
            <div className="locus-filter shrink-0 -mr-[0.6rem]">
              <button type="button" aria-expanded={open} aria-controls="search-more" onClick={() => setOpen(!open)}>
                {"\\filters"}
                {narrowed > 0 && <span className="tabular-nums text-paper">{narrowed}</span>}
              </button>
            </div>
          </div>
          <div className="border-b border-rule">
            <FilterRow label="Field" chosen={f.field}>
              <button type="button" aria-pressed={!f.field} onClick={() => go({ field: "" })}>
                all <span className="tabular-nums text-muted">{results ? total : ""}</span>
              </button>
              {FIELDS.map((name) => (
                <button key={name} type="button" aria-pressed={f.field === fieldSlug(name)} onClick={() => go({ field: fieldSlug(name) })}>
                  <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: fieldMark(name) }} />
                  {name.toLowerCase()} <span className="tabular-nums text-muted">{results ? (results.fields[name] ?? 0) : ""}</span>
                </button>
              ))}
            </FilterRow>
          </div>
          {open && (
            <div id="search-more" className="locus-meta flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-rule py-3 text-soft">
              <label className="flex min-h-10 items-center gap-2">
                from
                <input type="date" className="h-10 border-b border-rule-strong bg-transparent font-mono text-[13px] text-paper" value={f.from} max={f.to || undefined} onChange={(e) => go({ from: e.target.value })} />
              </label>
              <label className="flex min-h-10 items-center gap-2">
                to
                <input type="date" className="h-10 border-b border-rule-strong bg-transparent font-mono text-[13px] text-paper" value={f.to} min={f.from || undefined} onChange={(e) => go({ to: e.target.value })} />
              </label>
              <BraceInput command="author" id="search-by" value={f.by} onChange={(by) => go({ by }, true)} placeholder="a name" label="Written by" className="text-[13px]!" />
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
                      <Link href={`/u/${p.id}`} className="flex min-h-11 items-center gap-2.5 text-[17px] font-bold text-paper underline-offset-4 hover:underline">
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
                <ol className="mt-4 border-t border-rule">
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
  const kind = kindOf(h);
  return (
    <li data-post-key={`${h.kind}:${h.id}`} data-shown-paper={h.kind === "paper" ? h.id : undefined} data-shown-author={h.authorId} tabIndex={-1} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 border-b border-rule py-5">
      <div className="min-w-0">
        <p className="locus-meta" style={{ color: fieldColor(h.field) }}>
          {`\\${kind}`}
          <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(h.field) }} />
          {h.field.toLowerCase()}
        </p>
        {h.kind === "paper" ? (
          <Link data-open href={hrefOf(h)} className="mt-1.5 block w-fit max-w-full [overflow-wrap:anywhere] text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-paper underline-offset-[5px] hover:underline lg:text-[26px]">
            <MathText inline text={h.title} />
          </Link>
        ) : (
          <Link data-open href={hrefOf(h)} onClick={() => markOpened("idea", h.id)} className="mt-1.5 line-clamp-3 max-w-[60ch] [overflow-wrap:anywhere] text-[19px] leading-[1.4] text-paper underline-offset-4 hover:underline">
            <MathText inline text={h.title} />
          </Link>
        )}
        {h.line && (
          <p className="mt-2 line-clamp-2 max-w-[72ch] text-[15px] leading-[1.5] text-muted">{h.tex ? <TexPreview text={h.line} /> : <Lit text={h.line} terms={terms} />}</p>
        )}
        <p className="locus-meta mt-2 text-muted">
          <Link href={`/u/${h.authorId}`} className="text-soft underline decoration-rule-strong underline-offset-4 hover:text-paper hover:decoration-current">
            {h.authorName}
          </Link>
          , <When at={h.at} />
          {h.up > 0 && `, ${h.up} ${h.up === 1 ? "upvote" : "upvotes"}`}
          {h.cited > 0 && `, cited by ${h.cited}`}
        </p>
      </div>
      <ReadLater bare kind={h.kind} id={h.id} />
    </li>
  );
}
