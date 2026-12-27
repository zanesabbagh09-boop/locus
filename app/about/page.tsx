import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import SiteHeader from "@/components/SiteHeader";
import BuildDemo from "@/components/about/BuildDemo";
import CompileDemo from "@/components/about/CompileDemo";
import DesignDemo from "@/components/about/DesignDemo";
import Ending from "@/components/about/Ending";
import Prompt from "@/components/about/Prompt";
import PublishDemo from "@/components/about/PublishDemo";
import SideDots from "@/components/about/SideDots";
import TemplatesDemo from "@/components/about/TemplatesDemo";
import Wall from "@/components/about/Wall";
import { fieldMark } from "@/lib/fields";
import { SITE_NAME } from "@/lib/site";
import { TEMPLATES } from "@/lib/templates";
import { ebGaramond, firaSans } from "./typefaces";

// /about: locus is a place to publish ideas. The page follows one: it's written (\compile), it's published (into a small
// Discover), someone builds on it (\buildon). The tools come last, as what helps say it. Nothing here states a number
// about the site. The opening has papers
// drifting beside it (Wall). Discover's dots run down both sides.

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

// The templates in the order they're leafed through: first the ones that aren't papers.
const FIRST = ["letter", "cv", "problem-set", "formula-sheet", "lecture-notes", "essay"];
const LEAFED = [...FIRST.flatMap((id) => TEMPLATES.filter((t) => t.id === id)), ...TEMPLATES.filter((t) => !FIRST.includes(t.id))].map(({ id, name, landscape }) => ({ id, name, landscape }));

// One part: a headline, a sentence, and something to try.
function Part({ id, title, says, children }: { id: string; title: ReactNode; says: string; children: ReactNode }) {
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
      <main className={`relative flex-1 bg-ink text-paper ${ebGaramond.variable} ${firaSans.variable}`}>
        <SideDots />
        <div className="relative z-10">
          {/* the opening: what it is, and beside it the kind of thing people put here */}
          <section className="mb-[72px] lg:-mt-[var(--bar-h)] lg:mb-[104px] lg:grid lg:h-[100svh] lg:min-h-[600px] lg:grid-cols-2 lg:gap-10">
            <div className="flex flex-col justify-center px-6 pb-12 pt-6 lg:pb-0 lg:pl-[max(3rem,calc((100vw-var(--wrap))/2))] lg:pr-0 lg:pt-[var(--bar-h)]">
              <h1 className="locus-hero text-[clamp(44px,12.6vw,96px)] lg:text-[clamp(56px,min(6.2vw,12svh),112px)]">a place to publish your ideas.</h1>
              <p className="mt-8 max-w-[34ch] text-[20px] leading-[1.4] text-soft lg:text-[24px]">a short thought or a whole paper. put it where anyone can read it, and build on it.</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/create" className="locus-control locus-primary min-h-11 font-mono">
                  \create
                </Link>
                <Link href="/" className="locus-control min-h-11">
                  read what&rsquo;s here
                </Link>
              </div>
            </div>
            <Wall className="h-[64svh] bg-ink px-3 lg:h-full lg:px-0 lg:pr-4" />
          </section>

          <Part id="write" title={<>write it.<br />it compiles itself.</>} says="stop typing for a second and the page is there. you don&rsquo;t press anything.">
            <CompileDemo math={MATH} />
            <h3 className="locus-head mt-20 lg:mt-28">then make it look like yours.</h3>
            <p className="locus-copy mt-4 mb-10">press a font, a size, a color. the words don&rsquo;t change.</p>
            <DesignDemo math={MATH} />
          </Part>
          <Part id="publish" title="publish it." says="it&rsquo;s free, and anyone can read it. a paper gets a page of its own. an idea can be one line: try it.">
            <PublishDemo />
          </Part>
          <Part id="build" title="then someone takes it further." says="anyone can post an idea on a paper, or cite it. both stay joined to it.">
            <BuildDemo color={fieldMark("Mathematics")} />
          </Part>
          <Part id="templates" title="it doesn&rsquo;t have to be a paper." says="a letter, or tonight&rsquo;s problem set. start from a page that&rsquo;s already set up, and change the words.">
            <TemplatesDemo list={LEAFED} />
          </Part>
          <Part id="tools" title="and when words aren&rsquo;t enough." says="graphs, covers, molecules, circuits. type one.">
            <Prompt />
          </Part>

          <Ending />
        </div>
      </main>
    </>
  );
}
