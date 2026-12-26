import type { ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";

// The house style for the site's rules (privacy, terms, copyright, licenses): a title, what it comes to "in short" (four
// to six plain sentences, in a box; the full text under it is what counts), a \tableofcontents, then numbered sections, each a LaTeX description list: the term in the left column, plain words beside it, a rule between.
export type LegalItem = [term: string, body: ReactNode];
export type LegalSection = { id: string; title: string; lead?: ReactNode; items?: LegalItem[] };

const FOCUS = "outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-paper";
export const LEGAL_LINK = `text-paper underline decoration-current/40 underline-offset-4 hover:decoration-current ${FOCUS}`;

export function A({ href, children }: { href: string; children: ReactNode }) {
  const outside = /^(https?:|mailto:)/.test(href);
  return outside ? (
    <a href={href} className={LEGAL_LINK} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  ) : (
    <Link href={href} className={LEGAL_LINK}>
      {children}
    </Link>
  );
}

export default function LegalPage({ title, short, updated, sections }: { title: string; short: ReactNode[]; updated: string; sections: LegalSection[] }) {
  return (
    <>
    <SiteHeader />
    <main className="flex-1 bg-ink text-paper">
      <header className="locus-wrap max-w-[960px]! pb-10 pt-8 lg:pt-12">
        <h1 className="locus-head mt-4">{title}</h1>
        <p className="locus-meta mt-4 text-muted">% last updated {updated}</p>
        <section aria-labelledby="in-short" className="mt-8 border border-rule-strong px-5 py-6 sm:px-8 sm:py-7">
          <h2 id="in-short" className="locus-meta text-muted">
            in short
          </h2>
          <ul className="mt-4 grid gap-y-3.5">
            {short.map((line, i) => (
              <li key={i} className="flex gap-4 text-[18px] leading-[1.45] text-paper">
                <span aria-hidden="true" className="mt-[0.62em] h-[5px] w-[5px] shrink-0 rounded-full bg-paper" />
                <span className="max-w-[60ch]">{line}</span>
              </li>
            ))}
          </ul>
        </section>
      </header>

      <div className="locus-wrap max-w-[960px]! pb-[72px] lg:pb-[136px]">
        <nav aria-label="Contents" className="pb-10 pt-4">
          <p className="locus-eyebrow mb-4">
            <span className="normal-case tracking-normal">\tableofcontents</span>
          </p>
          <ol className="grid gap-1.5">
            {sections.map((s, i) => (
              <li key={s.id} className="flex items-baseline gap-3 font-mono text-[13.5px] pointer-coarse:[&>a]:py-2.5">
                <span className="w-6 shrink-0 text-muted tabular-nums">{i + 1}</span>
                <a href={`#${s.id}`} className={`text-paper underline-offset-4 hover:underline ${FOCUS}`}>
                  {s.title}
                </a>
                <span aria-hidden="true" className="mx-1 hidden min-w-8 flex-1 translate-y-[-3px] border-b border-dotted border-rule-strong sm:block" />
                <span className="hidden text-muted sm:inline">\ref{"{"}{s.id}{"}"}</span>
              </li>
            ))}
          </ol>
        </nav>

        {sections.map((s, i) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-[calc(var(--bar-h)+16px)] border-t border-rule py-12 lg:py-16">
            <h2 id={`${s.id}-title`} className="locus-title">
              <span className="locus-meta mr-3 font-normal tracking-normal text-muted tabular-nums">{i + 1}</span>
              {s.title}
            </h2>
            {s.lead && <div className="mt-5 max-w-[65ch] text-[16px] leading-[1.6] text-soft">{s.lead}</div>}
            {s.items && s.items.length > 0 && (
              <dl className="mt-8 border-t border-rule [&>div:last-child]:border-b-0 [&>div:last-child]:pb-0">
                {s.items.map(([term, body]) => (
                  <div key={term} className="grid gap-x-8 gap-y-1.5 border-b border-rule py-5 md:grid-cols-[11rem_minmax(0,1fr)]">
                    <dt className="locus-meta pt-1 text-paper">{term}</dt>
                    <dd className="max-w-[65ch] text-[16px] leading-[1.6] text-soft">{body}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </div>
    </main>
    </>
  );
}
