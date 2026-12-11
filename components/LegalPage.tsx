import type { ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

// The house style for the site's rules (privacy, terms, copyright): a title, a \tableofcontents, then numbered
// sections, each a LaTeX description list: the term in the left column, plain words beside it, a rule between.
export type LegalItem = [term: string, body: ReactNode];
export type LegalSection = { id: string; title: string; lead?: ReactNode; items?: LegalItem[] };

const FOCUS = "outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-accent";
export const LEGAL_LINK = `text-accent underline underline-offset-4 hover:text-paper ${FOCUS}`;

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

export default function LegalPage({ command, title, lede, updated, sections }: { command: string; title: string; lede: ReactNode; updated: string; sections: LegalSection[] }) {
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />

      <header className="mx-auto max-w-[1100px] px-6 pb-10 pt-20 lg:px-12 lg:pt-28">
        <p className="mb-6 font-mono text-sm text-muted">{command}</p>
        <h1 className="text-5xl leading-[1.06] md:text-7xl">{title}</h1>
        <div className="mt-7 max-w-2xl text-base leading-8 text-soft md:text-lg">{lede}</div>
        <p className="mt-5 font-mono text-[12px] text-muted">% last updated {updated}</p>
      </header>

      <div className="mx-auto max-w-[1100px] px-6 pb-24 lg:px-12">
        <nav aria-label="Contents" className="border-t border-rule py-8">
          <p className="mb-4 font-mono text-[13px] text-muted">\tableofcontents</p>
          <ol className="grid gap-1.5">
            {sections.map((s, i) => (
              <li key={s.id} className="flex items-baseline gap-3 font-mono text-[14px]">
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
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-6 border-t border-rule py-12 lg:py-16">
            <h2 id={`${s.id}-title`} className="text-[2rem] leading-[1.1] md:text-4xl">
              <span className="mr-[0.5em] text-muted tabular-nums">{i + 1}</span>
              {s.title}
            </h2>
            {s.lead && <div className="mt-5 max-w-[65ch] text-[16px] leading-7 text-soft">{s.lead}</div>}
            {s.items && s.items.length > 0 && (
              <dl className="mt-8 border-t border-rule [&>div:last-child]:border-b-0 [&>div:last-child]:pb-0">
                {s.items.map(([term, body]) => (
                  <div key={term} className="grid gap-x-8 gap-y-1.5 border-b border-rule py-5 md:grid-cols-[11rem_minmax(0,1fr)]">
                    <dt className="pt-0.5 font-mono text-[14px] text-accent">{term}</dt>
                    <dd className="max-w-[65ch] text-[16px] leading-7 text-soft">{body}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </div>

      <SiteFooter />
    </main>
  );
}
