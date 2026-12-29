"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BUTTON, PRIMARY } from "@/components/panelUi";
import StatusMark from "@/components/StatusMark";
import type { TheoremDocument } from "@/lib/documents";
import { getPublicationForDocument, publishDocument, type SyncLine } from "@/lib/publications";
import { getLiveCopy, hasUnpublishedChanges, type LiveCopy } from "@/lib/publications/status";
import Rose from "@/components/Rose";
import { whatWentWrong } from "@/lib/wrong";

type LiveBarProps = {
  documentId: string;
  getDocument: () => TheoremDocument; // the draft exactly as it is right now
  getPdf: () => Promise<Blob>; // the current, error-free preview PDF (throws if not ready)
  getSync?: () => SyncLine[] | null;
  publishOpen?: boolean; // the \publish bar is open: it has the same button, with room for a note (and may have just changed the publication, so this bar asks again)
};

// A thin line under the editor's header while the paper is published: what that means for your edits, the way to
// update the public copy, and the way to see it. (The \publish bar keeps the rest: a note on what changed, and
// unpublishing.)
export default function LiveBar({ documentId, getDocument, getPdf, getSync, publishOpen = false }: LiveBarProps) {
  const [live, setLive] = useState<LiveCopy | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean; about?: string } | null>(null); // about: the source an error was about: edited since, it no longer stands
  // the newest of what the editor hands over (the preview changes after the bar has rendered)
  const latest = useRef({ getDocument, getPdf, getSync });
  useEffect(() => {
    latest.current = { getDocument, getPdf, getSync };
  });
  const started = useRef(false);

  useEffect(() => {
    let gone = false;
    getLiveCopy(documentId)
      .then((copy) => {
        if (gone) return;
        setLive(copy);
        // Arrived from the library's "update publication" (/documents/<id>?update=1): update once, as soon as the
        // preview is ready. The address loses ?update, so a reload doesn't update again.
        const url = new URL(window.location.href);
        if (url.searchParams.get("update") !== "1") return;
        url.searchParams.delete("update");
        window.history.replaceState(null, "", url); // (null: Next takes this address as its own)
        if (copy && !started.current && hasUnpublishedChanges(latest.current.getDocument(), copy)) {
          started.current = true;
          update();
        }
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
    // (update reads the editor through latest, so the one from this render is as good as any)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, publishOpen]);

  async function update() {
    setMessage(null);
    setBusy(true);
    try {
      const pdf = await latest.current.getPdf(); // (waits for the preview to have the last edit in it)
      // the photo featured last time stays featured
      const before = await getPublicationForDocument(documentId);
      const featured = before?.storedPhotos.find((photo) => photo.featured)?.path.split("/").pop() ?? null;
      await publishDocument(latest.current.getDocument(), pdf, latest.current.getSync?.(), "", featured);
      setLive(await getLiveCopy(documentId));
      setMessage({ text: "updated. the live version matches your draft now." });
    } catch (e) {
      setMessage({ text: whatWentWrong(e, "Updating failed. Try again."), error: true, about: latest.current.getDocument().source });
    } finally {
      setBusy(false);
    }
  }

  const changes = live ? hasUnpublishedChanges(getDocument(), live) : false;

  if (!live) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule bg-panel px-4 py-2 font-mono text-[14px] group-data-[short]/ed:hidden sm:px-6 sm:text-[14px]" role="region" aria-label="This paper is published">
      <span className="flex min-w-0 items-center gap-2.5 text-soft">
        <StatusMark status={changes ? "changed" : "published"} />
        <span>live. edits stay private until you update.</span>
      </span>
      <span className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2">
        {!changes && !busy && <span className="text-muted">% no unpublished changes</span>}
        <Link href={`/p/${live.slug}`} target="_blank" className="text-soft underline-offset-4 transition-colors hover:text-paper hover:underline">
          view live version
        </Link>
        {!publishOpen && (
          <button type="button" onClick={update} disabled={busy || !changes} className={changes || busy ? PRIMARY : BUTTON} title={changes ? "Replace the public copy with your draft as it is now" : "The live version already matches your draft"}>
            {busy ? <><Rose label={null} /> updating</> : "update publication"}
          </button>
        )}
      </span>
      {message && (message.error ? message.about === getDocument().source : !changes) && (
        <p className={`w-full ${message.error ? "text-error" : "text-soft"}`} role={message.error ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
