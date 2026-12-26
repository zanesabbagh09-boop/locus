"use client";

import { useState, useSyncExternalStore } from "react";
import { say } from "@/lib/say";
import { apa, bibtex, plainCitation, type Citable } from "@/lib/social/cite";

// How to cite a paper, on its page: the citation as it will be pasted, in BibTeX, APA or words, and one button to copy it.
const FORMS = { bibtex, apa, "in words": plainCitation } as const;
type Form = keyof typeof FORMS;
const never = () => () => {};

export default function CiteBox({ paper, citedBy }: { paper: Citable; citedBy: number }) {
  const [form, setForm] = useState<Form>("bibtex");
  const origin = useSyncExternalStore(never, () => window.location.origin, () => "https://locus.pub");
  const text = FORMS[form](paper, origin);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => say("citation copied"),
      () => say("your browser wouldn't copy it. select the text instead", undefined, true),
    );
  return (
    <section id="cite" aria-labelledby="cite-head" className="locus-wrap scroll-mt-20 pt-[72px] lg:pt-[104px]">
      <div className="locus-hair locus-grid gap-y-6 pt-8">
        <div className="col-span-12 lg:col-span-4">
          <h2 id="cite-head" className="locus-title locus-command">
            {"\\cite"}
          </h2>
          {citedBy > 0 && (
            <p className="locus-meta mt-3 text-muted">
              <a href="#links" className="text-soft underline underline-offset-4 hover:text-paper">
                cited by {citedBy.toLocaleString()}
              </a>
            </p>
          )}
        </div>
        <div className="col-span-12 min-w-0 lg:col-span-8">
          <div className="flex items-center justify-between gap-x-4 border-b border-rule">
            <div role="group" aria-label="Citation style" className="locus-filter min-w-0">
              {(Object.keys(FORMS) as Form[]).map((f) => (
                <button key={f} type="button" aria-pressed={form === f} onClick={() => setForm(f)}>
                  {f}
                </button>
              ))}
            </div>
            <button type="button" onClick={copy} className="locus-link locus-meta min-h-11 shrink-0 text-paper">
              copy
            </button>
          </div>
          <p className={`mt-4 min-h-[10lh] text-[13px] leading-[1.6] text-soft [overflow-wrap:anywhere] sm:min-h-[9lh] ${form === "bibtex" ? "whitespace-pre-wrap font-mono" : "text-[17px] sm:min-h-0"}`}>{text}</p>
        </div>
      </div>
    </section>
  );
}
