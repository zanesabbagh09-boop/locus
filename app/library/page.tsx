"use client";

import BraceInput from "@/components/BraceInput";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import { BUTTON, ERROR, INPUT, PRIMARY } from "@/components/panelUi";
import DotFrame from "@/components/dots/DotFrame";
import DotShelf, { type Book } from "@/components/dots/DotShelf";
import DotCount from "@/components/dots/DotCount";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleLibrary } from "@/lib/dots/demo";
import { glyphOf } from "@/lib/dots/glyph";
import { shortCount } from "@/lib/count";
import { documentStore, indexedDbStore, supabaseStore, type TheoremDocument } from "@/lib/documents";
import { importLegacyDraft } from "@/lib/documents/importLegacyDraft";
import { documentFromTex, importTexFiles } from "@/lib/documents/importTex";
import { createClient } from "@/lib/supabase/client";
import { getPublicationForDocument, getPublicationsByIds, unpublish, type PublicationSummary } from "@/lib/publications";
import { getLiveCopies, hasUnpublishedChanges, shortDate, type LiveCopy } from "@/lib/publications/status";
import { libraryCounts, libraryEntries } from "@/lib/documents/library";
import { kindOfDocument, type TemplateKind } from "@/lib/templates";
import KindMark from "@/components/KindMark";
import StatusMark, { type Status } from "@/components/StatusMark";
import { getIdeasByIds, type Idea } from "@/lib/ideas";
import { listSaved, setSaved } from "@/lib/social/saves";
import { fieldColor, fieldMark } from "@/lib/fields";
import Rose from "@/components/Rose";
import LoadError from "@/components/LoadError";

// Your library: the title and whose it is beside the shelf (your newest documents as books: each one's glyph, filled
// when it's published, rings while it's a draft), how much you've written, the document you were last in, and then
// every document, one line each, newest edit first: drafts, published papers, and published papers whose draft has
// moved on ("unpublished changes"). Which is which comes from the database (lib/publications/status.ts).
//
// Scale: the shelf is one page of books and the list shows one page of rows at a time (PAGE); words are counted
// once a load, not once a keystroke. ?demo=N (development) is a made-up library of N documents: counts, and a page.
// A .tex file from elsewhere can be brought in (the button, or drop it anywhere on the page), and the papers
// and ideas you've saved on Discover are kept under "saved".

const PAGE = 24; // books on the shelf, and rows a press adds to the list
const COUNTED = 30; // a count this small is drawn as dots
const FOCUS = "outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";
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

type Row = { doc: TheoremDocument; live: LiveCopy | undefined; status: Status; words: number; title: string; kind: TemplateKind; rebuilt: boolean }; // rebuilt: no draft, listed from the published copy

function statusWords(row: Row) {
  if (row.status === "unknown") return "status unknown";
  if (!row.live) return "draft";
  return `published ${shortDate(row.live.publishedAt)}${row.status === "changed" ? ", unpublished changes" : ""}`;
}

// "just now", "12m ago", "2h ago", "yesterday", "3d ago", then the date.
function agoShort(ms: number, now: number) {
  const min = Math.round((now - ms) / 60_000);
  if (min < 2) return "just now";
  if (min < 60) return `${min}m ago`;
  if (min < 60 * 24) return `${Math.round(min / 60)}h ago`;
  if (min < 60 * 48) return "yesterday";
  if (min < 60 * 24 * 7) return `${Math.round(min / (60 * 24))}d ago`;
  return shortDate(ms);
}

type Action = { label: string; href?: string; run?: () => Promise<void> | void; confirm?: { question: string; yes: string }; danger?: boolean };

const ITEM = "flex min-h-10 w-full items-center px-3.5 text-left font-mono text-[13px] lowercase text-soft outline-none transition-colors hover:bg-panel hover:text-paper focus-visible:bg-panel focus-visible:text-paper";

// The row's actions, folded into one menu so the row stays a line of text. Arrow keys move through it, Escape
// closes it; delete and unpublish ask first, in the menu itself.
function RowMenu({ title, actions }: { title: string; actions: Action[] }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = (refocus = false) => {
    setOpen(false);
    setAsking(null);
    setFailed("");
    if (refocus) button.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, asking]);
  async function act(a: Action) {
    if (a.confirm && asking !== a) return setAsking(a);
    if (!a.run) return;
    setBusy(true);
    setFailed("");
    try {
      await a.run();
      close();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return close(true);
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const items = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };
  return (
    <div ref={box} className={`relative ${open ? "z-30" : "z-10"}`} onKeyDown={keys}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${title}`}
        title="More"
        onClick={() => (open ? close() : setOpen(true))}
        className={`flex h-11 w-11 items-center justify-center text-muted transition-colors hover:text-paper ${FOCUS} ${open ? "text-paper" : ""}`}
      >
        <svg width="16" height="4" viewBox="0 0 16 4" aria-hidden="true">
          <circle cx="2" cy="2" r="1.5" fill="currentColor" />
          <circle cx="8" cy="2" r="1.5" fill="currentColor" />
          <circle cx="14" cy="2" r="1.5" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <div role="menu" aria-label={`Actions for ${title}`} className="absolute right-0 top-full z-30 mt-1 w-60 border border-rule-strong bg-ink py-1.5">
          {asking ? (
            <div className="px-3.5 pb-1.5 pt-1">
              <p className="font-mono text-[12.5px] leading-5 text-soft">{asking.confirm!.question}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <button type="button" role="menuitem" disabled={busy} onClick={() => act(asking)} className={`border px-2.5 py-1.5 font-mono text-[12.5px] lowercase transition-colors disabled:opacity-50 ${FOCUS} ${asking.danger ? "border-error text-error hover:bg-error hover:text-ink" : "border-accent text-accent hover:bg-accent hover:text-ink"}`}>
                  {busy ? <Rose label="one moment" /> : asking.confirm!.yes}
                </button>
                <button type="button" role="menuitem" disabled={busy} onClick={() => setAsking(null)} className={`border border-rule px-2.5 py-1.5 font-mono text-[12.5px] lowercase text-soft transition-colors hover:border-accent hover:text-accent ${FOCUS}`}>
                  keep it
                </button>
              </div>
            </div>
          ) : (
            actions.map((a) =>
              a.href ? (
                <Link key={a.label} href={a.href} role="menuitem" className={ITEM} onClick={() => close()}>
                  {a.label}
                </Link>
              ) : (
                <button key={a.label} type="button" role="menuitem" disabled={busy} onClick={() => act(a)} className={`${ITEM} ${a.danger ? "hover:!text-error focus-visible:!text-error" : ""}`}>
                  {a.label}
                </button>
              ),
            )
          )}
          {failed && <p className={`px-3.5 pt-1.5 ${ERROR}`} role="alert">{failed}</p>}
        </div>
      )}
    </div>
  );
}

// One document, one line: its title (the whole row opens it), its kind, its status and when it was last edited,
// and a menu for the rest. (A sample row opens nothing.)
function DocumentRow({ row, now, actions, sample }: { row: Row; now: number; actions: Action[]; sample: boolean }) {
  const open = `/documents/${row.doc.id}`;
  const status = (
    <span className="flex items-start gap-2">
      <span className="flex h-[1.5em] items-center">
        <StatusMark status={row.status} />
      </span>
      <span className={row.status === "draft" || row.status === "unknown" ? "text-muted" : "text-soft"}>{statusWords(row)}</span>
    </span>
  );
  const kind = (
    <span className="flex items-center gap-2">
      <KindMark kind={row.kind} size={8} className="text-muted!" />
      {row.kind}
    </span>
  );
  const TITLE = "block truncate text-[19px] font-bold leading-snug tracking-[-0.02em] text-paper";
  return (
    <li className="group relative grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-rule py-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,20.5rem)_7.5rem_auto] md:gap-x-6 md:py-3">
      <div className="min-w-0">
        {sample ? (
          <span className={TITLE}>
            <MathText inline text={row.title} />
          </span>
        ) : (
          <Link href={open} className={`${TITLE} after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-[5px] ${FOCUS}`}>
            <MathText inline text={row.title} />
          </Link>
        )}
        <div className="locus-meta mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
          {kind}
          <span className="md:hidden">edited {agoShort(row.doc.updatedAt, now)}</span>
          <span className="w-full md:hidden">{status}</span>
        </div>
      </div>
      <div className="locus-meta hidden md:block">{status}</div>
      <div className="locus-meta hidden text-muted md:block">edited {agoShort(row.doc.updatedAt, now)}</div>
      <div className="self-start md:self-center">{sample ? <span className="block h-11 w-11" /> : <RowMenu title={row.title} actions={actions} />}</div>
    </li>
  );
}

// A paper or idea you saved on Discover.
type SavedPost = { at: number } & ({ kind: "paper"; p: PublicationSummary } | { kind: "idea"; idea: Idea });

function SavedRow({ post, onUnsave }: { post: SavedPost; onUnsave: () => void }) {
  const field = post.kind === "paper" ? post.p.field : post.idea.field;
  const question = post.kind === "idea" && post.idea.body.trim().endsWith("?");
  const href = post.kind === "paper" ? `/p/${post.p.slug}` : `/#post-${post.idea.id}`;
  return (
    <li className="border-b border-rule py-5">
      <p className="locus-meta" style={{ color: fieldColor(field) }}>
        {post.kind === "paper" ? "\\paper" : question ? "\\question" : "\\idea"}
        <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(field) }} />
        {field.toLowerCase()} <span className="text-muted">· added {shortDate(post.at)}</span>
      </p>
      {post.kind === "paper" ? (
        <>
          <Link href={href} className="locus-title mt-2 block w-fit max-w-full underline-offset-[5px] hover:underline">
            <MathText inline text={post.p.title} />
          </Link>
          <p className="locus-meta mt-2 text-soft">{post.p.authorName}</p>
          {(post.p.abstract || post.p.excerpt) && <TexPreview text={post.p.abstract || post.p.excerpt} className="mt-2 line-clamp-2 block max-w-[72ch] text-[16px] leading-[1.5] text-soft" />}
        </>
      ) : (
        <>
          <MathText text={post.idea.body} className="mt-2 line-clamp-4 max-w-[72ch] text-[19px] leading-[1.45] text-paper" />
          <p className="locus-meta mt-2 text-soft">{post.idea.authorName}</p>
        </>
      )}
      <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Link href={href} className="locus-arrow locus-meta">
          {post.kind === "paper" ? "read it" : "see it on discover"} <span className="locus-arr">→</span>
        </Link>
        <button type="button" className="locus-control ml-auto" onClick={onUnsave}>
          unsave
        </button>
      </p>
    </li>
  );
}

// Under the list: the next page, and how much of the whole is here.
function More({ shown, loaded, total, onMore }: { shown: number; loaded: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
      {shown < loaded && (
        <button type="button" onClick={onMore} className="locus-arrow">
          {Math.min(PAGE, loaded - shown)} more <span aria-hidden="true">↓</span>
        </button>
      )}
      <span>
        % {shown.toLocaleString()} of {total.toLocaleString()}
        {loaded < total && shown >= loaded && ": the newest"}
      </span>
    </p>
  );
}

export default function LibraryPage() {
  const [documents, setDocuments] = useState<TheoremDocument[] | null>(null); // null = still loading
  const [signedIn, setSignedIn] = useState(false);
  const [browserOnlyCount, setBrowserOnlyCount] = useState(0); // signed in: documents still only in this browser
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState("");
  const [live, setLive] = useState<Map<string, LiveCopy> | null>(new Map()); // documentId → its publication; null = couldn't ask
  const [now, setNow] = useState(0); // when the list was read: "3 hours ago" counts back from here
  const [show, setShow] = useState<"all" | "drafts" | "published" | "saved">("all");
  const [note, setNote] = useState(""); // what the last row action did, for screen readers
  const [owner, setOwner] = useState<{ id: string; name: string } | null>(null); // whose library (signed in): for the bookplate
  const [savedPosts, setSavedPosts] = useState<SavedPost[]>([]); // papers and ideas you kept to read later, on Discover
  const [importing, setImporting] = useState(false);
  const [arxiv, setArxiv] = useState(""); // an arXiv link or number, to import
  const [importNote, setImportNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [dragging, setDragging] = useState(false); // a file is being held over the page
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE); // rows of the list on screen
  const asked = useDemo(); // ?demo=N: a made-up library of N documents (null: yours)
  const [made, setMade] = useState<SampleLibrary | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleLibrary(asked, Date.now(), PAGE))).catch(() => {});
  }, [asked]);

  // Everything on the page, read again. If it can't be (the database or this browser's storage refused), the page says
  // so with \retry instead of waiting forever.
  const [loadFailed, setLoadFailed] = useState(false);
  async function refresh() {
    try {
      const { data } = await createClient().auth.getSession();
      const isSignedIn = !!data.session;
      setSignedIn(isSignedIn);
      setBrowserOnlyCount(isSignedIn ? (await indexedDbStore.list()).length : 0);
      setLive(isSignedIn ? await getLiveCopies().catch(() => null) : new Map());
      setDocuments(await documentStore.list());
      setLoadFailed(false);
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
    } catch {
      setLoadFailed(true);
    }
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
  async function remove(row: Row) {
    await documentStore.remove(row.doc.id);
    setNote(`deleted “${row.title}”.`);
    refresh();
  }
  // Take the paper down; the draft stays, as it is.
  async function takeDown(row: Row) {
    const publication = await getPublicationForDocument(row.doc.id);
    if (publication) await unpublish(publication);
    setNote(`unpublished “${row.title}”. the draft is still here.`);
    refresh();
  }
  function actionsFor(row: Row): Action[] {
    const open = `/documents/${row.doc.id}`;
    const copy: Action = { label: "duplicate", run: () => duplicate(row.doc) };
    if (row.status === "unknown") return [{ label: "open", href: open }, copy]; // (not knowing, nothing that could take a paper down)
    // A published paper with no draft: opening it makes the draft again from the published copy. Nothing to
    // delete, and no unpublishing a paper whose only copy is the published one.
    if (row.rebuilt && row.live) return [{ label: "open draft", href: open }, { label: "view live version", href: `/p/${row.live.slug}` }, { label: "stats", href: `/dashboard/${row.live.slug}` }];
    if (!row.live)
      return [
        { label: "open", href: open },
        copy,
        { label: "delete", danger: true, run: () => remove(row), confirm: { question: "sure? this deletes the draft for good.", yes: "delete" } },
      ];
    return [
      { label: "open draft", href: open },
      { label: "view live version", href: `/p/${row.live.slug}` },
      { label: "stats", href: `/dashboard/${row.live.slug}` },
      ...(row.status === "changed" ? [{ label: "update publication", href: `${open}?update=1` }] : []),
      { label: "unpublish", danger: true, run: () => takeDown(row), confirm: { question: "sure? the paper comes down. your draft stays.", yes: "unpublish" } },
      copy,
    ];
  }

  // Every document, and every published paper (one whose draft is missing too): the list and its counts, together.
  // Worked out once a load (the words of every document are counted here), not on every keystroke in \find.
  const real = useMemo(() => {
    const entries = documents ? libraryEntries(documents, live ? [...live.values()] : null, hasUnpublishedChanges) : [];
    const rows: Row[] = entries.map((e) => ({ ...e, words: countWords(e.doc.source), title: e.doc.metadata.title.trim() || "Untitled", kind: kindOfDocument(e.doc) }));
    return { rows, ...libraryCounts(entries), words: rows.reduce((sum, r) => sum + r.words, 0) };
  }, [documents, live]);
  // The made-up library's page of rows, in the same shape.
  const sampleRows = useMemo<Row[] | null>(
    () =>
      made
        ? made.books.map((b) => ({
            doc: { id: b.id, createdAt: b.updatedAt, updatedAt: b.updatedAt, source: "", metadata: { title: b.title, abstract: "", field: b.field } } as unknown as TheoremDocument,
            live: b.published ? ({ id: b.id, slug: b.id, documentId: b.id, linked: true, publishedAt: b.updatedAt - 3 * 86_400_000, updatedAt: b.updatedAt, print: null } as unknown as LiveCopy) : undefined,
            status: b.published ? (b.changed ? "changed" : "published") : "draft",
            words: b.words,
            title: b.title,
            kind: "papers",
            rebuilt: false,
          }))
        : null,
    [made],
  );
  const sample = made !== null;
  const rows = sampleRows ?? real.rows;
  const count = made?.count ?? rows.length;
  const published = made?.published ?? real.published;
  const drafts = made?.drafts ?? real.drafts;
  const words = made?.words ?? real.words;
  const last = sample ? undefined : rows[0]; // the store lists the most recently edited first
  const needle = query.trim().toLowerCase();
  const listed = rows
    .filter((r) => (show === "all" ? true : show === "published" ? !!r.live : r.status === "draft"))
    .filter((r) => !needle || `${r.title} ${r.doc.metadata.abstract} ${r.doc.metadata.field} ${r.kind}`.toLowerCase().includes(needle));
  const whole = needle ? listed.length : show === "all" ? count : show === "published" ? published : drafts; // how many the list would hold, were all of them here
  const savedListed = savedPosts.filter((x) => !needle || (x.kind === "paper" ? `${x.p.title} ${x.p.authorName} ${x.p.field} ${x.p.abstract}` : `${x.idea.body} ${x.idea.authorName} ${x.idea.field}`).toLowerCase().includes(needle));
  // The shelf: the newest page of documents, each as its glyph (read from its source, for these few only).
  const books = useMemo<Book[]>(
    () =>
      rows.slice(0, PAGE).map((r, k) => ({
        id: r.doc.id,
        title: r.title,
        glyph: made ? made.books[k].glyph : glyphOf(r.doc.source),
        color: r.doc.metadata.field ? fieldMark(r.doc.metadata.field) : "var(--color-paper)",
        draft: !r.live,
        href: made ? undefined : `/documents/${r.doc.id}`,
      })),
    [rows, made],
  );
  const pick = (t: typeof show) => {
    setShow(t);
    setShown(PAGE);
  };
  const waiting = documents === null && !sample && !loadFailed;

  return (
    <>
      <SiteHeader active="library" />
      <main className={`flex-1 bg-ink text-paper ${waiting ? "min-h-dvh" : ""}`}>
        <section
          className={`locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12 ${dragging ? "outline-dashed outline-2 -outline-offset-8 outline-accent" : ""}`}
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
          {/* the title and what can be started, beside the shelf */}
          <div className="locus-grid gap-y-10">
            <div className="col-span-12 min-w-0 lg:col-span-5">
              <p className="locus-eyebrow">
                <span className="normal-case tracking-normal">{"\\write"}</span>
                {sample && " (sample)"}
                {owner && !sample && ` · ex libris ${owner.name}`}
              </p>
              <h1 className="locus-head mt-4">my library.</h1>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Link href="/create" className={PRIMARY}>
                  {"\\create"}
                </Link>
                <Link href="/templates" className={BUTTON}>
                  from a template
                </Link>
                <button type="button" className={BUTTON} disabled={importing} onClick={() => fileInput.current?.click()}>
                  {importing ? <><Rose label={null} /> importing</> : "import .tex"}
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
              </div>
              <form
                className="mt-3 flex max-w-xl items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  importArxiv();
                }}
              >
                <input value={arxiv} onChange={(e) => setArxiv(e.target.value)} aria-label="An arXiv link or number" placeholder="arxiv.org/abs/2301.01234" className={`${INPUT} min-w-0 flex-1 font-mono !text-[13px]`} />
                <button type="submit" className={BUTTON} disabled={importing || !arxiv.trim()}>
                  {importing && arxiv.trim() ? <><Rose label={null} /> fetching</> : "import from arXiv"}
                </button>
              </form>
              {(importNote || dragging) && (
                <p className={`mt-3 max-w-xl ${importNote?.error ? ERROR : "locus-meta text-muted"}`} role={importNote ? "status" : undefined}>
                  {importNote ? importNote.text : "% let go to import"}
                </p>
              )}
              {/* Signed out: say where the documents live, and how to keep them */}
              {!signedIn && documents !== null && !sample && (
                <p className="locus-meta mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
                  % only in this browser.
                  <Link href="/sign-in" className="locus-arrow text-paper">
                    sign in to keep them <span className="locus-arr">→</span>
                  </Link>
                </p>
              )}
              {/* Signed in, but some documents are still only in this browser */}
              {signedIn && browserOnlyCount > 0 && (
                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-rule pt-4">
                  <p className="locus-meta text-soft">% {browserOnlyCount} only in this browser.</p>
                  <button type="button" onClick={moveIntoAccount} disabled={moving} className={PRIMARY}>
                    {moving ? <><Rose label={null} /> moving</> : "move into your account"}
                  </button>
                  {moveError && <p className={`w-full ${ERROR}`}>{moveError}</p>}
                </div>
              )}
            </div>

            <div className="col-span-12 lg:col-span-7">
              <DotFrame caption={`${count > books.length ? `the shelf · your newest ${books.length} of ${shortCount(count)}` : "the shelf · a book for each document"}${sample ? " (sample)" : ""}`}>
                {waiting ? (
                  <div className="flex min-h-[92px] items-center">
                    <Rose />
                  </div>
                ) : books.length > 0 ? (
                  <DotShelf books={books} label="Your newest documents, each drawn as its sections and what is in them" />
                ) : (
                  <p className="locus-meta flex min-h-[92px] items-center text-muted">% an empty shelf</p>
                )}
              </DotFrame>
              <p className="locus-meta mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-muted">
                <span className="flex items-center gap-2">
                  <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">
                    <circle cx="4.5" cy="4.5" r="4" fill="var(--color-paper)" />
                  </svg>
                  published
                </span>
                <span className="flex items-center gap-2">
                  <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">
                    <circle cx="4.5" cy="4.5" r="3.4" fill="none" stroke="var(--color-paper)" strokeWidth="1.2" />
                  </svg>
                  a draft
                </span>
                <span>a row is a section; a taller book has more</span>
              </p>
              {/* in numbers: dots while they can be counted */}
              <dl className="mt-8 grid grid-cols-3 gap-x-4">
                {(
                  [
                    [live ? published : null, "published paper", "published", false],
                    [live ? drafts : null, "draft", drafts === 1 ? "draft" : "drafts", true],
                    [words, "word", words === 1 ? "word" : "words", false],
                  ] as [number | null, string, string, boolean][]
                ).map(([n, one, name, ring]) => (
                  <div key={one} className="flex flex-col-reverse justify-end gap-3">
                    <dt className="locus-eyebrow">
                      {n !== null && n <= COUNTED && !waiting && <span className="text-paper">{n} </span>}
                      {name}
                    </dt>
                    <dd className="flex h-12 items-end">
                      {waiting ? <Rose /> : n === null ? <span className="locus-meta text-muted">?</span> : <DotCount n={n} label={one} max={COUNTED} cols={10} dot={6} gap={4} ring={ring} className="[&]:text-[clamp(24px,0.9rem+1vw,34px)]" />}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* where you left off */}
          {last && (
            <div className="locus-hair mt-[72px] pt-8 lg:mt-[104px]">
              <p className="locus-eyebrow">where you left off · edited {ago(last.doc.updatedAt, now)}</p>
              <Link href={`/documents/${last.doc.id}`} className="locus-arrow-host mt-3 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
                <span className="locus-title min-w-0 max-w-full truncate">
                  <MathText inline text={last.title} />
                </span>
                <span className="locus-meta shrink-0">
                  continue writing <span className="locus-arr">→</span>
                </span>
              </Link>
            </div>
          )}

          {loadFailed && <LoadError what="your library" onRetry={refresh} className="mt-[72px]" />}

          {/* No documents at all: one line, one arrow. */}
          {!waiting && !loadFailed && count === 0 && savedPosts.length === 0 && (
            <p className="locus-meta mt-[72px] flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
              % nothing written yet.
              <Link href="/create" className="locus-arrow text-paper">
                {"\\create"} <span className="locus-arr">→</span>
              </Link>
            </p>
          )}

          {(count > 0 || savedPosts.length > 0) && (
            <>
              {/* the tabs, with how many each holds, and find */}
              <div className={`sticky top-[var(--bar-h)] z-20 flex flex-wrap items-center gap-x-6 border-y border-rule bg-ink ${last ? "mt-10" : "mt-[72px] lg:mt-[104px]"}`}>
                <div className="locus-filter min-w-0" role="group" aria-label="Which documents">
                  {(signedIn && !sample ? (["all", "drafts", "published", "saved"] as const) : (["all", "drafts", "published"] as const)).map((t) => {
                    const n = t === "all" ? count : t === "published" ? (live ? published : null) : t === "saved" ? savedPosts.length : live ? drafts : null;
                    return (
                      <button key={t} type="button" aria-pressed={show === t} onClick={() => pick(t)}>
                        {t === "saved" ? "read later" : t} <span className="tabular-nums text-muted">{waiting ? "" : n === null ? "?" : shortCount(n)}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center max-sm:w-full max-sm:border-t max-sm:border-rule sm:ml-auto">
                  <BraceInput command="find" id="library-find" value={query} onChange={(q) => (setQuery(q), setShown(PAGE))} placeholder="a title, a field" label="Find a document" />
                </div>
              </div>

              {live === null && show !== "saved" && (
                <p className={`mt-4 ${ERROR}`} role="alert">
                  % couldn&apos;t check which of these are published.{" "}
                  <button type="button" onClick={refresh} className="locus-control">
                    \retry
                  </button>
                </p>
              )}
              <p className="sr-only" role="status">
                {note}
              </p>

              {show === "saved" ? (
                savedPosts.length === 0 ? (
                  <p className="locus-meta py-6 text-muted">% nothing saved yet.</p>
                ) : savedListed.length === 0 ? (
                  <p className="locus-meta py-6 text-muted">% nothing matches “{query.trim()}”.</p>
                ) : (
                  <>
                    <ul aria-label="Saved to read later">
                      {savedListed.slice(0, shown).map((post) => (
                        <SavedRow key={post.kind === "paper" ? post.p.id : post.idea.id} post={post} onUnsave={() => unsave(post)} />
                      ))}
                    </ul>
                    <More shown={Math.min(shown, savedListed.length)} loaded={savedListed.length} total={savedListed.length} onMore={() => setShown(shown + PAGE)} />
                  </>
                )
              ) : count === 0 ? (
                <p className="locus-meta flex flex-wrap items-center gap-x-5 gap-y-2 py-6 text-muted">
                  % nothing written yet.
                  <Link href="/create" className="locus-arrow text-paper">
                    {"\\create"} <span className="locus-arr">→</span>
                  </Link>
                </p>
              ) : listed.length === 0 ? (
                <p className="locus-meta py-6 text-muted">% {needle ? `nothing here matches “${query.trim()}”.` : show === "drafts" ? "no drafts." : "nothing published yet."}</p>
              ) : (
                <>
                  <ul aria-label={show === "all" ? "Your documents" : show === "drafts" ? "Your drafts" : "Your published papers"}>
                    {listed.slice(0, shown).map((row) => (
                      <DocumentRow key={row.doc.id} row={row} now={now} actions={sample ? [] : actionsFor(row)} sample={sample} />
                    ))}
                  </ul>
                  <More shown={Math.min(shown, listed.length)} loaded={listed.length} total={Math.max(whole, listed.length)} onMore={() => setShown(shown + PAGE)} />
                </>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}
