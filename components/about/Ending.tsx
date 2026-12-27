import type { ReactNode } from "react";
import Link from "next/link";
import Statement from "@/components/Statement";

// How /about ends: the questions people have, then the one thing to do.
const LINK = "underline decoration-current/40 underline-offset-4 transition-[text-decoration-color] hover:decoration-current";
const QUESTIONS: { q: string; a: ReactNode }[] = [
  { q: "do i need to install anything?", a: "no. TeX runs in your browser; the first compile downloads about 17 MB." },
  { q: "do i need an account?", a: "not to write: drafts stay in your browser. you sign in to publish." },
  { q: "do i need to know LaTeX?", a: "no. start from a template, type in plain words, and let the buttons write the LaTeX." },
  {
    q: "who can see my work?",
    a: (
      <>
        drafts, only you. what you publish, everyone.{" "}
        <Link href="/privacy" className={LINK}>
          \privacy
        </Link>
      </>
    ),
  },
  { q: "whose is it?", a: "yours. you can take a paper down whenever you like." },
];

export default function Ending() {
  return (
    <>
      {/* questions */}
      <section id="questions" aria-labelledby="questions-title" className="locus-wrap scroll-mt-8">
        <div className="locus-hair locus-grid gap-y-8 pt-10">
          <div className="col-span-12 lg:col-span-5">
            <h2 id="questions-title" className="locus-head mt-4">
              questions.
            </h2>
          </div>
          <div className="col-span-12 border-b border-rule lg:col-span-7">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group border-t border-rule">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[20px] font-bold tracking-[-0.02em] text-paper [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden="true" className="locus-meta inline-block w-3 shrink-0 text-center font-normal transition-transform group-open:rotate-90 motion-reduce:transition-none">
                    ›
                  </span>
                </summary>
                <p className="locus-copy pb-5">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Statement label="% your move" href="/create" action="\create">
        write something worth <span className="locus-gradient">reading.</span>
      </Statement>
    </>
  );
}
