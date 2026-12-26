import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import SiteHeader from "@/components/SiteHeader";
import Statement from "@/components/Statement";
import CompileDemo from "@/components/about/CompileDemo";
import BuildDemo from "@/components/about/BuildDemo";
import GraphDemo from "@/components/about/GraphDemo";
import PublishDemo from "@/components/about/PublishDemo";
import DotRose from "@/components/dots/DotRose";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { SITE_NAME } from "@/lib/site";

// /about: what locus is, in one line and four things to try. A point becomes a locus (the dot rose at the top); you write
// it (the editor's own \compile and \graphs), let it out (\publish), and someone takes it further (\buildon). What's made
// up for the page says "(sample)", and nothing here states a real number about the site. One live canvas: the rose.

const DESCRIPTION =
  "write papers and ideas in LaTeX that typesets as you type, and publish them where people build on them.";

// The site's own picture (app/opengraph-image.tsx).
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "locus: write, publish, and discover mathematical and academic work" };

export const metadata: Metadata = {
  title: "About",
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  // Next replaces these two objects rather than merging them with the layout's, so everything is repeated here.
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: "About locus", description: DESCRIPTION, url: "/about", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: "About locus", description: DESCRIPTION, images: [OG_IMAGE] },
};

// Math for the page and its demos, typeset here on the server: the browser gets HTML, not KaTeX.
const tex = (src: string, display = false) => katex.renderToString(src, { displayMode: display, throwOnError: false });
const MATH = {
  basel: tex(String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}.`, true),
  sGt1: tex("s > 1"),
  short: tex(String.raw`\textstyle\sum 1/n^2 = \pi^2/6`),
  zeta: tex(String.raw`\zeta(s) = \prod_p \,(1 - p^{-s})^{-1}`),
};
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

// ---------- what's made up for the page: one sample paper, the fortnight it came out in, and what links to it ----------
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 30); // the sample fortnight starts here: fixed, so it's the same picture on every visit
const WEEK_ROWS = FIELDS.map((f) => ({ key: f, label: f.toLowerCase(), color: fieldMark(f), text: fieldColor(f) }));
// (which field each of the fortnight's papers is in: more mathematics and computer science than philosophy, as on any week)
const WEEK_FIELDS = [0, 2, 1, 0, 4, 2, 3, 0, 5, 1, 2, 6, 0, 4, 7, 2, 0, 1, 3, 2];
const WEEK_ITEMS = [0.4, 1.2, 2.5, 2.9, 3.1, 4.2, 5, 5.3, 6.4, 7.7, 8.2, 8.6, 9.5, 10.1, 10.4, 11.6, 12.2, 12.4, 13.1, 13.5].map((d, i) => ({ id: `w${i}`, row: FIELDS[WEEK_FIELDS[i]], at: T0 + d * DAY, title: `a sample paper in ${FIELDS[WEEK_FIELDS[i]].toLowerCase()}` }));
const WEEK_TICKS = [0, 7, 14].map((d) => ({ at: T0 + d * DAY, label: new Date(T0 + d * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).toLowerCase() }));
// One of the four: a headline, a sentence, and something to try.
function Part({ id, title, says, children }: { id: string; title: string; says: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="locus-wrap scroll-mt-20 pb-[72px] lg:pb-[136px]">
      <div className="locus-hair pt-10">
        <h2 id={`${id}-title`} className="locus-head max-w-[18ch]">
          {title}
        </h2>
        <p className="locus-copy mt-4">{says}</p>
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <>
      <SiteHeader active="about" />
      <main className="flex-1 bg-ink text-paper">
        {/* The opening: what locus is, beside what a locus is. */}
        <section className="locus-wrap pb-[72px] pt-6 lg:pb-[104px]">
          <div className="locus-grid items-center gap-y-10">
            <div className="relative z-10 col-span-12 lg:col-span-6">
              <h1 className="locus-hero text-[clamp(52px,16vw,96px)] lg:text-[clamp(88px,9vw,148px)]">
                every idea
                <br />
                starts as
                <br />a point.
              </h1>
              <p className="mt-8 max-w-[36ch] text-[20px] leading-[1.4] text-soft lg:text-[24px]">locus is a place to write it down, in LaTeX that typesets as you type, and publish it where people build on it.</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link href="/create" className="locus-control locus-primary">
                  \create
                </Link>
                <span className="locus-meta text-muted">% no account, nothing to install</span>
              </div>
            </div>
            <div className="col-span-12 lg:col-span-6 lg:-mr-10">
              <DotRose />
            </div>
          </div>
        </section>

        <Part id="compile" title="it typesets as you type." says="real LaTeX, in your browser. break something and the last good page stays up, with the line that broke.">
          <CompileDemo math={MATH} />
        </Part>
        <Part id="graphs" title="type a formula, get a figure." says="in 2D or 3D, drawn into your paper in the same type as everything else.">
          <GraphDemo />
        </Part>
        <Part id="publish" title="one press and it's out." says="it gets an address, a number, a pdf, and a dot in its field.">
          <PublishDemo rows={WEEK_ROWS} items={WEEK_ITEMS} from={T0} to={T0 + 14 * DAY} ticks={WEEK_TICKS} color={fieldColor("Mathematics")} math={MATH.short} />
        </Part>
        <Part id="build" title="then someone takes it further." says="anyone can post an idea on a paper, or cite it. both stay joined to it for good.">
          <BuildDemo color={fieldMark("Mathematics")} />
        </Part>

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
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[19px] font-bold tracking-[-0.02em] text-paper [&::-webkit-details-marker]:hidden">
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
      </main>
    </>
  );
}
