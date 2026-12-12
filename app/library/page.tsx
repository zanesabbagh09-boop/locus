"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import { BUTTON, ERROR, HINT, INPUT, PRIMARY, SMALL } from "@/components/panelUi";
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
import { fieldColor } from "@/lib/fields";

// Your library: the title and whose it is, how much you've written, the document you were last in, and then every
// document, one line each, newest edit first: drafts, published papers, and published papers whose draft has moved
// on ("unpublished changes"). Which is which comes from the database (lib/publications/status.ts).
// A .tex file from elsewhere can be brought in (the button, or drop it anywhere on the page), and the papers
// and ideas you've saved on Discover are kept under "saved".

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
        <div role="menu" aria-label={`Actions for ${title}`} className="absolute right-0 top-full z-30 mt-1 w-60 border border-rule-strong bg-ink py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.28)]">
          {asking ? (
            <div className="px-3.5 pb-1.5 pt-1">
              <p className="font-mono text-[12.5px] leading-5 text-soft">{asking.confirm!.question}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <button type="button" role="menuitem" disabled={busy} onClick={() => act(asking)} className={`border px-2.5 py-1.5 font-mono text-[12.5px] lowercase transition-colors disabled:opacity-50 ${FOCUS} ${asking.danger ? "border-error text-error hover:bg-error hover:text-ink" : "border-accent text-accent hover:bg-accent hover:text-ink"}`}>
                  {busy ? "one moment…" : asking.confirm!.yes}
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
// and a menu for the rest.
function DocumentRow({ row, now, actions }: { row: Row; now: number; actions: Action[] }) {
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
      <KindMark kind={row.kind} size={8} />
      {row.kind}
    </span>
  );
  return (
    <li className="group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-rule py-3.5 transition-colors hover:bg-panel/60 md:grid-cols-[minmax(0,1fr)_minmax(0,20.5rem)_7.5rem_auto] md:gap-x-6 md:py-3">
      <div className="min-w-0 md:pl-3">
        <Link href={open} className={`block truncate text-[20px] leading-snug text-paper after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-[5px] ${FOCUS}`}>
          <MathText inline text={row.title} />
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12.5px] text-muted">
          {kind}
          <span className="md:hidden">edited {agoShort(row.doc.updatedAt, now)}</span>
          <span className="w-full md:hidden">{status}</span>
        </div>
      </div>
      <div className="hidden font-mono text-[12.5px] md:block">{status}</div>
      <div className="hidden font-mono text-[12.5px] text-muted md:block">edited {agoShort(row.doc.updatedAt, now)}</div>
      <div className="self-start md:self-center">
        <RowMenu title={row.title} actions={actions} />
      </div>
    </li>
  );
}

// A paper or idea you saved on Discover.
type SavedPost = { at: number } & ({ kind: "paper"; p: PublicationSummary } | { kind: "idea"; idea: Idea });

function SavedBox({ post, onUnsave }: { post: SavedPost; onUnsave: () => void }) {
  const field = post.kind === "paper" ? post.p.field : post.idea.field;
  const question = post.kind === "idea" && post.idea.body.trim().endsWith("?");
  const href = post.kind === "paper" ? `/p/${post.p.slug}` : `/#post-${post.idea.id}`;
  return (
    <article className={`locus-box flex flex-col px-5 pb-3 pt-4 ${question ? "border-dashed" : ""}`} style={{ "--field": fieldColor(field) } as CSSProperties}>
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
          <div className="mt-3">
            <MathText text={post.idea.body} className="line-clamp-4 text-[18px] leading-[1.55] text-paper" />
          </div>
          <p className="mt-2 text-[15px] text-soft">{post.idea.authorName}</p>
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-3.5">
        <Link href={href} className="font-mono text-[13px] text-accent underline-offset-4 hover:underline">
          {post.kind === "paper" ? "read it" : "see it on discover"}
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

  async function refresh() {
    const { data } = await createClient().auth.getSession();
    const isSignedIn = !!data.session;
    setSignedIn(isSignedIn);
    setBrowserOnlyCount(isSignedIn ? (await indexedDbStore.list()).length : 0);
    setLive(isSignedIn ? await getLiveCopies().catch(() => null) : new Map());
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
    if (row.rebuilt && row.live) return [{ label: "open draft", href: open }, { label: "view live version", href: `/p/${row.live.slug}` }];
    if (!row.live)
      return [
        { label: "open", href: open },
        copy,
        { label: "delete", danger: true, run: () => remove(row), confirm: { question: "sure? this deletes the draft for good.", yes: "delete" } },
      ];
    return [
      { label: "open draft", href: open },
      { label: "view live version", href: `/p/${row.live.slug}` },
      ...(row.status === "changed" ? [{ label: "update publication", href: `${open}?update=1` }] : []),
      { label: "unpublish", danger: true, run: () => takeDown(row), confirm: { question: "sure? the paper comes down. your draft stays.", yes: "unpublish" } },
      copy,
    ];
  }

  // Every document, and every published paper (one whose draft is missing too): the list and its counts, together.
  const entries = documents ? libraryEntries(documents, live ? [...live.values()] : null, hasUnpublishedChanges) : [];
  const rows: Row[] = entries.map((e) => ({ ...e, words: countWords(e.doc.source), title: e.doc.metadata.title.trim() || "Untitled", kind: kindOfDocument(e.doc) }));
  const { published, drafts } = libraryCounts(entries);
  const words = rows.reduce((sum, r) => sum + r.words, 0);
  const last = rows[0]; // the store lists the most recently edited first
  const needle = query.trim().toLowerCase();
  const listed = rows
    .filter((r) => (show === "all" ? true : show === "published" ? !!r.live : r.status === "draft"))
    .filter((r) => !needle || `${r.title} ${r.doc.metadata.abstract} ${r.doc.metadata.field} ${r.kind}`.toLowerCase().includes(needle));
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
        {/* the title, and the bookplate: whose library this is */}
        <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h1 className="text-5xl leading-none md:text-7xl">my library.</h1>
            <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Everything you&apos;re writing, kept private until you choose to publish it.</p>
            <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
              {[
                [documents === null ? "…" : count, count === 1 ? "document" : "documents"],
                [documents === null ? "…" : live ? published : "?", "published"],
                [documents === null ? "…" : live ? drafts : "?", drafts === 1 ? "draft" : "drafts"],
                [documents === null ? "…" : words.toLocaleString(), "words"],
              ].map(([n, label]) => (
                <div key={label}>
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
                {importing ? "importing…" : "import .tex"}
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
                {importing && arxiv.trim() ? "fetching…" : "import from arXiv"}
              </button>
            </form>
            <p className={`mt-3 max-w-xl ${importNote ? (importNote.error ? ERROR : "font-mono text-[12px] leading-5 text-muted") : HINT}`} role={importNote ? "status" : undefined}>
              {importNote ? importNote.text : dragging ? "% let go, and it's imported." : "% have a paper somewhere else? import its .tex file (or drop it anywhere on this page), or bring your own paper over from arXiv."}
            </p>
          </div>
          <div className="flex flex-col items-start lg:items-end">
            {owner && (
              <p className="flex items-center gap-3 border border-rule px-3.5 py-2">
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
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="text-[15px] text-soft">These live only in this browser.</p>
            <Link href="/sign-in" className={BUTTON}>
              sign in to keep them on every device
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
              {moving ? "moving…" : "move into your account"}
            </button>
            {moveError && <p className={`w-full ${ERROR}`}>{moveError}</p>}
          </div>
        )}

        {/* No documents at all: one sentence, one button. */}
        {documents !== null && count === 0 && savedPosts.length === 0 && (
          <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-rule pt-8">
            <p className="text-[19px] text-soft">your first paper is a few lines away.</p>
            <Link href="/create" className={PRIMARY}>
              \create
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
              <span className="block font-mono text-[12.5px] text-muted">% pick up where you left off, edited {ago(last.doc.updatedAt, now)}</span>
              <span className="mt-1.5 block truncate text-[26px] leading-tight text-paper group-hover:underline group-hover:underline-offset-[5px]">
                <MathText inline text={last.title} />
              </span>
            </span>
            <span className="shrink-0 font-mono text-[13px] text-accent">continue writing</span>
          </Link>
        )}

        {(count > 0 || savedPosts.length > 0) && (
          <>
            {/* the tabs, with how many each holds, and find */}
            <div className="sticky top-0 z-20 mt-8 flex flex-col border-y border-rule bg-ink sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-6 overflow-x-auto py-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {(signedIn ? (["all", "drafts", "published", "saved"] as const) : (["all", "drafts", "published"] as const)).map((t) => (
                  <button key={t} type="button" aria-pressed={show === t} onClick={() => setShow(t)} className={`${TAB} ${FOCUS} ${show === t ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
                    {t === "saved" ? "read later" : t}{" "}
                    <span className="font-mono text-[13px] font-normal tabular-nums text-muted">
                      {documents === null ? "…" : t === "all" ? count : t === "published" ? (live ? published : "?") : t === "saved" ? savedPosts.length : live ? drafts : "?"}
                    </span>
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 border-t border-rule py-3 font-mono text-[14px] text-muted sm:w-64 sm:shrink-0 sm:self-stretch sm:border-l sm:border-t-0 sm:py-0 sm:pl-5">
                <span className="shrink-0">\find{"{"}</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="a title, a field" aria-label="Find a document" className="min-w-0 flex-1 bg-transparent text-paper outline-none placeholder:text-muted" />
                <span>{"}"}</span>
              </label>
            </div>

            {live === null && show !== "saved" && (
              <p className={`mt-4 ${ERROR}`} role="alert">
                % couldn&apos;t check which of these are published.{" "}
                <button type="button" onClick={refresh} className="underline underline-offset-4">
                  \retry
                </button>
              </p>
            )}
            <p className="sr-only" role="status">
              {note}
            </p>

            {show === "saved" ? (
              savedPosts.length === 0 ? (
                <div className="mt-8">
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
            ) : count === 0 ? (
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <p className="text-[19px] text-soft">your first paper is a few lines away.</p>
                <Link href="/create" className={PRIMARY}>
                  \create
                </Link>
              </div>
            ) : listed.length === 0 ? (
              <p className="py-8 text-[16px] text-soft">
                {needle ? `nothing here matches “${query.trim()}”.` : show === "drafts" ? "no drafts: everything here is published." : "nothing published yet."}
              </p>
            ) : (
              <ul aria-label={show === "all" ? "Your documents" : show === "drafts" ? "Your drafts" : "Your published papers"}>
                {listed.map((row) => (
                  <DocumentRow key={row.doc.id} row={row} now={now} actions={actionsFor(row)} />
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <SiteFooter />
    </main>
  );
}
