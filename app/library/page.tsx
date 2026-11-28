"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import AvatarControl from "@/components/AvatarControl";
import SiteFooter from "@/components/SiteFooter";
import {
  documentStore,
  indexedDbStore,
  supabaseStore,
  type TheoremDocument,
} from "@/lib/documents";
import { importLegacyDraft } from "@/lib/documents/importLegacyDraft";
import { createClient } from "@/lib/supabase/client";
import { getPublishedSlugsByDocument } from "@/lib/publications";

// "November 25, 2026", the same format as the Discover feed
function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

const TEXT_LINK =
  "text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60 disabled:opacity-50";

export default function LibraryPage() {
  const [documents, setDocuments] = useState<TheoremDocument[] | null>(null); // null = still loading
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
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
      setMoveError("Some documents could not be moved. They are still safe in this browser.");
    } finally {
      setMoving(false);
      refresh();
    }
  }

  async function duplicate(doc: TheoremDocument) {
    const now = Date.now();
    await documentStore.save({
      ...doc,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      metadata: { ...doc.metadata, title: `${doc.metadata.title} (copy)` },
      design: { ...doc.design },
    });
    refresh();
  }

  async function remove(id: string) {
    await documentStore.remove(id);
    setConfirmingDeleteId(null);
    refresh();
  }

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="library" />

      {/* Introduction */}
      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 text-xs font-medium text-paper/65">LOCUS / LIBRARY</p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
          My Library.
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-paper/80 md:text-lg">
          Your documents. Private until you choose to publish.
        </p>
        <div className="mt-10">
          <AvatarControl />
        </div>
      </section>

      {/* Documents */}
      <section className="mx-auto max-w-[1500px] px-6 pb-24 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-paper pb-6">
          <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">Documents</h2>
          <p className="text-xs text-paper/65">
            {documents === null
              ? "LOADING…"
              : `${documents.length} ${documents.length === 1 ? "DOCUMENT" : "DOCUMENTS"} · ${
                  signedIn ? "IN YOUR ACCOUNT" : "STORED IN THIS BROWSER"
                }`}
          </p>
        </div>

        {/* Signed out: explain where documents live */}
        {!signedIn && documents !== null && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-paper/40 py-6">
            <p className="text-sm text-paper/80">
              These documents exist only in this browser.
            </p>
            <Link href="/sign-in" className={TEXT_LINK}>
              Sign in to keep them on every device →
            </Link>
          </div>
        )}

        {/* Signed in, but some documents are still only in this browser */}
        {signedIn && browserOnlyCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-paper/40 py-6">
            <p className="text-sm text-paper/80">
              {browserOnlyCount} {browserOnlyCount === 1 ? "document is" : "documents are"} saved only
              in this browser.
            </p>
            <button onClick={moveIntoAccount} disabled={moving} className={TEXT_LINK}>
              {moving ? "Moving…" : "Move them into your account →"}
            </button>
            {moveError && <p className="w-full text-sm text-paper/80">{moveError}</p>}
          </div>
        )}

        {documents !== null && documents.length === 0 && (
          <div className="border-b border-paper/40 py-16">
            <p className="text-base leading-8 text-paper/80">No documents yet.</p>
            <Link href="/create" className={`mt-4 inline-block ${TEXT_LINK}`}>
              Create your first document →
            </Link>
          </div>
        )}

        {documents?.map((doc) => (
          <article
            key={doc.id}
            className="grid gap-5 border-b border-paper/40 py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
          >
            <div>
              <p className="text-xs font-medium text-paper/75">
                {doc.metadata.field ? doc.metadata.field.toUpperCase() : "NO FIELD"}
              </p>
              <p className="mt-3 text-sm text-paper">
                {publishedSlugs.has(doc.id) ? "PUBLISHED" : "DRAFT · PRIVATE"}
              </p>
              <p className="mt-5 text-sm text-paper/75">{doc.metadata.author}</p>
              <p className="mt-1 text-xs leading-6 text-paper/55">Edited {formatDate(doc.updatedAt)}</p>
            </div>

            <div>
              <h3 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
                {doc.metadata.title || "Untitled"}
              </h3>

              <p className="mt-4 line-clamp-2 max-w-2xl text-base leading-8 text-paper/80">
                {doc.metadata.abstract.trim() || <span className="text-paper/50">No abstract yet.</span>}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-6">
                <Link href={`/documents/${doc.id}`} className={TEXT_LINK}>
                  Open →
                </Link>
                {publishedSlugs.has(doc.id) && (
                  <Link href={`/p/${publishedSlugs.get(doc.id)}`} className={TEXT_LINK}>
                    View publication →
                  </Link>
                )}
                <button onClick={() => duplicate(doc)} className={TEXT_LINK}>
                  Duplicate
                </button>

                {confirmingDeleteId === doc.id ? (
                  <>
                    <button onClick={() => remove(doc.id)} className={TEXT_LINK}>
                      Delete permanently
                    </button>
                    <button onClick={() => setConfirmingDeleteId(null)} className={TEXT_LINK}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button onClick={() => setConfirmingDeleteId(doc.id)} className={TEXT_LINK}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </section>

      <SiteFooter />
    </main>
  );
}