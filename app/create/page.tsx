"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { documentStore, newDocument } from "@/lib/documents";

export default function CreatePage() {
  const router = useRouter();
  const startedRef = useRef(false); // guards against React running this twice in development

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    (async () => {
      const doc = newDocument();
      await documentStore.save(doc);
      // replace (not push): pressing Back from the editor skips /create
      // instead of landing here and creating ANOTHER document.
      router.replace(`/documents/${doc.id}`);
    })();
  }, [router]);

  return (
    <main className="min-h-screen bg-[#111184] text-white">
      <SiteHeader />
      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="text-xs font-medium tracking-[0.25em] text-white/65">CREATING DOCUMENT…</p>
      </section>
    </main>
  );
}