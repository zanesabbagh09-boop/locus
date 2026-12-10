"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { VERSION_NOTE_MAX } from "@/lib/publications/versions";
import {
  getPublicationForDocument,
  publishDocument,
  type SyncLine,
  unpublish,
  type Publication,
} from "@/lib/publications";
import { DEFAULT_METADATA, type TheoremDocument } from "@/lib/documents";
import { fieldColor } from "@/lib/fields";

type PublishBarProps = {
  getDocument: () => TheoremDocument; // the draft exactly as it is right now
  getPdf: () => Promise<Blob>; // the current, error-free preview PDF (throws if not ready)
  getSync?: () => SyncLine[] | null; // where each line of the source landed in that PDF (for \replay)
  onClose: () => void;
};

// Opens under the editor's header when you press \publish: one line saying what will be published,
// one clear button, and what's missing first (a title, a field) if anything is.

const CLOSE = "px-1 text-muted transition-colors hover:text-paper";

export default function PublishBar({ getDocument, getPdf, getSync, onClose }: PublishBarProps) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmingUnpublish, setConfirmingUnpublish] = useState(false);
  const router = useRouter();
  const [note, setNote] = useState(""); // updating: one line on what changed, kept with the new version

  // When the bar opens: are you signed in, and is this draft already published?
  useEffect(() => {
    (async () => {
      const { data } = await createClient().auth.getSession();
      setSignedIn(!!data.session);
      if (!data.session) return;
      try {
        setPublication((await getPublicationForDocument(getDocument().id)) ?? null);
      } catch {
        setPublication(null);
        setMessage({ text: "Couldn't check whether this is published.", error: true });
      }
    })();
    // Only needed once, when the bar opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function publish() {
    setBusy(true);
    setMessage(null);
    const isUpdate = !!publication;
    try {
      const pdf = await getPdf(); // refuses if the preview is stale or has errors
      const result = await publishDocument(getDocument(), pdf, getSync?.(), isUpdate ? note : "");
      setNote("");
      setPublication(result);
      setMessage({ text: isUpdate ? "updated: the public copy matches your draft now." : "published. going to find it on the map…" });
      // the first time, go and watch it arrive: the map opens on the new paper (and offers the way back here)
      if (!isUpdate) router.push(`/locus?at=paper:${result.id}&born=${encodeURIComponent(getDocument().id)}`);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Publishing failed.", error: true });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!publication) return;
    setBusy(true);
    setMessage(null);
    try {
      await unpublish(publication);
      setPublication(null);
      setConfirmingUnpublish(false);
      setMessage({ text: "unpublished. your draft is unchanged." });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Couldn't unpublish.", error: true });
    } finally {
      setBusy(false);
    }
  }

  const doc = getDocument();
  const title = doc.metadata.title.trim();
  const author = doc.metadata.author.trim();
  const field = doc.metadata.field;
  // What publishing needs first (it would refuse anyway): said plainly, with where to fix it. The starter's own
  // "Untitled Article" and "Your Name" count as missing: a paper isn't published under the placeholders.
  const missing =
    !title || title === DEFAULT_METADATA.title
      ? "give it a title (\\title, in the project panel)"
      : !author || author === DEFAULT_METADATA.author
        ? "put your name on it (\\author, in the project panel)"
        : !field
          ? "choose a field (\\field, in the project panel)"
          : null;
  const close = (
    <button type="button" onClick={onClose} className={CLOSE} aria-label="Close" title="Close">
      ✕
    </button>
  );

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule bg-panel px-6 py-2.5 font-mono text-[12.5px]">
      <span className="text-muted">{"\\publish"}</span>

      {signedIn === false ? (
        <>
          <span className="text-soft">publishing needs an account.</span>
          <span className="ml-auto flex items-center gap-4">
            <Link href="/sign-in" className={PRIMARY}>
              sign in to publish →
            </Link>
            {close}
          </span>
        </>
      ) : publication === undefined ? (
        <>
          <span className="text-muted">% checking…</span>
          <span className="ml-auto">{close}</span>
        </>
      ) : publication ? (
        <>
          <span className="flex min-w-0 items-center gap-2 text-soft">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#859900]" />
            published at
            <Link href={`/p/${publication.slug}`} target="_blank" className="truncate text-paper underline-offset-4 hover:underline">
              /p/{publication.slug} ↗
            </Link>
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-4">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, VERSION_NOTE_MAX))}
              onKeyDown={(e) => e.key === "Enter" && !busy && publish()}
              placeholder="what changed? (one line, optional)"
              aria-label="What changed in this version"
              title="Kept with the new version: readers see it in the paper's history"
              className="w-[270px] max-w-full border border-rule bg-transparent px-2.5 py-1.5 text-[12.5px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
            />
            <button type="button" onClick={publish} disabled={busy} className={PRIMARY} title="Replace the public copy with your draft as it is now">
              {busy ? "updating…" : "update publication ↻"}
            </button>
            {confirmingUnpublish ? (
              <>
                <button type="button" onClick={remove} disabled={busy} className={`${SMALL} !text-error`}>
                  unpublish for good
                </button>
                <button type="button" onClick={() => setConfirmingUnpublish(false)} className={SMALL}>
                  keep it
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmingUnpublish(true)} className={SMALL}>
                unpublish
              </button>
            )}
            {close}
          </span>
        </>
      ) : (
        <>
          <span className="min-w-0 truncate text-soft">
            “<span className="text-paper">{title || "Untitled"}</span>” · {doc.metadata.author.trim() || "Anonymous"}
            {field && (
              <>
                {" · "}
                <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
              </>
            )}
          </span>
          <span className="ml-auto flex items-center gap-4">
            {missing && <span className="text-muted">next: {missing}</span>}
            <button type="button" onClick={publish} disabled={busy || missing !== null} className={PRIMARY}>
              {busy ? "publishing…" : "publish now →"}
            </button>
            <button type="button" onClick={onClose} className={SMALL}>
              cancel
            </button>
          </span>
        </>
      )}

      {message && (
        <p className={`w-full ${message.error ? "text-error" : "text-soft"}`}>
          {/* the end-of-proof mark: it's done */}
          {!message.error && /^(published|updated)/.test(message.text) && <span className="locus-pop mr-2.5 inline-block text-[22px] leading-none text-accent">∎</span>}
          {message.text}
        </p>
      )}
    </div>
  );
}
