"use client";

import { countWords } from "@/lib/tex/words";
import BraceInput from "@/components/BraceInput";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SideList from "@/components/SideList";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, INPUT, PRIMARY } from "@/components/panelUi";
import Spines, { tone } from "@/components/library/Spines";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleLibrary } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import { documentStore, indexedDbStore, supabaseStore, type TheoremDocument } from "@/lib/documents";
import { importLegacyDraft } from "@/lib/documents/importLegacyDraft";
import { documentFromTex, importTexFiles } from "@/lib/documents/importTex";
import { createClient } from "@/lib/supabase/client";
import { getPublicationForDocument, unpublish } from "@/lib/publications";
import { getLiveCopies, hasUnpublishedChanges, rebuildFromPublished, type LiveCopy } from "@/lib/publications/status";
import { libraryCounts, libraryEntries } from "@/lib/documents/library";
import { kindOfDocument, type TemplateKind } from "@/lib/templates";
import KindMark from "@/components/KindMark";
import StatusMark, { type Status } from "@/components/StatusMark";
import { FieldNames } from "@/components/Pick";
import { documentPaint, FIELDS, fieldsOf } from "@/lib/fields";
import Rose from "@/components/Rose";
import LoadError from "@/components/LoadError";
import When from "@/components/When";
import { whatWentWrong } from "@/lib/wrong";

// Your library, in the colors of its fields: the newest documents as spines on a shelf (components/library/Spines.tsx),
// the one you were last in on a band of its field's color, then the fields you write in down the left (press one and
// it fills with its color, and only its documents stay) and every document, newest edit first: drafts, published
// papers, and published papers whose draft has moved on ("unpublished changes"). Which is which comes from the
// database (lib/publications/status.ts).
//
// Scale: the shelf is one page of books and the list shows one page of rows at a time (PAGE); words are counted
// once a load, not once a keystroke. ?demo=N (development) is a made-up library of N documents: counts, and a page.
// A .tex file from elsewhere can be brought in (the button, or drop it anywhere on the page).

const PAGE = 24; // books on the shelf, and rows a press adds to the list
const FOCUS = "outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";

// A copy of a document, as a new draft: "(copy)" on the title, edited now.
async function duplicateDocument(doc: TheoremDocument) {
  const now = Date.now();
  await documentStore.save({ ...doc, id: crypto.randomUUID(), createdAt: now, updatedAt: now, metadata: { ...doc.metadata, title: `${doc.metadata.title} (copy)` }, design: { ...doc.design } });
}

type Row = { doc: TheoremDocument; live: LiveCopy | undefined; status: Status; words: number; title: string; kind: TemplateKind; rebuilt: boolean }; // rebuilt: no draft, listed from the published copy

function statusWords(row: Row) {
  if (row.status === "unknown") return "status unknown";
  if (!row.live) return "draft";
  return (
    <>
      published <When at={row.live.publishedAt} />
      {row.status === "changed" && ", unpublished changes"}
    </>
  );
}

type Action = { label: string; href?: string; run?: () => Promise<void> | void; confirm?: { question: string; yes: string }; danger?: boolean };

const ITEM = "flex min-h-10 w-full items-center px-3.5 text-left text-[15px] lowercase text-soft outline-none transition-colors hover:bg-panel hover:text-paper focus-visible:bg-panel focus-visible:text-paper";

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
      setFailed(whatWentWrong(e, "That didn't work. Try again."));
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
              <p className="text-[15px] leading-5 text-soft">{asking.confirm!.question}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <button type="button" role="menuitem" disabled={busy} onClick={() => act(asking)} className={`border px-2.5 py-1.5 text-[15px] lowercase transition-colors disabled:opacity-50 ${FOCUS} ${asking.danger ? "border-error text-error hover:bg-error hover:text-ink" : "border-accent text-accent hover:bg-accent hover:text-ink"}`}>
                  {busy ? <Rose label="one moment" /> : asking.confirm!.yes}
                </button>
                <button type="button" role="menuitem" disabled={busy} onClick={() => setAsking(null)} className={`border border-rule px-2.5 py-1.5 text-[15px] lowercase text-soft transition-colors hover:border-accent hover:text-accent ${FOCUS}`}>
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
function DocumentRow({ row, paint, actions, sample }: { row: Row; paint: CSSProperties; actions: Action[]; sample: boolean }) {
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
  const TITLE = "block truncate text-[20px] font-bold leading-snug tracking-[-0.02em] text-paper";
  return (
    <li className="group relative -mx-3 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-3 py-3.5 transition-colors hover:[background:var(--wash)]" style={paint}>
      <span aria-hidden="true" className="mt-[7px] block h-3.5 w-3.5 self-start border [border-image:var(--ombre)_1]" style={{ background: row.live ? "var(--ombre)" : undefined }} />
      <div className="min-w-0">
        {sample ? (
          <span className={TITLE}>
            <MathText inline text={row.title} />
          </span>
        ) : (
          <Link data-open href={open} className={`${TITLE} after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-[5px] ${FOCUS}`}>
            <MathText inline text={row.title} />
          </Link>
        )}
        <div className="locus-meta mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
          <FieldNames fields={fieldsOf(row.doc.metadata)} />
          {kind}
          <span>
            edited <When at={row.doc.updatedAt} />
          </span>
          {status}
        </div>
      </div>
      <div className="self-start md:self-center">{sample ? <span className="block h-11 w-11" /> : <RowMenu title={row.title} actions={actions} />}</div>
    </li>
  );
}

function LastOne({ href, paint, children }: { href?: string; paint: CSSProperties; children: ReactNode }) {
  const look = "mt-12 block [background:var(--ombre)] p-6 text-ink sm:p-8";
  return href ? (
    <Link href={href} className={`${look} transition-opacity hover:opacity-90`} style={paint}>
      {children}
    </Link>
  ) : (
    <div className={look} style={paint}>
      {children}
    </div>
  );
}

// Under the list: the next page, and how much of the whole is here.
function More({ shown, loaded, total, onMore }: { shown: number; loaded: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
      {shown < loaded && (
        <button type="button" onClick={onMore} className="locus-link">
          {Math.min(PAGE, loaded - shown)} more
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
  const [show, setShow] = useState<"all" | "drafts" | "published">("all");
  const [note, setNote] = useState(""); // what the last row action did, for screen readers
  const [importing, setImporting] = useState(false);
  const [arxiv, setArxiv] = useState(""); // an arXiv link or number, to import
  const [importNote, setImportNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [dragging, setDragging] = useState(false); // a file is being held over the page
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [field, setField] = useState<string | null>(null); // only this field's ("": the ones with none)
  const [asking, setAsking] = useState(false); // the box for an arXiv number is open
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
      setImportNote({ text: whatWentWrong(e, "That paper couldn't be imported."), error: true });
    } finally {
      setImporting(false);
    }
  }
  const holdsFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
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
  // Take the paper down; the draft stays, as it is. One whose draft is gone gets a new one from the published copy first:
  // nothing comes down until that draft is saved and can be read back.
  async function takeDown(row: Row) {
    if (row.rebuilt && !((await rebuildFromPublished(row.doc.id)) && (await documentStore.get(row.doc.id)))) throw new Error("couldn't save a draft of it first, so it's still up. try again.");
    const publication = await getPublicationForDocument(row.doc.id);
    if (!publication) throw new Error("couldn't find the published paper. reload and try again.");
    await unpublish(publication);
    setNote(row.rebuilt ? `unpublished “${row.title}”. it's a draft now.` : `unpublished “${row.title}”. the draft is still here.`);
    refresh();
  }
  function actionsFor(row: Row): Action[] {
    const open = `/documents/${row.doc.id}`;
    const copy: Action = { label: "duplicate", run: () => duplicate(row.doc) };
    if (row.status === "unknown") return [{ label: "open", href: open }, copy]; // (not knowing, nothing that could take a paper down)
    // A published paper with no draft: opening it, or taking it down, makes the draft again from the published copy.
    // (Pictures uploaded to the old draft went with it: only the paper's PDF still has them.)
    if (row.rebuilt && row.live)
      return [
        { label: "open draft", href: open },
        { label: "view live version", href: `/p/${row.live.slug}` },
        { label: "stats", href: `/dashboard/${row.live.slug}` },
        { label: "unpublish", danger: true, run: () => takeDown(row), confirm: { question: "sure? the paper comes down and becomes a draft again, without any pictures you uploaded.", yes: "unpublish" } },
      ];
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
            doc: { id: b.id, createdAt: b.updatedAt, updatedAt: b.updatedAt, source: "", metadata: { title: b.title, abstract: "", field: b.field, fields: b.fields } } as unknown as TheoremDocument,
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
  const last = rows[0]; // the store lists the most recently edited first
  const needle = query.trim().toLowerCase();
  const listed = rows
    .filter((r) => (show === "all" ? true : show === "published" ? !!r.live : r.status === "draft"))
    .filter((r) => field === null || fieldsOf(r.doc.metadata).includes(field) || (field === "" && !r.doc.metadata.field))
    .filter((r) => !needle || `${r.title} ${r.doc.metadata.abstract} ${fieldsOf(r.doc.metadata).join(" ")} ${r.kind}`.toLowerCase().includes(needle));
  const whole = needle || field !== null ? listed.length : show === "all" ? count : show === "published" ? published : drafts; // how many the list would hold, were all of them here
  const paintOf = (r: Row) => documentPaint(r.doc.id, fieldsOf(r.doc.metadata)) as CSSProperties;
  const books = rows.slice(0, PAGE).map((r) => ({ id: r.doc.id, title: r.title, fields: fieldsOf(r.doc.metadata), paint: paintOf(r), words: r.words, published: !!r.live }));
  // The fields there are documents in, in the site's own order, the ones with none last.
  const fields = [...FIELDS, ""].map((f) => ({ field: f as string, n: rows.filter((r) => (f ? fieldsOf(r.doc.metadata).includes(f) : !r.doc.metadata.field)).length })).filter((f) => f.n > 0);
  const partly = rows.length < count; // (a sample holds only its newest: no counting a field from those)
  const pick = (t: typeof show) => {
    setShow(t);
    setShown(PAGE);
  };
  const waiting = documents === null && !sample && !loadFailed;

  return (
    <>
      <SiteHeader active="library" />
      <main className="min-h-dvh flex-1 bg-ink text-paper">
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
          {/* the title, and what can be started */}
          <div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-9">
                <h1 className="locus-head locus-big">my library.</h1>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  <Link href="/create" className={`${PRIMARY} font-mono`}>
                    {"\\create"}
                  </Link>
                  <Link href="/templates" style={{ "--tone": "var(--field-psychology)" } as CSSProperties} className="locus-bar-link mx-0! gap-2 font-sans! font-bold! disabled:opacity-50">
                    from a template
                  </Link>
                  <button type="button" style={{ "--tone": "var(--field-mathematics)" } as CSSProperties} className="locus-bar-link mx-0! gap-2 font-sans! font-bold! disabled:opacity-50" disabled={importing} onClick={() => fileInput.current?.click()}>
                    {importing ? <><Rose label={null} /> importing</> : "import .tex"}
                  </button>
                  <button type="button" style={{ "--tone": "var(--field-economics)" } as CSSProperties} className="locus-bar-link mx-0! gap-2 font-sans! font-bold! disabled:opacity-50" aria-expanded={asking} onClick={() => setAsking(!asking)}>
                    from arXiv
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
              </div>
              {asking && (
                <form
                  className="ml-auto mt-3 flex max-w-xl items-center gap-2 max-sm:flex-col max-sm:items-stretch"
                  onSubmit={(e) => {
                    e.preventDefault();
                    importArxiv();
                  }}
                >
                  <input autoFocus value={arxiv} onChange={(e) => setArxiv(e.target.value)} aria-label="An arXiv link or number" placeholder="arxiv.org/abs/2301.01234" className={`${INPUT} min-h-10 min-w-0 pointer-coarse:min-h-11 flex-1 font-mono text-[17px]! sm:text-[14px]!`} />
                  <button type="submit" className={BUTTON} disabled={importing || !arxiv.trim()}>
                    {importing && arxiv.trim() ? <><Rose label={null} /> fetching</> : "import it"}
                  </button>
                </form>
              )}
              {(importNote || dragging) && (
                <p className={`mt-3 max-w-xl ${importNote?.error ? ERROR : "locus-meta text-muted"}`} role={importNote ? "status" : undefined}>
                  {importNote ? importNote.text : "% let go to import"}
                </p>
              )}
              {/* Signed out: say where the documents live, and how to keep them */}
              {!signedIn && documents !== null && !sample && (
                <p className="locus-meta mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
                  % only in this browser.
                  <Link href="/sign-in" className="locus-link text-paper">
                    sign in to keep them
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
          </div>

          {waiting && (
            <div className="mt-12 flex h-[320px] items-center border-b border-rule-strong">
              <Rose />
            </div>
          )}
          {count > 0 && (
            <div className="mt-12">
              <Spines books={books} lit={field} sample={sample} />
              <p className="locus-meta mt-3 flex flex-wrap items-center justify-between gap-x-5 text-muted">
                <span>solid is published, an outline is a draft{sample && " (sample)"}</span>
                <span>{words !== null && `${words.toLocaleString()} ${words === 1 ? "word" : "words"}`}</span>
              </p>
            </div>
          )}

          {/* where you left off, on its field's color */}
          {last && (
            <LastOne href={sample ? undefined : `/documents/${last.doc.id}`} paint={paintOf(last)}>
              <span className="block text-[16px]">
                where you left off, <When at={last.doc.updatedAt} />
              </span>
              <span className="mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
                <span className="line-clamp-2 min-w-0 max-w-[24ch] text-[clamp(28px,3.6vw,48px)] font-bold leading-[1.06] tracking-[-0.03em]">
                  <MathText inline text={last.title} />
                </span>
                <span className="text-[18px] underline underline-offset-4">continue writing</span>
              </span>
            </LastOne>
          )}

          {loadFailed && <LoadError what="your library" onRetry={refresh} className="mt-[72px]" />}

          {/* No documents at all: one line, one arrow. */}
          {!waiting && !loadFailed && count === 0 && (
            <p className="locus-meta mt-[72px] flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
              % nothing written yet
              <Link href="/create" className="locus-link text-paper font-mono">
                {"\\create"}
              </Link>
            </p>
          )}

          {count > 0 && (
            <div className="mt-14 grid gap-x-14 gap-y-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
              <SideList
                label="Which field"
                chosen={field ?? "all"}
                onPick={(key) => (setField(key === "all" ? null : key), setShown(PAGE))}
                items={[
                  { key: "all", name: "everything", color: "var(--color-accent)", count: waiting ? "" : shortCount(count) },
                  ...fields.map(({ field: f, n }) => ({ key: f, name: f === "" ? "no field yet" : f.toLowerCase(), color: tone(f), count: partly ? undefined : shortCount(n) })),
                ]}
              />
              <div className="min-w-0">
              {/* the tabs, with how many each holds, and find */}
              <div className={`sticky top-[var(--bar-h)] z-20 flex flex-wrap items-center gap-x-6 border-b-2 bg-ink`} style={{ borderColor: field === null ? "var(--color-rule-strong)" : tone(field) }}>
                <div className="flex min-w-0 flex-wrap gap-x-5" role="group" aria-label="Which documents">
                  {(["all", "drafts", "published"] as const).map((t) => {
                    const n = t === "all" ? count : t === "published" ? (live ? published : null) : live ? drafts : null;
                    return (
                      <button key={t} type="button" aria-pressed={show === t} onClick={() => pick(t)} className="calm-tab">
                        {t} <span className="font-normal tabular-nums text-muted">{waiting ? "" : n === null ? "?" : shortCount(n)}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center max-sm:w-full max-sm:border-t max-sm:border-rule sm:ml-auto">
                  <BraceInput command="find" id="library-find" value={query} onChange={(q) => (setQuery(q), setShown(PAGE))} placeholder="a title, a field" label="Find a document" />
                </div>
              </div>

              {live === null && (
                <p className={`mt-4 ${ERROR}`} role="alert">
                  % couldn&apos;t check which of these are published.{" "}
                  <button type="button" onClick={refresh} className="locus-control font-mono">
                    \retry
                  </button>
                </p>
              )}
              <p className="sr-only" role="status">
                {note}
              </p>

              {listed.length === 0 ? (
                <p className="locus-meta py-6 text-muted">% {needle ? `nothing here matches “${query.trim()}”.` : show === "drafts" ? "no drafts here." : show === "published" ? "nothing published here yet." : "nothing here yet."}</p>
              ) : (
                <>
                  <ul aria-label={show === "all" ? "Your documents" : show === "drafts" ? "Your drafts" : "Your published papers"}>
                    {listed.slice(0, shown).map((row) => (
                      <DocumentRow key={row.doc.id} row={row} paint={paintOf(row)} actions={sample ? [] : actionsFor(row)} sample={sample} />
                    ))}
                  </ul>
                  <More shown={Math.min(shown, listed.length)} loaded={listed.length} total={Math.max(whole, listed.length)} onMore={() => setShown(shown + PAGE)} />
                </>
              )}
              </div>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
