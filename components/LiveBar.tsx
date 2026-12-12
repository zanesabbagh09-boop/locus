"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BUTTON, PRIMARY } from "@/components/panelUi";
import StatusMark from "@/components/StatusMark";
import type { TheoremDocument } from "@/lib/documents";
import { getPublicationForDocument, publishDocument, type SyncLine } from "@/lib/publications";
import { getLiveCopy, hasUnpublishedChanges, type LiveCopy } from "@/lib/publications/status";
import Rose from "@/components/Rose";

type LiveBarProps = {
  documentId: string;
  getDocument: () => TheoremDocument; // the draft exactly as it is right now
  getPdf: () => Promise<Blob>; // the current, error-free preview PDF (throws if not ready)
  getSync?: () => SyncLine[] | null;
  stamp?: unknown; // changes when \publish may have changed the publication (the bar asks again)
};

const CHECK_EVERY = 1500; // waiting for the preview to catch up, before updating
const WAIT_AT_MOST = 120_000;

// A thin line under the editor's header while the paper is published: what that means for your edits, the way to
// update the public copy, and the way to see it. (The \publish bar keeps the rest: a note on what changed, and
// unpublishing.)
export default function LiveBar({ documentId, getDocument, getPdf, getSync, stamp }: LiveBarProps) {
  const [live, setLive] = useState<LiveCopy | null>(null);
  const [busy, setBusy] = useState<"" | "waiting" | "updating">("");
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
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
        window.history.replaceState(window.history.state, "", url);
        if (copy && !started.current && hasUnpublishedChanges(latest.current.getDocument(), copy)) {
          started.current = true;
          update(true);
        }
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
    // (update reads the editor through latest, so the one from this render is as good as any)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, stamp]);

  async function update(wait: boolean) {
    setMessage(null);
    setBusy(wait ? "waiting" : "updating");
    try {
      let pdf: Blob | null = null;
      for (const until = Date.now() + WAIT_AT_MOST; !pdf; ) {
        try {
          pdf = await latest.current.getPdf();
        } catch (e) {
          // still compiling: wait for it (when asked to), anything else is said as it is
          if (!wait || Date.now() > until || !(e instanceof Error) || !/still updating/i.test(e.message)) throw e;
          await new Promise((r) => setTimeout(r, CHECK_EVERY));
        }
      }
      setBusy("updating");
      // the photo featured last time stays featured
      const before = await getPublicationForDocument(documentId);
      const featured = before?.storedPhotos.find((photo) => photo.featured)?.path.split("/").pop() ?? null;
      await publishDocument(latest.current.getDocument(), pdf, latest.current.getSync?.(), "", featured);
      setLive(await getLiveCopy(documentId));
      setMessage({ text: "updated. the live version matches your draft now." });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Updating failed. Try again.", error: true });
    } finally {
      setBusy("");
    }
  }

  const changes = live ? hasUnpublishedChanges(getDocument(), live) : false;

  if (!live) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule bg-panel px-4 py-2 font-mono text-[12px] sm:px-6 sm:text-[12.5px]" role="region" aria-label="This paper is published">
      <span className="flex min-w-0 items-center gap-2.5 text-soft">
        <StatusMark status={changes ? "changed" : "published"} />
        <span>this paper is live. your edits stay private until you update the publication.</span>
      </span>
      <span className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2">
        {!changes && !busy && <span className="text-muted">% no unpublished changes</span>}
        <Link href={`/p/${live.slug}`} target="_blank" className="text-soft underline-offset-4 transition-colors hover:text-paper hover:underline">
          view live version
        </Link>
        <button type="button" onClick={() => update(false)} disabled={!!busy || !changes} className={changes || busy ? PRIMARY : BUTTON} title={changes ? "Replace the public copy with your draft as it is now" : "The live version already matches your draft"}>
          {busy === "waiting" ? <><Rose label={null} /> waiting for the preview</> : busy === "updating" ? <><Rose label={null} /> updating</> : "update publication"}
        </button>
      </span>
      {message && (
        <p className={`w-full ${message.error ? "text-error" : "text-soft"}`} role={message.error ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
