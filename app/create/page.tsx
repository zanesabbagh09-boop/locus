"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { DEFAULT_METADATA, documentStore, newDocument, STARTER_SOURCE, type TheoremDocument } from "@/lib/documents";
import { warmEngine } from "@/lib/compiler";

// A draft nobody has written in yet: the starter, untouched. /create opens that one again rather than making
// another, so following \create (or an old /publish/article link) twice doesn't leave empty drafts in the library.
const untouched = (d: TheoremDocument) =>
  d.source === STARTER_SOURCE &&
  d.metadata.title === DEFAULT_METADATA.title &&
  d.metadata.author === DEFAULT_METADATA.author &&
  !d.metadata.abstract &&
  !d.metadata.field &&
  !(d.graphs && d.graphs.list.length > 0);

export default function CreatePage() {
  const router = useRouter();
  const startedRef = useRef(false); // guards against React running this twice in development

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    // Start downloading the TeX engine now, before the editor has even opened (it carries on across the move to
    // the draft: same tab, same app). On a device that has it already, this just starts it from disk.
    warmEngine().catch(() => {}); // (a failure shows in the editor, with \retry)

    (async () => {
      const blank = (await documentStore.list().catch(() => [])).find(untouched);
      const doc = blank ?? newDocument();
      if (!blank) await documentStore.save(doc);
      // replace (not push): pressing Back from the editor skips /create
      // instead of landing here and creating ANOTHER document.
      router.replace(`/documents/${doc.id}`);
    })();
  }, [router]);

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="write" />
      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p role="status" className="font-mono text-[12px] text-muted">% opening a fresh page…</p>
      </section>
    </main>
  );
}