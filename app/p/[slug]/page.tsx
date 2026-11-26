"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PdfViewer from "@/components/PdfViewer";
import ReportLink from "@/components/ReportLink";
import { getPublicationBySlug, type Publication } from "@/lib/publications";

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

const PRIMARY =
  "border border-white bg-white px-5 py-3 text-xs font-semibold text-[#111184] transition-colors hover:bg-transparent hover:text-white";
const TEXT_LINK = "text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60";

function ReadingPage() {
  const { slug } = useParams<{ slug: string }>();
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined); // undefined = loading
  const [loadError, setLoadError] = useState(""); // set when loading FAILED (different from not found)

  useEffect(() => {
    let cancelled = false;
    getPublicationBySlug(slug)
      .then((p) => !cancelled && setPublication(p ?? null))
      .catch((err) => {
        console.error("[reading page] could not load publication:", err);
        if (!cancelled) {
          setLoadError(err?.message ?? String(err));
          setPublication(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <main className="min-h-screen bg-[#111184] text-white">
      <SiteHeader />

      {publication === undefined && (
        <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
          <p className="text-xs font-medium tracking-[0.25em] text-white/65">LOADING…</p>
        </section>
      )}

      {publication === null && (
        <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
          <p className="mb-6 text-xs font-medium tracking-[0.25em] text-white/65">THEOREM / PUBLICATION</p>
          <h1 className="text-5xl font-semibold leading-[1.06] tracking-[-0.045em]">{loadError ? "This publication could not be loaded." : "Publication not found."}</h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-white/80">
            {loadError || "It may have been unpublished, or the link is mistyped."}
          </p>
          <Link href="/" className={`mt-6 inline-block ${TEXT_LINK}`}>
            Back to Discover →
          </Link>
        </section>
      )}

      {publication && (
        <>
          {/* Title block */}
          <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-24">
            <p className="mb-6 text-xs font-medium tracking-[0.25em] text-white/65">
              THEOREM / {publication.field.toUpperCase()}
            </p>
            <h1 className="max-w-5xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
              {publication.title}
            </h1>
            <p className="mt-7 text-sm text-white/75">
              {publication.authorName} · {formatDate(publication.publishedAt)}
              {publication.updatedAt - publication.publishedAt > 60_000 && (
                <span className="text-white/55"> · updated {formatDate(publication.updatedAt)}</span>
              )}
            </p>

            {publication.abstract && (
              <p className="mt-8 max-w-2xl whitespace-pre-line text-base leading-8 text-white/80 md:text-lg">
                {publication.abstract}
              </p>
            )}

            <div className="mt-10 flex flex-wrap items-center gap-6">
              <a href={`${publication.pdfUrl}&download=${publication.slug}.pdf`} className={PRIMARY}>
                DOWNLOAD PDF ↓
              </a>
              <Link href="/" className={TEXT_LINK}>
                Back to Discover
              </Link>
              <ReportLink kind="publication" targetId={publication.id} />
            </div>
          </section>

          {/* The paper */}
          <section className="mx-auto max-w-[1500px] px-6 pb-24 lg:px-12">
            <div className="h-[85vh] border-y border-white">
              <PdfViewer url={publication.pdfUrl} />
            </div>
          </section>
        </>
      )}

      <SiteFooter />
    </main>
  );
}

// The slug only exists when someone visits, so the production pre-build needs a Suspense boundary.
export default function PublicationPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#111184]" />}>
      <ReadingPage />
    </Suspense>
  );
}