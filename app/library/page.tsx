"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import { DocFlower } from "@/components/Petals";
import CrestMark from "@/components/Crest";
import { BUTTON, ERROR, HINT, INPUT, PRIMARY, SMALL } from "@/components/panelUi";
import { documentStore, indexedDbStore, supabaseStore, type TheoremDocument } from "@/lib/documents";
import { importLegacyDraft } from "@/lib/documents/importLegacyDraft";
import { documentFromTex, importTexFiles } from "@/lib/documents/importTex";
import { createClient } from "@/lib/supabase/client";
import { getPublicationsByIds, getPublishedSlugsByDocument, type PublicationSummary } from "@/lib/publications";
import { getIdeasByIds, type Idea } from "@/lib/ideas";
import { listSaved, setSaved } from "@/lib/social/saves";
import { fieldColor } from "@/lib/fields";

// Your library. A flower grows beside the title: one petal per document, a bud while it's a draft, an open
// petal once it's published (components/Petals.tsx). Under it: how much you've written, the document you
// were last in, and the rest as blueprint boxes you can search, filter and sort.
// Headed the way LaTeX would write it: \draft[physics] while it's private, \paper[physics] once it's out.
// A .tex file from elsewhere can be brought in (the button, or drop it anywhere on the page), and the papers
// and ideas you've saved on Discover are kept under "saved".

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

const clock = () => Date.now(); // read when the list is, never while drawing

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
          <span className="text-muted">[</span>
          <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
          <span className="text-muted">]</span>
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
        <span className="shrink-0 text-muted">edited {ago(doc.updatedAt, now)}</span>
      </div>
      <Link href={open} className="mt-3 w-fit max-w-full text-[24px] leading-tight text-paper underline-offset-[5px] hover:underline">
        <MathText inline text={row.title} />
      </Link>
      {abstract && <MathText inline text={abstract} className="mt-2 line-clamp-2 text-[15.5px] leading-7 text-soft" />}
      <p className="mt-3 font-mono text-[12px] text-muted">
        {row.words.toLocaleString()} {row.words === 1 ? "word" : "words"}
        {graphs > 0 && ` · ${graphs} ${graphs === 1 ? "graph" : "graphs"}`} · started {shortDate(doc.createdAt)}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-3.5">
        <Link href={open} className="font-mono text-[13px] text-accent underline-offset-4 hover:underline">
          open →
        </Link>
        {slug ? (
          <Link href={`/p/${slug}`} className="flex items-center gap-2 font-mono text-[12.5px] text-soft underline-offset-4 transition-colors hover:text-paper hover:underline">
            <span className="h-1.5 w-1.5 rounded-full bg-hue-green" />
            published · read it →
          </Link>
        ) : (
          <span className="font-mono text-[12.5px] text-muted">private</span>
        )}
        <span className="ml-auto flex items-center gap-4">
          <button type="button" className={SMALL} onClick={onDuplicate}>
            duplicate
          </button>
          {confirming ? (
            <>
              <button type="button" className={`${SMALL} !text-error`} onClick={onDelete}>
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

// A paper or idea you saved on Discover.
type SavedPost = { at: number } & ({ kind: "paper"; p: PublicationSummary } | { kind: "idea"; idea: Idea });

function SavedBox({ post, onUnsave }: { post: SavedPost; onUnsave: () => void }) {
  const field = post.kind === "paper" ? post.p.field : post.idea.field;
  const question = post.kind === "idea" && post.idea.body.trim().endsWith("?");
  const href = post.kind === "paper" ? `/p/${post.p.slug}` : `/#post-${post.idea.id}`;
  return (
    <article className={`locus-box locus-rise flex flex-col px-5 pb-3 pt-4 ${question ? "border-dashed" : ""}`} style={{ "--field": fieldColor(field) } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-4 font-mono text-[13px]">
        <span>
          <span className="text-muted">{post.kind === "paper" ? "\\paper" : question ? "\\question" : "\\idea"}</span>
          <span className="text-muted">[</span>
          <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
          <span className="text-muted">]</span>
        </span>
        <span className="shrink-0 text-muted">added {shortDate(post.at)}</span>
      </div>
      {post.kind === "paper" ? (
        <>
          <Link href={href} className="mt-3 w-fit max-w-full text-[24px] leading-tight text-paper underline-offset-[5px] hover:underline">
            <MathText inline text={post.p.title} />
          </Link>
          <p className="mt-1.5 text-[15px] text-soft">{post.p.authorName}</p>
          {(post.p.abstract || post.p.excerpt) && <MathText inline text={post.p.abstract || post.p.excerpt} className="mt-2 line-clamp-2 text-[15.5px] leading-7 text-soft" />}
        </>
      ) : (
        <>
          <div className={`mt-3 border-l-2 border-[var(--field)] pl-4 ${question ? "border-dashed" : ""}`}>
            <MathText text={post.idea.body} className="line-clamp-4 text-[18px] leading-[1.55] text-paper" />
          </div>
          <p className="mt-2 text-[15px] text-soft">{post.idea.authorName}</p>
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-3.5">
        <Link href={href} className="font-mono text-[13px] text-accent underline-offset-4 hover:underline">
          {post.kind === "paper" ? "read it →" : "see it on discover →"}
        </Link>
        <button type="button" className={`ml-auto ${SMALL}`} onClick={onUnsave}>
          unsave
        </button>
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
  const [show, setShow] = useState<"all" | "drafts" | "published" | "saved">("all");
  const [owner, setOwner] = useState<{ id: string; name: string } | null>(null); // whose library (signed in): for the bookplate
  const [savedPosts, setSavedPosts] = useState<SavedPost[]>([]); // papers and ideas you kept to read later, on Discover
  const [importing, setImporting] = useState(false);
  const [arxiv, setArxiv] = useState(""); // an arXiv link or number, to import
  const [importNote, setImportNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [dragging, setDragging] = useState(false); // a file is being held over the page
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [sort, setSort] = useState<"edited" | "title" | "longest">("edited");
  const [query, setQuery] = useState("");

  async function refresh() {
    const { data } = await createClient().auth.getSession();
    const isSignedIn = !!data.session;
    setSignedIn(isSignedIn);
    setBrowserOnlyCount(isSignedIn ? (await indexedDbStore.list()).length : 0);
    setPublishedSlugs(isSignedIn ? await getPublishedSlugsByDocument().catch(() => new Map<string, string>()) : new Map());
    setDocuments(await documentStore.list());
    setNow(clock());
    // What you saved on Discover (the posts themselves are looked up by id; ones since deleted drop out).
    const user = data.session?.user;
    const me = user?.id;
    setOwner(user ? { id: user.id, name: (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "you" } : null);
    if (!me) return setSavedPosts([]);
    const saved = await listSaved(me);
    const [papers, ideas] = await Promise.all([
      getPublicationsByIds(saved.filter((x) => x.kind === "paper").map((x) => x.id)).catch(() => []),
      getIdeasByIds(saved.filter((x) => x.kind === "idea").map((x) => x.id)).catch(() => []),
    ]);
    const paperById = new Map(papers.map((x) => [x.id, x]));
    const ideaById = new Map(ideas.map((x) => [x.id, x]));
    setSavedPosts(
      saved.flatMap((x): SavedPost[] => {
        const p = paperById.get(x.id);
        const idea = ideaById.get(x.id);
        return x.kind === "paper" ? (p ? [{ kind: "paper", at: x.at, p }] : []) : idea ? [{ kind: "idea", at: x.at, idea }] : [];
      }),
    );
  }

  // .tex files from elsewhere, each as a new document. One clean file opens straight in the editor.
  async function importFiles(files: File[]) {
    if (files.length === 0 || importing) return;
    setImporting(true);
    setImportNote(null);
    const { imported, problems } = await importTexFiles(files);
    let kept = 0;
    try {
      for (const item of imported) {
        await documentStore.save(item.document);
        kept++;
      }
    } catch {
      problems.push("Some files couldn't be saved to your library.");
    }
    setImporting(false);
    const left = [...new Set(imported.flatMap((item) => item.left))];
    if (kept === 1 && problems.length === 0 && left.length === 0) return router.push(`/documents/${imported[0].document.id}`);
    setImportNote({
      text: [
        kept > 0 ? `imported ${kept} ${kept === 1 ? "document" : "documents"}.` : "",
        left.length > 0 ? `not brought along: ${left.join(", ")}. add images in the editor's \\images tab, paste a .bib file into \\references, and paste \\input files into the source.` : "",
        ...problems,
      ]
        .filter(Boolean)
        .join(" "),
      error: kept === 0,
    });
    refresh();
  }
  // A paper on arXiv, by its link or number: the server fetches its source and makes it one .tex file.
  async function importArxiv() {
    const asked = arxiv.trim();
    if (!asked || importing) return;
    setImporting(true);
    setImportNote(null);
    try {
      const got = await fetch(`/api/arxiv?id=${encodeURIComponent(asked)}`);
      const answer = (await got.json().catch(() => null)) as { tex?: string; name?: string; id?: string; error?: string; license?: { name: string; url: string | null } } | null;
      if (!got.ok || !answer?.tex || !answer.id || !answer.license) throw new Error(answer?.error || "That paper couldn't be imported.");
      const credit = `% imported from arXiv:${answer.id} (https://arxiv.org/abs/${answer.id}), under ${answer.license.name}${answer.license.url ? ` (${answer.license.url})` : ""}`;
      const item = documentFromTex(`${credit}\n${answer.tex}`, answer.name || "arxiv.tex");
      item.document.metadata.origin = { arxiv: answer.id, license: answer.license.name, licenseUrl: answer.license.url };
      await documentStore.save(item.document);
      setArxiv("");
      const left = item.left.filter((x) => !x.includes("\\input"));
      if (left.length === 0) return router.push(`/documents/${item.document.id}`);
      setImportNote({ text: `imported arXiv:${answer.id}. not brought along: ${left.join(", ")} (add images in the editor's \\images tab). publish it here only if it's yours.` });
      refresh();
    } catch (e) {
      setImportNote({ text: e instanceof Error ? e.message : "That paper couldn't be imported.", error: true });
    } finally {
      setImporting(false);
    }
  }
  const holdsFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  async function unsave(post: SavedPost) {
    const id = post.kind === "paper" ? post.p.id : post.idea.id;
    setSavedPosts((list) => list.filter((x) => x !== post));
    try {
      await setSaved(post.kind, id, false);
    } catch {
      refresh(); // it's still saved: show it again
    }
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
  const savedListed = savedPosts.filter((x) => !needle || (x.kind === "paper" ? `${x.p.title} ${x.p.authorName} ${x.p.field} ${x.p.abstract}` : `${x.idea.body} ${x.idea.authorName} ${x.idea.field}`).toLowerCase().includes(needle));

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="library" />

      <section
        className={`mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16 ${dragging ? "outline-dashed outline-2 -outline-offset-8 outline-accent" : ""}`}
        onDragOver={(e) => {
          if (!holdsFiles(e)) return;
          e.preventDefault(); // allow the drop
          setDragging(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
        onDrop={(e) => {
          if (!holdsFiles(e)) return;
          e.preventDefault();
          setDragging(false);
          importFiles(Array.from(e.dataTransfer.files));
        }}
      >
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
                  <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href="/create" className={PRIMARY}>
                + new document
              </Link>
              <Link href="/templates" className={BUTTON}>
                from a template
              </Link>
              <button type="button" className={BUTTON} disabled={importing} onClick={() => fileInput.current?.click()}>
                {importing ? "importing…" : "↑ import .tex"}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".tex,.ltx,.latex,.txt,text/x-tex,application/x-tex"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = ""; // so choosing the same file again still works
                  importFiles(files);
                }}
              />
              {documents !== null && <span className={HINT}>% {signedIn ? "in your account, on every device" : "stored in this browser"}</span>}
            </div>
            <form
              className="mt-4 flex max-w-xl items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                importArxiv();
              }}
            >
              <input value={arxiv} onChange={(e) => setArxiv(e.target.value)} aria-label="An arXiv link or number" placeholder="or paste an arXiv link: arxiv.org/abs/2301.01234" className={`${INPUT} min-w-0 flex-1 font-mono !text-[13px]`} />
              <button type="submit" className={BUTTON} disabled={importing || !arxiv.trim()}>
                {importing && arxiv.trim() ? "fetching…" : "↓ from arXiv"}
              </button>
            </form>
            <p className={`mt-3 max-w-xl ${importNote ? (importNote.error ? ERROR : "font-mono text-[12px] leading-5 text-muted") : HINT}`} role={importNote ? "status" : undefined}>
              {importNote ? importNote.text : dragging ? "% let go, and it's imported." : "% have a paper somewhere else? import its .tex file (or drop it anywhere on this page), or bring your own paper over from arXiv."}
            </p>
          </div>
          <div className="flex flex-col items-center">
            <DocFlower docs={rows.map((r) => ({ id: r.doc.id, title: r.title, field: r.doc.metadata.field, published: !!r.slug, note: `${r.slug ? "published" : "draft"} · edited ${ago(r.doc.updatedAt, now)}` }))} />
            {/* the bookplate: whose library this is */}
            {owner && (
              <p className="mt-3 flex items-center gap-3 border border-rule px-3.5 py-2">
                <CrestMark seed={owner.id} size={34} />
                <span className="flex flex-col">
                  <span className="font-mono text-[10.5px] tracking-[0.3em] text-muted">ex libris</span>
                  <span className="text-[16px] leading-tight text-paper">{owner.name}</span>
                </span>
              </p>
            )}
          </div>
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
          <div className="mt-10">
            <h2 className="max-w-3xl text-[28px] leading-[1.15] text-paper sm:text-[36px]">your first paper is a few lines away.</h2>
            <p className="mt-3 max-w-[60ch] text-[16px] leading-7 text-soft">Start a blank document, pick a template, or bring in a .tex file you already have. Everything you write here typesets as you type.</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/create" className={PRIMARY}>
                start your first →
              </Link>
              <Link href="/templates" className={BUTTON}>
                from a template
              </Link>
              <button type="button" className={BUTTON} disabled={importing} onClick={() => fileInput.current?.click()}>
                ↑ import .tex
              </button>
            </div>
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
              <span className="block font-mono text-[12.5px] text-muted">% pick up where you left off · edited {ago(last.doc.updatedAt, now)}</span>
              <span className="mt-1.5 block truncate text-[26px] leading-tight text-paper group-hover:underline group-hover:underline-offset-[5px]">
                <MathText inline text={last.title} />
              </span>
            </span>
            <span className="shrink-0 font-mono text-[13px] text-accent">continue writing →</span>
          </Link>
        )}

        {(count > 0 || savedPosts.length > 0) && (
          <>
            {/* find, filter, sort */}
            <div className="sticky top-0 z-20 mt-8 flex flex-col border-y border-rule bg-ink/95 backdrop-blur sm:flex-row sm:items-center">
              <label className="flex items-center gap-2 border-b border-rule py-3 font-mono text-[14px] text-muted sm:w-64 sm:shrink-0 sm:self-stretch sm:border-b-0 sm:border-r sm:py-0 sm:pr-5">
                <span className="shrink-0">\find{"{"}</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="a title, a field" aria-label="Find a document" className="min-w-0 flex-1 bg-transparent text-paper outline-none placeholder:text-muted" />
                <span>{"}"}</span>
              </label>
              <div className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto py-3.5 [scrollbar-width:none] sm:pl-5 [&::-webkit-scrollbar]:hidden">
                {(signedIn ? (["all", "drafts", "published", "saved"] as const) : (["all", "drafts", "published"] as const)).map((t) => (
                  <button key={t} type="button" aria-pressed={show === t} onClick={() => setShow(t)} className={`${TAB} ${show === t ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
                    {t === "saved" ? "read later" : t} <span className="font-mono text-[13px] font-normal text-muted">{t === "all" ? count : t === "published" ? published : t === "saved" ? savedPosts.length : count - published}</span>
                  </button>
                ))}
                <span className={`ml-auto flex shrink-0 items-center gap-3 font-mono text-[12.5px] text-muted ${show === "saved" ? "invisible" : ""}`}>
                  sort
                  {(["edited", "title", "longest"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className={sort === s ? "text-accent" : "hover:text-paper"}>
                      {s}
                    </button>
                  ))}
                </span>
              </div>
            </div>

            {show === "saved" ? (
              savedPosts.length === 0 ? (
                <div className="mt-8 border-l-2 border-rule-strong py-1 pl-5">
                  <p className="text-[17px] text-soft">Nothing to read later yet.</p>
                  <p className={`mt-1 ${HINT}`}>% press the bookmark under a paper or an idea on \discover, and it&apos;s kept here. only you can see this list.</p>
                </div>
              ) : savedListed.length === 0 ? (
                <p className={`py-10 ${HINT}`}>% nothing to read later matches “{query.trim()}”.</p>
              ) : (
                <div className="mt-5 grid items-stretch gap-4 md:grid-cols-2">
                  {savedListed.map((post) => (
                    <SavedBox key={post.kind === "paper" ? post.p.id : post.idea.id} post={post} onUnsave={() => unsave(post)} />
                  ))}
                </div>
              )
            ) : listed.length === 0 ? (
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
