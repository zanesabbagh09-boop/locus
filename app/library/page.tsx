"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import {
  documentStore,
  indexedDbStore,
  supabaseStore,
  type TheoremDocument,
} from "@/lib/documents";
import { importLegacyDraft } from "@/lib/documents/importLegacyDraft";
import { createClient } from "@/lib/supabase/client";
import { getPublishedSlugsByDocument } from "@/lib/publications";
import { fieldColor } from "@/lib/fields";

// Your documents, each a panel like the posts on Discover, headed the way LaTeX would write it:
// \draft[physics] while it's private, \paper[physics] once it's published.

// "dec 6" this year, "dec 6, 2025" before.
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d
    .toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" })
    .toLowerCase();
}

// A copy of a document, as a new draft: "(copy)" on the title, edited now.
async function duplicateDocument(doc: TheoremDocument) {
  const now = Date.now();
  await documentStore.save({
    ...doc,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    metadata: { ...doc.metadata, title: `${doc.metadata.title} (copy)` },
    design: { ...doc.design },
  });
}

function DocumentPanel({
  doc,
  slug,
  onDuplicate,
  onDelete,
}: {
  doc: TheoremDocument;
  slug: string | undefined; // its public link, if it's published
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const field = doc.metadata.field;
  const color = field ? fieldColor(field) : "var(--color-rule-strong)";
  const title = doc.metadata.title.trim() || "Untitled";
  const author = doc.metadata.author.trim();
  const abstract = doc.metadata.abstract.trim();
  const open = `/documents/${doc.id}`;
  return (
    <article className="locus-rise flex flex-col border-l-2 border-[var(--field)] bg-panel px-5 pb-3 pt-3.5" style={{ "--field": color } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-4 font-mono text-[13px]">
        <span>
          <span className="text-muted">{slug ? "\\paper" : "\\draft"}</span>
          {field && (
            <>
              <span className="text-faint">[</span>
              <span style={{ color }}>{field.toLowerCase()}</span>
              <span className="text-faint">]</span>
            </>
          )}
        </span>
        <span className="shrink-0 text-faint">edited {shortDate(doc.updatedAt)}</span>
      </div>

      <Link href={open} className="mt-3 w-fit max-w-full text-[26px] leading-tight text-paper underline-offset-[5px] hover:underline">
        <MathText inline text={title} />
      </Link>
      {author && <p className="mt-1 text-[15px] text-soft">{author}</p>}
      {abstract && (
        <p className="mt-2.5 line-clamp-2 max-w-3xl text-[15.5px] leading-7 text-soft">
          <MathText inline text={abstract} />
        </p>
      )}

      <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2">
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

export default function LibraryPage() {
  const [documents, setDocuments] = useState<TheoremDocument[] | null>(null); // null = still loading
  const [signedIn, setSignedIn] = useState(false);
  const [browserOnlyCount, setBrowserOnlyCount] = useState(0); // signed in: documents still only in this browser
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState("");
  const [publishedSlugs, setPublishedSlugs] = useState<Map<string, string>>(new Map()); // documentId → slug

  async function refresh() {
    const { data } = await createClient().auth.getSession();
    const isSignedIn = !!data.session;
    setSignedIn(isSignedIn);
    setBrowserOnlyCount(isSignedIn ? (await indexedDbStore.list()).length : 0);
    setPublishedSlugs(
      isSignedIn ? await getPublishedSlugsByDocument().catch(() => new Map<string, string>()) : new Map()
    );
    setDocuments(await documentStore.list());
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

  const count = documents?.length ?? 0;
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="library" />

      <section className="mx-auto max-w-[980px] px-6 pb-24 pt-16 lg:px-12 lg:pt-24">
        <p className="font-mono text-[13px] text-muted">\library</p>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
          <h1 className="text-5xl leading-none md:text-7xl">my library.</h1>
          <Link href="/create" className={PRIMARY}>
            + new document
          </Link>
        </div>
        <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Your documents. Private until you choose to publish.</p>

        <div className="mt-10 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule pb-3 font-mono text-[12.5px]">
          <span className="text-muted">{documents === null ? "loading…" : `${count} ${count === 1 ? "document" : "documents"}`}</span>
          {documents !== null && <span className="text-faint">% {signedIn ? "in your account, on every device" : "stored in this browser"}</span>}
        </div>

        {/* Signed out: say where the documents live, and how to keep them */}
        {!signedIn && documents !== null && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-rule px-4 py-3">
            <p className="text-[15px] text-soft">These live only in this browser.</p>
            <Link href="/sign-in" className={BUTTON}>
              sign in to keep them on every device →
            </Link>
          </div>
        )}

        {/* Signed in, but some documents are still only in this browser */}
        {signedIn && browserOnlyCount > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-accent px-4 py-3">
            <p className="text-[15px] text-soft">
              {browserOnlyCount} {browserOnlyCount === 1 ? "document is" : "documents are"} saved only in this browser.
            </p>
            <button type="button" onClick={moveIntoAccount} disabled={moving} className={PRIMARY}>
              {moving ? "moving…" : "move into your account →"}
            </button>
            {moveError && <p className={`w-full ${ERROR}`}>{moveError}</p>}
          </div>
        )}

        {documents !== null && documents.length === 0 && (
          <div className="mt-6 border-l-2 border-rule-strong py-1 pl-5">
            <p className="text-[17px] text-soft">No documents yet.</p>
            <p className={`mt-1 ${HINT}`}>% \create opens the editor with a fresh paper to write into.</p>
            <Link href="/create" className={`mt-4 inline-block ${PRIMARY}`}>
              start your first →
            </Link>
          </div>
        )}

        {documents !== null && documents.length > 0 && (
          <div className="mt-4 flex flex-col gap-3">
            {documents.map((doc) => (
              <DocumentPanel key={doc.id} doc={doc} slug={publishedSlugs.get(doc.id)} onDuplicate={() => duplicate(doc)} onDelete={() => remove(doc.id)} />
            ))}
          </div>
        )}
      </section>

      <SiteFooter />
    </main>
  );
}
