"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { ERROR, HINT, PRIMARY } from "@/components/panelUi";
import { unsubscribeByToken } from "@/lib/social/gazetteMail";

// It asks before it does it: mail programs open links by themselves to check them, and that shouldn't
// take anyone off the list.
function Content() {
  const token = useSearchParams().get("t") ?? "";
  const [state, setState] = useState<"ask" | "busy" | "done" | "gone" | "failed">("ask");
  async function stop() {
    setState("busy");
    try {
      setState((await unsubscribeByToken(token)) ? "done" : "gone");
    } catch {
      setState("failed");
    }
  }
  return (
    <section className="mx-auto max-w-[720px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
      <p className="font-mono text-[13px] text-muted">{"\\gazette"}</p>
      <h1 className="mt-5 text-5xl leading-none">{state === "done" ? "stopped." : "stop the gazette?"}</h1>
      {(state === "ask" || state === "busy" || state === "failed") && (
        <>
          <p className="mt-5 text-[19px] leading-8 text-soft">The Locus Gazette won&apos;t be emailed to you any more. It&apos;s still on the site every week.</p>
          <button type="button" className={`mt-6 ${PRIMARY}`} disabled={state === "busy" || !token} onClick={stop}>
            {state === "busy" ? "stopping…" : "stop sending it"}
          </button>
          {state === "failed" && <p className={`mt-3 ${ERROR}`}>That didn&apos;t work. Try again in a moment.</p>}
          {!token && <p className={`mt-3 ${HINT}`}>% this link is missing its key. use the one at the bottom of a gazette email.</p>}
        </>
      )}
      {state === "done" && <p className={`mt-5 ${HINT}`}>% you&apos;re off the list. you can ask for it again from the gazette page.</p>}
      {state === "gone" && <p className={`mt-5 ${HINT}`}>% this link isn&apos;t on the list (you may already have stopped it).</p>}
      <p className="mt-8 font-mono text-[13px]">
        <Link href="/gazette" className="text-accent underline-offset-4 hover:underline">
          this week&apos;s gazette →
        </Link>
      </p>
    </section>
  );
}

export default function Unsubscribe() {
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />
      <Suspense fallback={null}>
        <Content />
      </Suspense>
      <SiteFooter />
    </main>
  );
}
