"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  getPublicationForDocument,
  publishDocument,
  unpublish,
  type Publication,
} from "@/lib/publications";
import type { TheoremDocument } from "@/lib/documents";

type PublishBarProps = {
  getDocument: () => TheoremDocument; // the draft exactly as it is right now
  getPdf: () => Promise<Blob>; // the current, error-free preview PDF (throws if not ready)
  onClose: () => void;
};

const LINK =
  "text-xs font-medium underline underline-offset-4 transition-opacity hover:opacity-60 disabled:opacity-50";

export default function PublishBar({ getDocument, getPdf, onClose }: PublishBarProps) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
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
        setMessage("Could not check publishing status.");
      }
    })();
    // Only needed once, when the bar opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function publish() {
    setBusy(true);
    setMessage("");
    const isUpdate = !!publication;
    try {
      const pdf = await getPdf(); // refuses if the preview is stale or has errors
      const result = await publishDocument(getDocument(), pdf);
      setPublication(result);
      setMessage(isUpdate ? "Publication updated." : "Published.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Publishing failed.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!publication) return;
    setBusy(true);
    setMessage("");
    try {
      await unpublish(publication);
      setPublication(null);
      setConfirmingUnpublish(false);
      setMessage("Unpublished. Your draft is unchanged.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not unpublish.");
    } finally {
      setBusy(false);
    }
  }

  const doc = getDocument();

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-white/30 bg-white/5 px-6 py-3 text-xs">
      {signedIn === false ? (
        <>
          <span className="text-white/70">Publishing needs an account.</span>
          <div className="flex items-center gap-5">
            <Link href="/sign-in" className={LINK}>
              Sign in to publish →
            </Link>
            <button onClick={onClose} className={LINK}>
              Close
            </button>
          </div>
        </>
      ) : publication === undefined ? (
        <span className="text-white/60">Checking…</span>
      ) : publication ? (
        <>
          <span className="tracking-[0.15em] text-white/80">PUBLISHED · /p/{publication.slug}</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href={`/p/${publication.slug}`} target="_blank" className={LINK}>
              View →
            </Link>
            <button onClick={publish} disabled={busy} className={LINK}>
              {busy ? "Updating…" : "Update publication"}
            </button>
            {confirmingUnpublish ? (
              <>
                <button onClick={remove} disabled={busy} className={LINK}>
                  Unpublish permanently
                </button>
                <button onClick={() => setConfirmingUnpublish(false)} className={LINK}>
                  Keep it
                </button>
              </>
            ) : (
              <button onClick={() => setConfirmingUnpublish(true)} className={LINK}>
                Unpublish
              </button>
            )}
            <button onClick={onClose} className={LINK}>
              Close
            </button>
          </div>
        </>
      ) : (
        <>
          <span className="text-white/80">
            <span className="tracking-[0.15em]">PUBLISH</span>
            {"  "}“{doc.metadata.title || "Untitled"}” · {doc.metadata.author || "Anonymous"} ·{" "}
            {doc.metadata.field ? (
              doc.metadata.field.toUpperCase()
            ) : (
              <span className="text-white/50">NO FIELD CHOSEN</span>
            )}
          </span>
          <div className="flex items-center gap-5">
            <button onClick={publish} disabled={busy} className={LINK}>
              {busy ? "Publishing…" : "Publish now →"}
            </button>
            <button onClick={onClose} className={LINK}>
              Cancel
            </button>
          </div>
        </>
      )}

      {message && <p className="w-full text-white/70">{message}</p>}
    </div>
  );
}