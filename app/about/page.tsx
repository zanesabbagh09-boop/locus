import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import SiteHeader from "@/components/SiteHeader";
import CompileDemo from "@/components/about/CompileDemo";
import DesignDemo from "@/components/about/DesignDemo";
import GraphDemo from "@/components/about/GraphDemo";
import Bloom from "@/components/about/Bloom";
import Grow from "@/components/about/Grow";
import { SITE_NAME } from "@/lib/site";
import { FEATURES } from "@/lib/features";
import { ebGaramond, firaSans } from "./typefaces";

const DESCRIPTION =
  "locus typesets your LaTeX in the browser as you write, lets you design every page, draws your graphs for you, and publishes your work where people can find it and build on it.";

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
  zeta: tex(String.raw`\zeta(s) = \prod_p \,(1 - p^{-s})^{-1}`),
};
// Every setting in the \design panel, counted (lib/design/options.ts): the color pickers take any of 2^24 hex colors,
// and page numbering can start anywhere from 1 to TeX's largest number, 2^31 − 1 (buildCompileInput.ts).
// That's 50,136,571,575,493,460,821,222,096,896 designs: finite, but only the panel's share. The LaTeX underneath has no limit.
const COUNT_WIDE = tex(
  String.raw`\underbrace{9}_{\text{fonts}} \cdot \underbrace{4^{4}}_{\substack{\text{sizes, line spacings,}\\ \text{paragraph gaps, alignments}}} \cdot \underbrace{2 \cdot 2 \cdot 3}_{\substack{\text{papers, orientations,}\\ \text{margins}}} \cdot \underbrace{\left(2^{24}\right)^{2}}_{\substack{\text{page and}\\ \text{text colors}}} \cdot \underbrace{\left(1 + 3\left(2^{31} - 1\right)\right)}_{\substack{\text{page numbers: off, or}\\ \text{starting anywhere}}} \approx 5.0 \times 10^{28}`,
  true,
);
const COUNT_NARROW = tex(
  String.raw`\begin{aligned} & 9 \cdot 4^{4} \cdot 2 \cdot 2 \cdot 3 \\ & \quad \cdot \left(2^{24}\right)^{2} \cdot \left(1 + 3\left(2^{31} - 1\right)\right) \\ & \approx 5.0 \times 10^{28} \end{aligned}`,
  true,
);

const SECTIONS = [
  { id: "compile", cmd: "\\compile", title: "it compiles while you write" },
  { id: "design", cmd: "\\design", title: "infinitely many ways to set a page" },
  { id: "graphs", cmd: "\\graphs", title: "graphs that draw themselves, in 2D and 3D" },
  { id: "publish", cmd: "\\publish", title: "then let it out into the world" },
  { id: "more", cmd: "\\more", title: "and a few rooms you won't find elsewhere" },
  { id: "questions", cmd: "\\faq", title: "questions" },
];

// The rooms: what each is, in a line or two. [command, where it lives (if it has a page), what it is]. A room whose
// part is switched off (lib/features.ts) isn't listed.
const ALL_ROOMS: [string, string | null, string][] = [
  ["\\locus", "/locus", "everything on the site as one map, drawn as a plant of light."],
  ["\\thebook", "/book", "every upvoted theorem, a chapter for each field."],
  ["\\problems", "/problems", "numbered open problems, and the papers that settle them."],
  ["\\replay", null, "watch any paper write itself, source beside page."],
  ["\\margin", null, "notes in a paper's margins, 140 characters at most."],
  ["\\card", null, "every theorem gets a card, so a result travels alone."],
  ["\\scriptorium", null, "light a candle in focus mode and write until it burns down."],
  ["\\crest", null, "a crest and a prime of your own, sealing your papers."],
  ["\\journals", "/journals", "found a journal, edit it, publish numbered issues."],
  ["\\referee", null, "signed reports on any paper, with the author's replies."],
  ["\\proofmap", null, "which lemma each theorem leans on, drawn from the source."],
  ["\\present", null, "give any paper as a talk, full screen, with a laser."],
  ["\\cite", null, "import a result with its citation; the source lists you under cited by."],
  ["\\honors", null, "honors the way an academy keeps them, each with a certificate."],
  ["\\number", null, "papers numbered in the order they were published."],
  ["\\tour", "/locus?tour=1", "a walk round the map, from root to petal."],
  ["\\lineage", null, "every paper's family tree: what it stands on, what grew from it."],
  ["\\field", "/f/mathematics", "a page for each field."],
  ["\\gazette", "/gazette", "each week on locus, set as a newspaper."],
  ["\\lists", "/lists", "reading lists: papers in the order to read them."],
];

const HIDDEN = new Set([!FEATURES.problems && "/problems", !FEATURES.journals && "/journals", !FEATURES.gazette && "/gazette"].filter(Boolean));
const ROOMS = ALL_ROOMS.filter(([, href]) => !href || !HIDDEN.has(href));

const LEAD = "mt-7 max-w-[64ch] text-[19px] leading-[1.75] text-soft md:text-[21px]";
// A visible ring for keyboard users, in the accent, on every link and toggle here.
const FOCUS = "outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-accent";
const PRIMARY = `border border-accent bg-accent px-5 py-3 font-mono text-[15px] text-ink transition-colors hover:bg-transparent hover:text-accent ${FOCUS}`;
const SECONDARY = `border border-rule-strong px-5 py-3 font-mono text-[15px] text-paper transition-colors hover:border-accent hover:text-accent ${FOCUS}`;
const CMD = "font-mono text-[0.88em] text-paper";

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: "what is locus?",
    a: "a place to write research in LaTeX, then publish it.",
  },
  {
    q: "do i need to install anything?",
    a: "no. TeX runs in your browser; the first compile downloads about 17 MB.",
  },
  {
    q: "do i need an account?",
    a: "not to write: drafts stay in your browser. you sign in to publish.",
  },
  {
    q: "what can i publish?",
    a: "papers in LaTeX, in any field, and shorter ideas.",
  },
  {
    q: "who can see my work?",
    a: (
      <>
        your library is private; what you publish is public. details in{" "}
        <Link href="/privacy" className={`font-mono text-[0.9em] text-accent underline underline-offset-4 ${FOCUS}`}>
          \privacy
        </Link>
        .
      </>
    ),
  },
  {
    q: "how will people find my work?",
    a: "on discover, on \\locus, and through search engines and Google Scholar.",
  },
  {
    q: "who is locus for?",
    a: "anyone with something worth writing down properly.",
  },
];

function ReadMore({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-7">
      <summary className={`inline-flex cursor-pointer list-none items-center gap-2 font-mono text-[14px] text-muted transition-colors hover:text-accent [&::-webkit-details-marker]:hidden ${FOCUS}`}>
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        <span className="group-open:hidden">read more</span>
        <span className="hidden group-open:inline">less</span>
      </summary>
      <div className="mt-4 flex max-w-[64ch] flex-col gap-4 border-l border-rule pl-6 text-[17px] leading-[1.75] text-soft md:text-[18px]">{children}</div>
    </details>
  );
}

// A section: its title as LaTeX sets \section (without the number), what it does, and its demo under it at full width.
// The demos are drawn at the editor's own small sizes; from lg up they're scaled as a whole so they read at a glance.
function Section({ id, children, demo }: { id: string; children: ReactNode; demo?: ReactNode }) {
  const s = SECTIONS.find((x) => x.id === id)!;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t border-rule py-20 lg:py-28">
      <div className="max-w-[56rem]">
        <h2 id={`${id}-title`} className="text-balance text-[2.6rem] leading-[1.05] md:text-[3.5rem] xl:text-[4rem]">
          {s.title}.
        </h2>
        {children}
      </div>
      {demo && <div className="mt-12 lg:mt-16 lg:[zoom:1.12] 2xl:[zoom:1.22]">{demo}</div>}
    </section>
  );
}

export default function AboutPage() {
  return (
    <main className={`flex-1 bg-ink text-paper ${ebGaramond.variable} ${firaSans.variable}`}>
      <SiteHeader active="about" />

      <div className="mx-auto max-w-[1400px] px-6 lg:px-12 xl:px-16">
        {/* The opening: what locus is, beside a locus that blooms. */}
        <section className="grid items-center gap-x-12 gap-y-8 pb-20 pt-12 lg:pb-28 lg:pt-20 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
          <h1 className="max-w-[15ch] text-balance text-[3.25rem] leading-[1.02] sm:text-6xl lg:text-[5rem] 2xl:text-[6rem]">every idea starts as a point.</h1>
          <p className="mt-9 max-w-[52ch] text-[20px] leading-[1.7] text-soft md:text-[23px]">
            locus is where you write it out properly, in LaTeX that typesets as you type. when it&apos;s ready, publish it where people can build on it.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href="/create" className={PRIMARY}>
              \create a document
            </Link>
            <Link href="/" className={SECONDARY}>
              \discover
            </Link>
          </div>
          <p className="mt-5 font-mono text-[13px] text-muted">% no account needed, nothing to install</p>
          </div>
          <div>
            <Bloom />
          </div>
        </section>

        {/* Contents, the LaTeX way: each section with its command, joined by a dotted leader. */}
        <nav aria-label="On this page" className="border-t border-rule py-12">
          <ol className="flex max-w-[48rem] flex-col">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className={`group flex items-baseline gap-4 py-2 ${FOCUS}`}>
                  <span className="text-[19px] text-paper transition-colors group-hover:text-accent md:text-[21px]">{s.title}</span>
                  <span aria-hidden="true" className="min-w-6 flex-1 -translate-y-1 border-b border-dotted border-rule-strong" />
                  <span className="font-mono text-[14px] text-muted transition-colors group-hover:text-accent">{s.cmd}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="compile" demo={<CompileDemo math={MATH} />}>
          <p className={LEAD}>
            stop typing for a second and locus typesets the page, in your browser. make a mistake and the last good version stays up, with the line that broke
            and a guess at the fix.
          </p>
          <ReadMore>
            <p>
              locus runs TeX Live&apos;s pdfLaTeX, compiled to WebAssembly, inside your tab. the first compile downloads it, about 17 MB, and after that each
              compile happens on your own computer.
            </p>
            <p>
              your draft saves itself a moment after you stop typing, and <span className={CMD}>⌘↵</span> (or <span className={CMD}>ctrl ↵</span>) compiles at
              once if you don&apos;t want to wait the second.
            </p>
          </ReadMore>
        </Section>

        <Section id="design" demo={<DesignDemo math={MATH} />}>
          <p className={LEAD}>
            change the type, the spacing or the colors in the design panel and the whole paper resets itself. the LaTeX you wrote stays exactly as it was.
          </p>
          <div className="mt-10 overflow-x-auto text-[17px] text-paper">
            <div className="hidden xl:block" dangerouslySetInnerHTML={{ __html: COUNT_WIDE }} />
            <div className="xl:hidden" dangerouslySetInnerHTML={{ __html: COUNT_NARROW }} />
          </div>
          <p className="mt-3 font-mono text-[13px] leading-6 text-muted">
            % about 50 octillion, from the panel alone
          </p>
          <ReadMore>
            <p>
              the count: nine fonts; four choices each for size, line spacing, the gap between paragraphs and alignment; two papers, two orientations and
              three margins; any of 16,777,216 colors for the page and again for the type; and page numbers off, or on the left, center or right, starting
              from any number TeX can count to.
            </p>
            <p>and if the menus still aren&apos;t enough, anything you can write in a LaTeX preamble, you can have.</p>
          </ReadMore>
        </Section>

        <Section id="graphs" demo={<GraphDemo />}>
          <p className={LEAD}>
            type a formula and watch it plot. in your paper it&apos;s a pgfplots figure, typeset with everything else.
          </p>
          <ReadMore>
            <p>
              it plots functions, data points with a trend line, distributions (normal, t, binomial and more) with shaded probabilities, histograms, box plots,
              parametric and polar curves, piecewise functions and vector fields, and in 3D, surfaces and curves through space. drag a 3D graph to the angle
              you like and the pdf is drawn from there. star one graph and it appears on your paper&apos;s entry in the feed.
            </p>
            <p>
              and when it isn&apos;t a graph, <span className={CMD}>\images</span> takes your pictures, and the <span className={CMD}>\chemistry</span> and{" "}
              <span className={CMD}>\physics</span> tabs (turn them on in <span className={CMD}>\settings</span>) draw reactions, molecules, free-body diagrams and
              circuits.
            </p>
          </ReadMore>
        </Section>

        <Section id="publish">
          <p className={LEAD}>
            publishing gives your paper a page of its own, one Google Scholar can read. it lands on discover and on the map, where people can build on it.
          </p>
        </Section>
        <Grow />

        <Section id="more">
          <p className={LEAD}>
            press <span className={CMD}>\</span> anywhere and the whole site answers to commands.
          </p>
          <dl className="mt-12 border-t border-rule">
            {ROOMS.map(([cmd, href, text]) => (
              <div key={cmd} className="grid gap-x-10 gap-y-2 border-b border-rule py-6 md:grid-cols-[13rem_minmax(0,1fr)]">
                <dt className="pt-1 font-mono text-[16px]">
                  {href ? (
                    <Link href={href} className={`text-accent underline underline-offset-4 ${FOCUS}`}>
                      {cmd}
                    </Link>
                  ) : (
                    <span className="text-accent">{cmd}</span>
                  )}
                </dt>
                <dd className="max-w-[64ch] text-[17px] leading-[1.7] text-soft md:text-[18px]">{text}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <section id="questions" aria-labelledby="questions-title" className="scroll-mt-6 border-t border-rule py-20 lg:py-28">
          <h2 id="questions-title" className="text-[2.6rem] leading-[1.05] md:text-[3.5rem] xl:text-[4rem]">
            questions.
          </h2>
          <div className="mt-12 max-w-[56rem] border-t border-rule">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group border-b border-rule">
                <summary className={`flex cursor-pointer list-none items-baseline gap-4 py-6 text-[21px] text-paper transition-colors hover:text-accent md:text-[23px] [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                  <span aria-hidden="true" className="w-3 shrink-0 font-mono text-[15px] text-muted transition-transform group-open:rotate-90">
                    ›
                  </span>
                  {q}
                </summary>
                <p className="max-w-[64ch] pb-7 pl-7 text-[17px] leading-[1.75] text-soft md:text-[18px]">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="border-t border-rule py-20 lg:py-28">
          <p className="text-[2.6rem] leading-tight md:text-[3.5rem] xl:text-[4rem]">write something worth reading.</p>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href="/create" className={PRIMARY}>
              \create a document
            </Link>
            <Link href="/" className={SECONDARY}>
              \discover
            </Link>
          </div>
        </section>
      </div>

    </main>
  );
}
