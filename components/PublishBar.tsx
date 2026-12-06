"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import {
  getPublicationForDocument,
  publishDocument,
  unpublish,
  type Publication,
} from "@/lib/publications";
import type { TheoremDocument } from "@/lib/documents";
import { fieldColor } from "@/lib/fields";

type PublishBarProps = {
  getDocument: () => TheoremDocument; // the draft exactly as it is right now
  getPdf: () => Promise<Blob>; // the current, error-free preview PDF (throws if not ready)
  onClose: () => void;
};

// Opens under the editor's header when you press \publish: one line saying what will be published,
// one clear button, and what's missing first (a title, a field) if anything is.

const CLOSE = "px-1 text-faint transition-colors hover:text-paper";

export default function PublishBar({ getDocument, getPdf, onClose }: PublishBarProps) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmingUnpublish, setConfirmingUnpublish] = useState(false);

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
      const result = await publishDocument(getDocument(), pdf);
      setPublication(result);
      setMessage({ text: isUpdate ? "updated: the public copy matches your draft now." : "published. it's on discover now." });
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
  const field = doc.metadata.field;
  // What publishing needs first (it would refuse anyway): said plainly, with where to fix it.
  const missing = !title ? "add a title (\\title, in the project panel)" : !field ? "choose a field (\\field, in the project panel)" : null;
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
          <span className="text-faint">% checking…</span>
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
            <button type="button" onClick={publish} disabled={busy} className={PRIMARY} title="Replace the public copy with your draft as it is now">
              {busy ? "updating…" : "update publication ↻"}
            </button>
            {confirmingUnpublish ? (
              <>
                <button type="button" onClick={remove} disabled={busy} className={`${SMALL} !text-[#dc322f]`}>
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
            {missing && <span className="text-faint">next: {missing}</span>}
            <button type="button" onClick={publish} disabled={busy || missing !== null} className={PRIMARY}>
              {busy ? "publishing…" : "publish now →"}
            </button>
            <button type="button" onClick={onClose} className={SMALL}>
              cancel
            </button>
          </span>
        </>
      )}

      {message && <p className={`w-full ${message.error ? "text-[#dc322f]" : "text-soft"}`}>{message.text}</p>}
    </div>
  );
}
