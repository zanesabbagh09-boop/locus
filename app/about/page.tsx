import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import SiteHeader from "@/components/SiteHeader";
import Statement from "@/components/Statement";
import Reveal from "@/components/Reveal";
import CompileDemo from "@/components/about/CompileDemo";
import DesignDemo from "@/components/about/DesignDemo";
import GraphDemo from "@/components/about/GraphDemo";
import Grow from "@/components/about/Grow";
import DotFrame from "@/components/dots/DotFrame";
import DotRose from "@/components/dots/DotRose";
import DotGlyph, { GlyphKey } from "@/components/dots/DotGlyph";
import DotTimeline from "@/components/dots/DotTimeline";
import ArcList from "@/components/dots/ArcList";
import { glyphOf } from "@/lib/dots/glyph";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { SITE_NAME } from "@/lib/site";
import { FEATURES } from "@/lib/features";
import { ebGaramond, firaSans } from "./typefaces";

// /about: what locus is, told as one story in seven numbered steps. A point becomes a locus (the dot rose at the
// top); you write it (\compile, \design, \graphs: the editor's own demos); you let it out, and it gets a page with
// a map, a place in the feed, things built on it, and a place on your own locus. Every picture is drawn with
// the dot kit, the way the product itself draws that thing; what is made up for the page says "(sample)", and
// nothing here states a real number about the site. One canvas: the locus growing, near the end.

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

// The steps of the story, in order: a number, the command it's about, and what it says.
const STEPS = [
  { id: "compile", cmd: "\\compile", title: "it compiles while you write." },
  { id: "design", cmd: "\\design", title: "infinitely many ways to set a page." },
  { id: "graphs", cmd: "\\graphs", title: "graphs that draw themselves, in 2D and 3D." },
  { id: "publish", cmd: "\\publish", title: "then let it out into the world." },
  { id: "discover", cmd: "\\discover", title: "it lands where people are looking." },
  { id: "build", cmd: "\\cite", title: "and people build on it." },
  { id: "locus", cmd: "\\locus", title: "your work grows a plant." },
] as const;
type StepId = (typeof STEPS)[number]["id"];
const numberOf = (id: StepId) => String(STEPS.findIndex((s) => s.id === id) + 1).padStart(2, "0");

// The rooms: what each is, in a line. [command, where it lives (if it has a page), what it is]. A room whose
// part is switched off (lib/features.ts) isn't listed.
const ALL_ROOMS: [string, string | null, string][] = [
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
  ["\\honors", null, "honors the way an academy keeps them, each with a certificate."],
  ["\\number", null, "papers numbered in the order they were published."],
  ["\\lineage", null, "every paper's family tree: what it stands on, what grew from it."],
  ["\\field", "/f/mathematics", "a page for each field."],
  ["\\gazette", "/gazette", "each week on locus, set as a newspaper."],
  ["\\lists", "/lists", "reading lists: papers in the order to read them."],
];
const HIDDEN = new Set([!FEATURES.problems && "/problems", !FEATURES.journals && "/journals", !FEATURES.gazette && "/gazette"].filter(Boolean));
const ROOMS = ALL_ROOMS.filter(([, href]) => !href || !HIDDEN.has(href));

// A part of the page: it opens on a hairline and leaves a section's worth of room under it.
const PART = "locus-wrap scroll-mt-8 pb-[72px] lg:pb-[136px]";
const CMD = "font-mono text-[0.88em] text-paper";
const LINK = "underline decoration-current/40 underline-offset-4 transition-[text-decoration-color] hover:decoration-current";

const QUESTIONS: { q: string; a: ReactNode }[] = [
  { q: "what is locus?", a: "a place to write research in LaTeX, then publish it." },
  { q: "do i need to install anything?", a: "no. TeX runs in your browser; the first compile downloads about 17 MB." },
  { q: "do i need an account?", a: "not to write: drafts stay in your browser. you sign in to publish." },
  { q: "what can i publish?", a: "papers in LaTeX, in any field, and shorter ideas." },
  {
    q: "who can see my work?",
    a: (
      <>
        your library is private; what you publish is public. details in{" "}
        <Link href="/privacy" className={`${CMD} ${LINK}`}>
          \privacy
        </Link>
        .
      </>
    ),
  },
  { q: "how will people find my work?", a: "on discover, on \\locus, and through search engines and Google Scholar." },
  { q: "who is locus for?", a: "anyone with something worth writing down properly." },
];

// ---------- what's made up for the page: one sample paper, the fortnight it came out in, and what links to it ----------
// (the paper the \compile demo types, grown to a whole paper; read by the same code that reads a real one)
const SAMPLE_TEX = String.raw`\begin{document}\maketitle
\section{Introduction} As in \cite{a} and \cite{b,c}. \[ x \]
\section{The sum} \begin{definition}d\end{definition} \[ a \] \begin{figure}\includegraphics{f}\end{figure} \cite{d}
\section{Euler's argument} \begin{lemma}l\end{lemma} \begin{equation}e\end{equation} \[ b \] \begin{lemma}l\end{lemma} \begin{align}a\end{align} \cite{e,f}
\section{A proof} \begin{theorem}t\end{theorem} \[ c \] \[ d \] \begin{corollary}c\end{corollary} \begin{tikzpicture}\end{tikzpicture} \[ e \] \cite{g}
\section{The even values} \begin{theorem}t\end{theorem} \begin{equation}e\end{equation} \begin{conjecture}c\end{conjecture} \cite{h,i}
\end{document}`;
const SAMPLE_GLYPH = glyphOf(SAMPLE_TEX, 9);
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 30); // the sample fortnight starts here: fixed, so it's the same picture on every visit
const WEEK_ROWS = FIELDS.map((f) => ({ key: f, label: f.toLowerCase(), color: fieldMark(f), text: fieldColor(f) }));
// (which field each of the fortnight's papers is in: more mathematics and computer science than philosophy, as on any week)
const WEEK_FIELDS = [0, 2, 1, 0, 4, 2, 3, 0, 5, 1, 2, 6, 0, 4, 7, 2, 0, 1, 3, 2];
const WEEK_ITEMS = [0.4, 1.2, 2.5, 2.9, 3.1, 4.2, 5, 5.3, 6.4, 7.7, 8.2, 8.6, 9.5, 10.1, 10.4, 11.6, 12.2, 12.4, 13.1, 13.5].map((d, i) => ({ id: `w${i}`, row: FIELDS[WEEK_FIELDS[i]], at: T0 + d * DAY, title: i === 16 ? "On the Basel problem (sample)" : `a sample paper in ${FIELDS[WEEK_FIELDS[i]].toLowerCase()}` }));
const WEEK_TICKS = [0, 7, 14].map((d) => ({ at: T0 + d * DAY, label: new Date(T0 + d * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).toLowerCase() }));
const LINKS = {
  entries: [
    { id: "a", date: "feb 2026", title: "A note on harmonic sums", note: "it cites" },
    { id: "b", date: "jul 2026", title: "Partial fractions for the cotangent", note: "it cites" },
    { id: "c", date: "dec 2026", title: "On the Basel problem", note: "the paper", color: fieldMark("Mathematics") },
    { id: "d", date: "dec 2026", title: "is the same true for 1/n⁴?", note: "an idea" },
    { id: "e", date: "dec 2026", title: "The even values of the zeta function", note: "cites it" },
    { id: "f", date: "dec 2026", title: "a shorter proof, by the sine product.", note: "an idea" },
  ],
  arcs: ["a", "b", "d", "e", "f"].map((from) => ({ from, to: "c" })),
};

// "+ read more": the longer telling, folded under a step.
function ReadMore({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-5">
      <summary className="locus-meta inline-flex min-h-10 cursor-pointer list-none items-center gap-2 text-paper [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block w-3 text-center transition-transform group-open:rotate-90 motion-reduce:transition-none">
          ›
        </span>
        <span className="group-open:hidden">read more</span>
        <span className="hidden group-open:inline">less</span>
      </summary>
      <div className="locus-copy ml-1.5 mt-2 flex flex-col gap-3 border-l border-rule pl-5">{children}</div>
    </details>
  );
}

// A step's words: its number and command, its headline, one short paragraph, and "+ read more".
function Words({ id, children, more, extra }: { id: StepId; children: ReactNode; more?: ReactNode; extra?: ReactNode }) {
  const step = STEPS.find((s) => s.id === id)!;
  return (
    <>
      <p className="locus-eyebrow">
        {numberOf(id)} <span className="mx-1.5">·</span> <span className="normal-case tracking-normal">{step.cmd}</span>
      </p>
      <h2 id={`${id}-title`} className="locus-head mt-4 max-w-[16ch]">
        {step.title}
      </h2>
      <p className="locus-copy mt-5">{children}</p>
      {extra}
      {more && <ReadMore>{more}</ReadMore>}
    </>
  );
}

// A step whose picture is one of the editor's own demos: the words, then the demo across the page.
function Shown({ id, children, more, extra, demo }: { id: StepId; children: ReactNode; more?: ReactNode; extra?: ReactNode; demo: ReactNode }) {
  return (
    <Reveal as="section" id={id} aria-labelledby={`${id}-title`} className={PART}>
      <div className="locus-hair pt-10">
        <Words id={id} more={more} extra={extra}>
          {children}
        </Words>
        <div className="mt-12">{demo}</div>
      </div>
    </Reveal>
  );
}

// A step whose picture is drawn with the dot kit: the words on the left, the picture in its frame on the right.
function Drawn({ id, children, more, picture }: { id: StepId; children: ReactNode; more?: ReactNode; picture: ReactNode }) {
  return (
    <Reveal as="section" id={id} aria-labelledby={`${id}-title`} className={PART}>
      <div className="locus-hair locus-grid gap-y-10 pt-10">
        <div className="col-span-12 lg:col-span-5">
          <Words id={id} more={more}>
            {children}
          </Words>
        </div>
        <div className="col-span-12 lg:col-span-7">{picture}</div>
      </div>
    </Reveal>
  );
}

export default function AboutPage() {
  return (
    <>
      <SiteHeader active="about" />
      <main className={`flex-1 bg-ink text-paper ${ebGaramond.variable} ${firaSans.variable}`}>
        {/* The opening: what locus is, beside what a locus is. */}
        <section className="locus-wrap pb-[72px] pt-10 lg:pb-[104px] lg:pt-16">
          <div className="locus-grid items-end gap-y-12">
            <div className="col-span-12 lg:col-span-7">
              <p className="locus-eyebrow">about locus</p>
              <h1 className="locus-hero mt-5 text-[clamp(48px,15vw,88px)] lg:text-[clamp(88px,8.2vw,132px)]">
                every idea
                <br />
                starts as
                <br />a point.
              </h1>
              <p className="locus-copy mt-8">locus is where you write it out properly, in LaTeX that typesets as you type. when it&apos;s ready, publish it where people can build on it.</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href="/create" className="locus-control locus-primary">
                  \create a document
                </Link>
                <Link href="/" className="locus-arrow locus-meta">
                  \discover <span className="locus-arr">→</span>
                </Link>
              </div>
              <p className="locus-meta mt-4 text-muted">% no account needed, nothing to install</p>
            </div>
            <DotFrame className="col-span-12 lg:col-span-5" caption="a locus · every point that fits a rule">
              <DotRose />
            </DotFrame>
          </div>
        </section>

        {/* The steps, as a row of words: each goes to its place on the page. */}
        <nav aria-label="On this page" className={PART}>
          <div className="border-y border-rule">
            <div className="locus-filter">
              {STEPS.map((s) => (
                <a key={s.id} href={`#${s.id}`}>
                  <span className="text-muted">{numberOf(s.id)}</span> {s.cmd}
                </a>
              ))}
              <a href="#more">\more</a>
              <a href="#questions">\faq</a>
            </div>
          </div>
        </nav>

        <Shown
          id="compile"
          demo={<CompileDemo math={MATH} />}
          more={
            <>
              <span>
                locus runs TeX Live&apos;s pdfLaTeX, compiled to WebAssembly, inside your tab. the first compile downloads it, about 17 MB, and after that each compile happens on your own
                computer.
              </span>
              <span>
                your draft saves itself a moment after you stop typing, and <span className={CMD}>⌘↵</span> (or <span className={CMD}>ctrl ↵</span>) compiles at once if you don&apos;t want to
                wait the second.
              </span>
            </>
          }
        >
          stop typing for a second and locus typesets the page, in your browser. make a mistake and the last good version stays up, with the line that broke and a guess at the fix.
        </Shown>

        <Shown
          id="design"
          demo={<DesignDemo math={MATH} />}
          extra={
            <>
              <div className="mt-10 overflow-x-auto text-[17px] text-paper [&_.katex-display]:my-0! [&_.katex-display]:text-left! [&_.katex-display>.katex]:text-left!">
                <div className="hidden xl:block" dangerouslySetInnerHTML={{ __html: COUNT_WIDE }} />
                <div className="xl:hidden" dangerouslySetInnerHTML={{ __html: COUNT_NARROW }} />
              </div>
              <p className="locus-meta mt-3 text-muted">% about 50 octillion from the panel alone. the preamble has no limit.</p>
            </>
          }
          more={
            <>
              <span>the colors are any of 16,777,216 for the page and again for the type; page numbers can start from any number TeX can count to.</span>
              <span>and if the menus still aren&apos;t enough, anything you can write in a LaTeX preamble, you can have.</span>
            </>
          }
        >
          change the type, the spacing or the colors in the design panel and the whole paper resets itself. the LaTeX you wrote stays exactly as it was.
        </Shown>

        <Shown
          id="graphs"
          demo={<GraphDemo />}
          more={
            <>
              <span>
                it plots functions, data points with a trend line, distributions (normal, t, binomial and more) with shaded probabilities, histograms, box plots, parametric and polar curves,
                piecewise functions and vector fields, and in 3D, surfaces and curves through space. drag a 3D graph to the angle you like and the pdf is drawn from there. star one graph and
                it appears on your paper&apos;s entry in the feed.
              </span>
              <span>
                and when it isn&apos;t a graph, <span className={CMD}>\images</span> takes your pictures, and the <span className={CMD}>\chemistry</span> and{" "}
                <span className={CMD}>\physics</span> tabs (turn them on in <span className={CMD}>\settings</span>) draw reactions, molecules, free-body diagrams and circuits.
              </span>
            </>
          }
        >
          type a formula and watch it plot. in your paper it&apos;s a pgfplots figure, typeset with everything else.
        </Shown>

        <Drawn
          id="publish"
          picture={
            <DotFrame caption="a paper's map (sample)">
              <DotGlyph large glyph={SAMPLE_GLYPH} color={fieldMark("Mathematics")} label="The map of a sample paper: five sections, and a mark for each statement, equation, figure and citation in them" />
              <GlyphKey glyph={SAMPLE_GLYPH} color={fieldMark("Mathematics")} className="mt-4" />
            </DotFrame>
          }
          more={
            <span>
              the map is read straight from your LaTeX: a row for each section, and in it a mark for each statement, display equation, figure and citation, in the order they come. on the
              paper&apos;s page you press a mark to go to it. the same paper always draws the same map.
            </span>
          }
        >
          publishing gives your paper a page of its own, one Google Scholar can read, with the pdf beside it and a map of what&apos;s inside.
        </Drawn>

        <Drawn
          id="discover"
          picture={
            <DotFrame caption="papers by field · a fortnight (sample)">
              <DotTimeline rows={WEEK_ROWS} items={WEEK_ITEMS} from={T0} to={T0 + 14 * DAY} ticks={WEEK_TICKS} label="Sample papers by field over a fortnight: one dot for each paper, in its field's row" />
            </DotFrame>
          }
          more={
            <span>
              discover is every paper and idea, newest first, and the cloud above it is the same list drawn as points: one for each paper, in its field&apos;s color. search engines and Google
              Scholar read each paper&apos;s page too.
            </span>
          }
        >
          the moment it&apos;s out it&apos;s on{" "}
          <Link href="/" className={`${CMD} ${LINK}`}>
            \discover
          </Link>
          , a dot in its field&apos;s row, beside everything else published that day.
        </Drawn>

        <Drawn
          id="build"
          picture={
            <DotFrame caption="what links here (sample)">
              <ArcList className="mt-7" label="What a sample paper cites, and what was built on it (sample)" entries={LINKS.entries} arcs={LINKS.arcs} />
            </DotFrame>
          }
          more={
            <>
              <span>
                an idea is a few lines, with math, that anyone can post on a paper: a question, a shortcut, a next step. cite a result with <span className={CMD}>\cite</span> and its page
                lists you under what links here.
              </span>
              <span>every paper keeps this list: what it stands on above it, what grew from it below. (the one here is a sample.)</span>
            </>
          }
        >
          a paper here isn&apos;t the end of a thought. others cite it, and post ideas that build on it, and each one is joined to it for good.
        </Drawn>

        <Shown
          id="locus"
          demo={<Grow />}
          more={
            <span>
              the plant goes up a level as you publish: <span className={CMD}>\sprout</span> at one paper, <span className={CMD}>\bloom</span> at five, on to{" "}
              <span className={CMD}>\ascended</span> at a hundred. at paper 101 it becomes a tree on the horizon, and a new one grows from its seed. the
              sample is made up, in your browser; nothing in it is real.
            </span>
          }
        >
          every paper you publish grows the plant on your own{" "}
          <Link href="/locus" prefetch={false} className={`${CMD} ${LINK}`}>
            \locus
          </Link>
          , and the rest of what you do grows the world round it. drag the papers and see.
        </Shown>

        {/* the rooms */}
        <Reveal as="section" id="more" aria-labelledby="more-title" className={PART}>
          <div className="locus-hair pt-10">
            <p className="locus-eyebrow">
              {ROOMS.length} rooms <span className="mx-1.5">·</span> <span className="normal-case tracking-normal">\more</span>
            </p>
            <h2 id="more-title" className="locus-head mt-4 max-w-[16ch]">
              and a few rooms you won&apos;t find elsewhere.
            </h2>
            <p className="locus-copy mt-5">
              press <span className={CMD}>\</span> anywhere and the whole site answers to commands.
            </p>
            <dl className="mt-12 grid gap-x-6 border-b border-rule md:grid-cols-2">
              {ROOMS.map(([cmd, href, text]) => (
                <div key={cmd} className="items-baseline gap-x-4 border-t border-rule py-2 sm:grid sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                  <dt className="locus-meta flex min-h-10 items-center text-paper">
                    {href ? (
                      <Link href={href} prefetch={href.startsWith("/locus") ? false : undefined} className={`inline-flex min-h-10 items-center ${LINK}`}>
                        {cmd}
                      </Link>
                    ) : (
                      cmd
                    )}
                  </dt>
                  <dd className="pb-2 text-[16px] leading-[1.45] text-soft sm:pb-0">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>

        {/* questions */}
        <Reveal as="section" id="questions" aria-labelledby="questions-title" className="locus-wrap scroll-mt-8">
          <div className="locus-hair locus-grid gap-y-8 pt-10">
            <div className="col-span-12 lg:col-span-5">
              <p className="locus-eyebrow">
                {QUESTIONS.length} questions <span className="mx-1.5">·</span> <span className="normal-case tracking-normal">\faq</span>
              </p>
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
        </Reveal>

        <Statement label="% your move" href="/create" action="\create">
          write something worth <span className="locus-gradient">reading.</span>
        </Statement>
      </main>
    </>
  );
}
