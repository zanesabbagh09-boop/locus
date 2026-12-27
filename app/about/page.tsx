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
import { DraftsGraph, FieldsGraph, MapGraph, ReadersGraph, VersionsGraph } from "@/components/about/Graphs";
import SideDots from "@/components/about/SideDots";
import { fieldMark } from "@/lib/fields";
import { SITE_NAME } from "@/lib/site";

// /about: what locus is, in one line, then a part for each thing it does. You write (the editor's own \compile and \graphs,
// to try) and someone takes it further (\buildon); the other five are moving graphs (components/about/Graphs.tsx). What's
// made up for the page says "(sample)", and nothing here states a real number about the site. Discover's dots stream down
// both sides.

const DESCRIPTION =
  "write papers and ideas in LaTeX that typesets as you type, and publish them where people build on them.";

// The site's own picture (app/opengraph-image.tsx).
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "locus: write, publish, and discover mathematical and academic work" };

export const metadata: Metadata = {
  title: "about",
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  // Next replaces these two objects rather than merging them with the layout's, so everything is repeated here.
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: "about locus", description: DESCRIPTION, url: "/about", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: "about locus", description: DESCRIPTION, images: [OG_IMAGE] },
};

// Math for the page and its demos, typeset here on the server: the browser gets HTML, not KaTeX.
const tex = (src: string, display = false) => katex.renderToString(src, { displayMode: display, throwOnError: false });
const MATH = {
  basel: tex(String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}.`, true),
  sGt1: tex("s > 1"),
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

// One part: a headline, a sentence, and something to try.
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
      <main className="relative flex-1 bg-ink text-paper">
        <SideDots />
        <div className="relative z-10">
        {/* The opening: what locus is, with nothing beside it. */}
        <section className="locus-wrap pb-[72px] pt-6 lg:pb-[104px]">
          <div className="locus-grid items-center gap-y-10">
            <div className="col-span-12">
              <h1 className="locus-hero text-[clamp(52px,16vw,96px)] lg:text-[clamp(88px,9vw,148px)]">
                every idea
                <br />
                starts as
                <br />a point.
              </h1>
              <p className="mt-8 max-w-[36ch] text-[20px] leading-[1.4] text-soft lg:text-[24px]">locus is a place to write it down, in LaTeX that typesets as you type, and publish it where people build on it.</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link href="/create" className="locus-control font-mono locus-primary">
                  \create
                </Link>
                <span className="locus-meta text-muted">% no account, nothing to install</span>
              </div>
            </div>
          </div>
        </section>

        <Part id="compile" title="it typesets as you type." says="in your browser. break something and the last good page stays up, with the line that broke.">
          <CompileDemo math={MATH} />
        </Part>
        <Part id="graphs" title="type a formula, get a figure." says="drawn into your paper, in the same type as everything else.">
          <GraphDemo />
        </Part>
        <Part id="drafts" title="a draft is yours alone." says="nobody else can see it. press \publish and it gets its own page, link and pdf.">
          <DraftsGraph />
        </Part>
        <Part id="versions" title="every version is kept." says="change a paper after it's out and the old one stays, with its own pdf and what's different.">
          <VersionsGraph />
        </Part>
        <Part id="build" title="then someone takes it further." says="anyone can post an idea on a paper, or cite it. both stay joined to it for good.">
          <BuildDemo color={fieldMark("Mathematics")} />
        </Part>

        <Part id="map" title="it grows into a map." says="a citation is a line you can follow, back to what a paper came from or on to what came after.">
          <MapGraph />
        </Part>
        <Part id="fields" title="eight fields, one feed." says="new work from all of them lands on \discover. pick one and the rest step back.">
          <FieldsGraph />
        </Part>
        <Part id="readers" title="see how far they read." says="your dashboard counts who opened a paper, who read it through, and who followed you after.">
          <ReadersGraph />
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
        </div>
      </main>
    </>
  );
}
