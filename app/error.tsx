"use client";

import Link from "next/link";
import { useEffect } from "react";
import SiteHeader from "@/components/SiteHeader";
import { reportError } from "@/lib/monitoring/sentry";

// Something broke while drawing a page (not a read that failed: those say so in place, with LoadError). The site's
// bar stays; the page says what happened in one line and offers \retry, which reads and draws the page again.
// (global-error.tsx is for when the frame itself broke.)
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">! Emergency stop.</span>
          </p>
          <h1 className="locus-head mt-4">something broke.</h1>
          <p className="locus-meta mt-10 max-w-[60ch] border-t border-rule pt-6 text-muted">
            % it&apos;s been noted. your drafts are safe: they&apos;re kept in your browser, or in your account when you&apos;re signed in.
          </p>
          <div className="locus-meta mt-6 flex flex-wrap items-center gap-x-8 gap-y-3">
            <button type="button" onClick={() => retry()} className="locus-arrow min-h-10 text-paper">
              {"\\retry"} <span className="locus-arr">→</span>
            </button>
            <Link href="/" className="locus-arrow text-muted hover:text-paper">
              {"\\discover"} <span className="locus-arr">→</span>
            </Link>
            {digest && <span className="text-muted">ref {digest}</span>}
          </div>
        </section>
      </main>
    </>
  );
}
