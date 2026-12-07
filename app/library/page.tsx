"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import { DocFlower } from "@/components/Petals";
import { BUTTON, ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import { documentStore, indexedDbStore, supabaseStore, type TheoremDocument } from "@/lib/documents";
import { importLegacyDraft } from "@/lib/documents/importLegacyDraft";
import { createClient } from "@/lib/supabase/client";
import { getPublishedSlugsByDocument } from "@/lib/publications";
import { fieldColor } from "@/lib/fields";

// Your library. A flower grows beside the title: one petal per document, a bud while it's a draft, an open
// petal once it's published (components/Petals.tsx). Under it: how much you've written, the document you
// were last in, and the rest as blueprint boxes you can search, filter and sort.
// Headed the way LaTeX would write it: \draft[physics] while it's private, \paper[physics] once it's out.

// "dec 6" this year, "dec 6, 2025" before.
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
}
// "just now", "3 hours ago", "yesterday", then the date.
function ago(ms: number, now: number) {
  const min = Math.round((now - ms) / 60_000);
  if (min < 2) return "just now";
  if (min < 60) return `${min} minutes ago`;
  if (min < 60 * 24) return `${Math.round(min / 60)} ${Math.round(min / 60) === 1 ? "hour" : "hours"} ago`;
  if (min < 60 * 48) return "yesterday";
  return shortDate(ms);
}

// Words in the paper's body: comments, commands and markup left out, each formula counted as one word.
function countWords(source: string) {
  const start = source.indexOf("\\begin{document}");
  const end = source.lastIndexOf("\\end{document}");
  const text = source
    .slice(Math.max(0, start), end >= 0 ? end : undefined)
    .replace(/%.*$/gm, " ")
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$]*\$/g, " x ")
    .replace(/\\(?:begin|end)\{[^}]*\}/g, " ")
    .replace(/\\[a-zA-Z@]+\*?/g, " ")
    .replace(/[{}[\]\\&~^_]/g, " ");
  return (text.match(/[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9'’-]*/g) ?? []).length;
}

// A copy of a document, as a new draft: "(copy)" on the title, edited now.
async function duplicateDocument(doc: TheoremDocument) {
  const now = Date.now();
  await documentStore.save({ ...doc, id: crypto.randomUUID(), createdAt: now, updatedAt: now, metadata: { ...doc.metadata, title: `${doc.metadata.title} (copy)` }, design: { ...doc.design } });
}

type Row = { doc: TheoremDocument; slug: string | undefined; words: number; title: string };

function Head({ row }: { row: Row }) {
  const field = row.doc.metadata.field;
  return (
    <span>
      <span className="text-muted">{row.slug ? "\\paper" : "\\draft"}</span>
      {field && (
        <>
          <span className="text-faint">[</span>
          <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
          <span className="text-faint">]</span>
        </>
      )}
    </span>
  );
}

function DocumentBox({ row, now, onDuplicate, onDelete }: { row: Row; now: number; onDuplicate: () => void; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const { doc, slug } = row;
  const abstract = doc.metadata.abstract.trim();
  const graphs = doc.graphs?.list.length ?? 0;
  const open = `/documents/${doc.id}`;
  return (
    <article className="locus-box locus-rise flex flex-col px-5 pb-3 pt-4" style={{ "--field": doc.metadata.field ? fieldColor(doc.metadata.field) : "var(--color-rule-strong)" } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-4 font-mono text-[13px]">
        <Head row={row} />
        <span className="shrink-0 text-faint">edited {ago(doc.updatedAt, now)}</span>
      </div>
      <Link href={open} className="mt-3 w-fit max-w-full text-[24px] leading-tight text-paper underline-offset-[5px] hover:underline">
        <MathText inline text={row.title} />
      </Link>
      {abstract && <MathText inline text={abstract} className="mt-2 line-clamp-2 text-[15.5px] leading-7 text-soft" />}
      <p className="mt-3 font-mono text-[12px] text-faint">
        {row.words.toLocaleString()} {row.words === 1 ? "word" : "words"}
        {graphs > 0 && ` · ${graphs} ${graphs === 1 ? "graph" : "graphs"}`} · started {shortDate(doc.createdAt)}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-3.5">
        <Link href={open} className="font-mono text-[13px] text-accent underline-offset-4 hover:underline">
          open →
        </Link>
        {slug ? (
          <Link href={`/p/${slug}`} className="flex items-center gap-2 font-mono text-[12.5px] text-soft underline-offset-4 transition-colors hover:text-paper hover:underline">
            <span className="h-1.5 w-1.5 rounded-full bg-[#859900]" />
            published · read it →
          </Link>
        ) : (
          <span className="font-mono text-[12.5px] text-faint">private</span>
        )}
        <span className="ml-auto flex items-center gap-4">
          <button type="button" className={SMALL} onClick={onDuplicate}>
            duplicate
          </button>
          {confirming ? (
            <>
              <button type="button" className={`${SMALL} !text-[#dc322f]`} onClick={onDelete}>
                delete for good
              </button>
              <button type="button" className={SMALL} onClick={() => setConfirming(false)}>
                keep
              </button>
            </>
          ) : (
            <button type="button" className={SMALL} onClick={() => setConfirming(true)}>
              delete
            </button>
          )}
        </span>
      </div>
    </article>
  );
}

const TAB = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";

export default function LibraryPage() {
  const [documents, setDocuments] = useState<TheoremDocument[] | null>(null); // null = still loading
  const [signedIn, setSignedIn] = useState(false);
  const [browserOnlyCount, setBrowserOnlyCount] = useState(0); // signed in: documents still only in this browser
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState("");
  const [publishedSlugs, setPublishedSlugs] = useState<Map<string, string>>(new Map()); // documentId → slug
  const [now, setNow] = useState(0); // when the list was read: "3 hours ago" counts back from here
  const [show, setShow] = useState<"all" | "drafts" | "published">("all");
  const [sort, setSort] = useState<"edited" | "title" | "longest">("edited");
  const [query, setQuery] = useState("");

  async function refresh() {
    const { data } = await createClient().auth.getSession();
    const isSignedIn = !!data.session;
    setSignedIn(isSignedIn);
    setBrowserOnlyCount(isSignedIn ? (await indexedDbStore.list()).length : 0);
    setPublishedSlugs(isSignedIn ? await getPublishedSlugsByDocument().catch(() => new Map<string, string>()) : new Map());
    setDocuments(await documentStore.list());
    setNow(Date.now());
  }

  useEffect(() => {
    // Old single draft → this browser first; from there it can be moved into an account like any document.
    importLegacyDraft(indexedDbStore).finally(refresh);
    // Re-load the list whenever you sign in or out from the header.
    const { data: listener } = createClient().auth.onAuthStateChange(() => {
      refresh();
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function moveIntoAccount() {
    setMoving(true);
    setMoveError("");
    try {
      for (const doc of await indexedDbStore.list()) {
        await supabaseStore.save(doc); // 1) copy into the account...
        await indexedDbStore.remove(doc.id); // 2) ...only then remove the browser copy
      }
    } catch {
      setMoveError("Some documents couldn't be moved. They're still safe in this browser.");
    } finally {
      setMoving(false);
      refresh();
    }
  }
  async function duplicate(doc: TheoremDocument) {
    await duplicateDocument(doc);
    refresh();
  }
  async function remove(id: string) {
    await documentStore.remove(id);
    refresh();
  }

  const rows: Row[] = (documents ?? []).map((doc) => ({ doc, slug: publishedSlugs.get(doc.id), words: countWords(doc.source), title: doc.metadata.title.trim() || "Untitled" }));
  const published = rows.filter((r) => r.slug).length;
  const words = rows.reduce((sum, r) => sum + r.words, 0);
  const last = rows[0]; // the store lists the most recently edited first
  const needle = query.trim().toLowerCase();
  const listed = rows
    .filter((r) => (show === "all" ? true : show === "published" ? !!r.slug : !r.slug))
    .filter((r) => !needle || `${r.title} ${r.doc.metadata.abstract} ${r.doc.metadata.field}`.toLowerCase().includes(needle))
    .sort((a, b) => (sort === "title" ? a.title.localeCompare(b.title) : sort === "longest" ? b.words - a.words : b.doc.updatedAt - a.doc.updatedAt));
  const count = rows.length;

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="library" />

      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title, and the flower your documents make */}
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            <p className="font-mono text-[13px] text-muted">\library</p>
            <h1 className="mt-5 text-5xl leading-none md:text-7xl">my library.</h1>
            <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Everything you&apos;re writing. Private until you choose to publish.</p>
            <dl className="mt-8 grid max-w-xl grid-cols-2 gap-px border border-rule bg-rule sm:grid-cols-4">
              {[
                [documents === null ? "…" : count, count === 1 ? "document" : "documents"],
                [documents === null ? "…" : published, "published"],
                [documents === null ? "…" : count - published, count - published === 1 ? "draft" : "drafts"],
                [documents === null ? "…" : words.toLocaleString(), "words"],
              ].map(([n, label]) => (
                <div key={label} className="bg-ink px-4 py-3">
                  <dd className="text-[26px] leading-none text-paper">{n}</dd>
                  <dt className="mt-1.5 font-mono text-[12px] text-faint">{label}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href="/create" className={PRIMARY}>
                + new document
              </Link>
              {documents !== null && <span className={HINT}>% {signedIn ? "in your account, on every device" : "stored in this browser"}</span>}
            </div>
          </div>
          <DocFlower docs={rows.map((r) => ({ id: r.doc.id, title: r.title, field: r.doc.metadata.field, published: !!r.slug, note: `${r.slug ? "published" : "draft"} · edited ${ago(r.doc.updatedAt, now)}` }))} />
        </div>

        {/* Signed out: say where the documents live, and how to keep them */}
        {!signedIn && documents !== null && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-rule px-4 py-3">
            <p className="text-[15px] text-soft">These live only in this browser.</p>
            <Link href="/sign-in" className={BUTTON}>
              sign in to keep them on every device →
            </Link>
          </div>
        )}
        {/* Signed in, but some documents are still only in this browser */}
        {signedIn && browserOnlyCount > 0 && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-accent px-4 py-3">
            <p className="text-[15px] text-soft">
              {browserOnlyCount} {browserOnlyCount === 1 ? "document is" : "documents are"} saved only in this browser.
            </p>
            <button type="button" onClick={moveIntoAccount} disabled={moving} className={PRIMARY}>
              {moving ? "moving…" : "move into your account →"}
            </button>
            {moveError && <p className={`w-full ${ERROR}`}>{moveError}</p>}
          </div>
        )}

        {documents !== null && count === 0 && (
          <div className="mt-10 border-l-2 border-rule-strong py-1 pl-5">
            <p className="text-[17px] text-soft">No documents yet.</p>
            <p className={`mt-1 ${HINT}`}>% \create opens the editor with a fresh paper to write into.</p>
            <Link href="/create" className={`mt-4 inline-block ${PRIMARY}`}>
              start your first →
            </Link>
          </div>
        )}

        {/* where you left off */}
        {last && (
          <Link
            href={`/documents/${last.doc.id}`}
            className="locus-box group mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4"
            style={{ "--field": last.doc.metadata.field ? fieldColor(last.doc.metadata.field) : "var(--color-accent)" } as CSSProperties}
          >
            <span className="min-w-0">
              <span className="block font-mono text-[12.5px] text-faint">% pick up where you left off · edited {ago(last.doc.updatedAt, now)}</span>
              <span className="mt-1.5 block truncate text-[26px] leading-tight text-paper group-hover:underline group-hover:underline-offset-[5px]">
                <MathText inline text={last.title} />
              </span>
            </span>
            <span className="shrink-0 font-mono text-[13px] text-accent">continue writing →</span>
          </Link>
        )}

        {count > 0 && (
          <>
            {/* find, filter, sort */}
            <div className="sticky top-0 z-20 mt-8 flex flex-col border-y border-rule bg-ink/95 backdrop-blur sm:flex-row sm:items-center">
              <label className="flex items-center gap-2 border-b border-rule py-3 font-mono text-[14px] text-muted sm:w-64 sm:shrink-0 sm:self-stretch sm:border-b-0 sm:border-r sm:py-0 sm:pr-5">
                <span className="shrink-0">\find{"{"}</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="a title, a field" aria-label="Find a document" className="min-w-0 flex-1 bg-transparent text-paper outline-none placeholder:text-faint" />
                <span>{"}"}</span>
              </label>
              <div className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto py-3.5 [scrollbar-width:none] sm:pl-5 [&::-webkit-scrollbar]:hidden">
                {(["all", "drafts", "published"] as const).map((t) => (
                  <button key={t} type="button" aria-pressed={show === t} onClick={() => setShow(t)} className={`${TAB} ${show === t ? "text-paper underline decoration-2" : "text-faint hover:text-paper"}`}>
                    {t} <span className="font-mono text-[13px] font-normal text-faint">{t === "all" ? count : t === "published" ? published : count - published}</span>
                  </button>
                ))}
                <span className="ml-auto flex shrink-0 items-center gap-3 font-mono text-[12.5px] text-faint">
                  sort
                  {(["edited", "title", "longest"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className={sort === s ? "text-accent" : "hover:text-paper"}>
                      {s}
                    </button>
                  ))}
                </span>
              </div>
            </div>

            {listed.length === 0 ? (
              <p className={`py-10 ${HINT}`}>% nothing here matches{needle ? ` “${query.trim()}”` : ""}.</p>
            ) : (
              <div className="mt-5 grid items-stretch gap-4 md:grid-cols-2">
                {listed.map((row) => (
                  <DocumentBox key={row.doc.id} row={row} now={now} onDuplicate={() => duplicate(row.doc)} onDelete={() => remove(row.doc.id)} />
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <SiteFooter />
    </main>
  );
}
