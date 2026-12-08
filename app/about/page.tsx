import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Bloom from "@/components/about/Bloom";
import CompileDemo from "@/components/about/CompileDemo";
import DesignDemo from "@/components/about/DesignDemo";
import GraphDemo from "@/components/about/GraphDemo";
import { SITE_NAME } from "@/lib/site";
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

// The rooms: what each is, in a line. [command, where it lives (if it has a page), what it is]
const ROOMS: [string, string | null, string][] = [
  ["\\locus", "/locus", "the locus of everything: every paper, theorem, idea, problem, journal and person as one map, drawn as a single plant of light. turn it, search it, watch it grow."],
  ["\\thebook", "/book", "every theorem published here that a reader has endorsed, a chapter for each field. a result others build on earns its author's name."],
  ["\\problems", "/problems", "things people can state but can't settle. each gets a number and keeps it. settle one in a paper and the paper goes on it."],
  ["\\replay", null, "any paper can be played back: its source types itself on the left while the page typesets on the right. the button is on every paper."],
  ["\\margin", null, "the margins of a paper are open. press a page's right edge to leave a note there, in 140 characters. fermat's was too narrow too."],
  ["\\card", null, "every theorem has a card of its own, with a link and a picture, so a result can travel without the whole paper."],
  ["\\scriptorium", null, "focus mode in the editor has a candle. light it and write until it burns down. each sitting becomes a ring on your profile, like a tree's."],
  ["\\crest", null, "everyone gets a crest and a prime, drawn from their account. the crest seals your papers and your notes. nobody else has yours."],
  ["\\journals", "/journals", "anyone can found a journal and sit as its editor. authors submit published papers; the editor accepts them into numbered issues."],
  ["\\referee", null, "any reader can referee a paper: a signed report with a summary, the concerns and a verdict. the author replies under it."],
  ["\\proofmap", null, "every paper shows a map of its own results: which lemma each theorem leans on, drawn from the paper's source."],
  ["\\present", null, "any paper is a talk: full screen, arrow keys, a clock, a laser pointer. half a page at a time, big enough for a room."],
  ["\\cite", null, "papers here cite each other. import a result from another paper into yours with its citation, and that paper lists yours under cited by."],
  ["\\honors", null, "what you've earned, the way an academy records it: a first paper, a named result, a settled problem. each with a certificate."],
  ["\\number", null, "papers are numbered in the order they were published, like a journal's. the number is in the masthead and in the citation."],
  ["\\tour", "/locus?tour=1", "a walk round the map of everything, root to petal, stopping at what stands out. on the map you can also ask for a thing's constellation, a path between two things, or a poster of the view."],
  ["\\lineage", null, "every paper has a family tree: what it stands on above it, what grew from it below."],
  ["\\field", "/f/mathematics", "each field has a page of its own: its petal, its papers, its open problems, its journals, its people."],
  ["\\gazette", "/gazette", "one week on locus as an issue of a paper, set like the front of an old journal. the site writes it; any past week has its own."],
  ["\\lists", "/lists", "reading lists: papers in the order they should be read, each with a line on why. on the map, a list is a vine from paper to paper."],
  ["\\seminars", "/seminars", "a talk on a paper at a set time. the host presents, the room sees the host's page and laser, and questions queue up to be voted on."],
];

const QUESTIONS: { q: string; a: ReactNode }[] = [
  {
    q: "what is locus?",
    a: "a place to write research in LaTeX, watch it typeset as you go, and publish it where people can read it, discuss it, and build on it.",
  },
  {
    q: "do i need to install anything?",
    a: "no. the TeX engine (TeX Live's pdfLaTeX, compiled to WebAssembly) runs right in your browser. the first compile downloads it, about 17 MB. after that it's quick.",
  },
  {
    q: "do i need an account?",
    a: "not to write. without one, your documents stay in your own browser and never reach locus's servers. sign in with Google when you want to publish, comment, or follow people.",
  },
  {
    q: "what can i publish?",
    a: "papers: anything you can write in LaTeX, from a single proof to a full article, in any field. and ideas: shorter posts, on their own or building on someone's paper.",
  },
  {
    q: "who can see my work?",
    a: (
      <>
        documents in your library are private. what you publish is public, with your name on it. the details are in{" "}
        <Link href="/privacy" className="font-mono text-[15px] text-accent underline-offset-4 hover:underline">
          \privacy
        </Link>
        .
      </>
    ),
  },
  {
    q: "how will people find my work?",
    a: "on discover: a feed and a map of everything published, with search. each paper also gets a page of its own, with the tags search engines and Google Scholar read, so people can find it from outside locus too.",
  },
  {
    q: "who is locus for?",
    a: "students, independent researchers, academics: anyone with something worth writing down properly.",
  },
];

function ReadMore({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-6">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 font-mono text-[13px] text-muted transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        <span className="group-open:hidden">read more</span>
        <span className="hidden group-open:inline">less</span>
      </summary>
      <div className="mt-3 flex max-w-[40rem] flex-col gap-3 border-l border-rule pl-5 text-[16px] leading-7 text-soft">{children}</div>
    </details>
  );
}

function Section({ n, id, children, demo }: { n: number; id: string; children: ReactNode; demo?: ReactNode }) {
  const s = SECTIONS[n - 1];
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t border-rule py-16 lg:py-24">
      <div className="max-w-[46rem]">
        <p className="font-mono text-[13px]">
          <span className="text-faint">{n}</span> <span className="ml-2 text-accent">{s.cmd}</span>
        </p>
        <h2 id={`${id}-title`} className="mt-4 text-[2.5rem] leading-[1.08] md:text-5xl">
          {s.title}.
        </h2>
        {children}
      </div>
      {demo && <div className="mt-10 lg:mt-12">{demo}</div>}
    </section>
  );
}

const LEAD = "mt-6 text-[18px] leading-8 text-soft";

export default function AboutPage() {
  return (
    <main className={`min-h-screen bg-ink text-paper ${ebGaramond.variable} ${firaSans.variable}`}>
      <SiteHeader active="about" />

      <div className="mx-auto max-w-[1180px] px-6 lg:px-12">
        {/* The opening: what locus is, beside a locus that blooms. */}
        <section className="grid items-center gap-x-12 gap-y-8 pb-14 pt-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:pb-20 xl:pt-14">
          <div className="order-2 xl:order-1">
            <p className="font-mono text-[13px] text-muted">% about locus</p>
            <h1 className="mt-5 text-5xl leading-[1.04] md:text-6xl 2xl:text-[4.5rem]">every idea starts as a point.</h1>
            <p className="mt-7 max-w-xl text-[18px] leading-8 text-soft">
              locus is where you write it out properly: LaTeX that typesets itself while you write, pages you can design any way you like, graphs that
              draw themselves, and a place to publish all of it, where people can find it, argue with it, and build on it.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/create"
                className="border border-accent bg-accent px-5 py-3 font-mono text-[14px] text-ink transition-colors hover:bg-transparent hover:text-accent"
              >
                \create <span aria-hidden="true">→</span> start writing
              </Link>
              <Link href="/" className="border border-rule-strong px-5 py-3 font-mono text-[14px] text-paper transition-colors hover:border-accent hover:text-accent">
                \discover
              </Link>
            </div>
            <p className="mt-4 font-mono text-[12px] text-faint">% no account needed to write. nothing to install.</p>
          </div>
          <div className="order-1 xl:order-2">
            <Bloom />
          </div>
        </section>

        {/* Contents, the LaTeX way. */}
        <nav aria-label="on this page" className="border-t border-rule py-10">
          <p className="font-mono text-[13px] text-paper">\tableofcontents</p>
          <ol className="mt-4 flex max-w-[40rem] flex-col">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="group flex items-baseline gap-4 py-1.5">
                  <span className="w-4 shrink-0 font-mono text-[13px] text-faint">{i + 1}</span>
                  <span className="text-[17px] text-paper transition-colors group-hover:text-accent">{s.title}</span>
                  <span aria-hidden="true" className="min-w-6 flex-1 -translate-y-1 border-b border-dotted border-rule-strong" />
                  <span className="font-mono text-[12.5px] text-faint transition-colors group-hover:text-accent">{s.cmd}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section n={1} id="compile" demo={<CompileDemo math={MATH} />}>
          <p className={LEAD}>
            there&apos;s no compile button to hunt for. stop typing for a second and locus typesets the page: real TeX, running in your browser, with
            nothing to install and no queue to wait in. make a mistake and the last good version stays up, with the line that broke and a plain-english
            guess at the fix.
          </p>
          <ReadMore>
            <p>
              locus runs TeX Live&apos;s pdfLaTeX, compiled to WebAssembly, inside your tab. the first compile downloads it, about 17 MB. after that,
              each compile happens on your own computer.
            </p>
            <p>
              your draft saves itself a moment after you stop typing, and <span className="font-mono text-[15px] text-paper">⌘↵</span> (or{" "}
              <span className="font-mono text-[15px] text-paper">ctrl ↵</span>) compiles right away if you don&apos;t feel like waiting the second.
            </p>
          </ReadMore>
        </Section>

        <Section n={2} id="design" demo={<DesignDemo math={MATH} />}>
          <p className={LEAD}>
            fonts, sizes, spacing, margins, paper, page numbers, the color of the page and the color of the type. change any of it in the design panel
            and the whole paper resets itself. the LaTeX you wrote doesn&apos;t change at all.
          </p>
          <div className="mt-8 overflow-x-auto text-[15px] text-paper">
            <div className="hidden xl:block" dangerouslySetInnerHTML={{ __html: COUNT_WIDE }} />
            <div className="xl:hidden" dangerouslySetInnerHTML={{ __html: COUNT_NARROW }} />
          </div>
          <p className="mt-2 font-mono text-[12.5px] leading-6 text-faint">
            % about 50 octillion, from the panel alone. and it&apos;s all LaTeX underneath, so past the panel there&apos;s no limit at all.
          </p>
          <ReadMore>
            <p>
              the count: nine fonts; four choices each for size, line spacing, the gap between paragraphs, and alignment; two papers, two orientations,
              three margins; any of 16,777,216 colors for the page and again for the type; and page numbers off, or on the left, center or right,
              starting from any number TeX can count to.
            </p>
            <p>and if the menus still aren&apos;t enough? anything you can write in a LaTeX preamble, you can have.</p>
          </ReadMore>
        </Section>

        <Section n={3} id="graphs" demo={<GraphDemo />}>
          <p className={LEAD}>
            type a formula, a distribution, a table of measurements, a polar curve, a vector field or a surface, and watch it plot. on screen it draws
            itself in, and the 3D ones turn when you drag them. in your paper it&apos;s a real pgfplots figure, typeset with everything else.
          </p>
          <ReadMore>
            <p>
              it plots functions, data points with a trend line, distributions (normal, t, binomial, and more) with shaded probabilities, histograms,
              box plots, parametric and polar curves, piecewise functions, vector fields, and in 3D, surfaces and curves through space: drag one to the
              angle you like and the pdf is drawn from there. star one graph and it draws itself on your paper&apos;s card
              on discover, too.
            </p>
            <p>
              and when it isn&apos;t a graph: <span className="font-mono text-[15px] text-paper">\images</span> takes your pictures, and the{" "}
              <span className="font-mono text-[15px] text-paper">\chemistry</span> and <span className="font-mono text-[15px] text-paper">\physics</span>{" "}
              tabs (turn them on in <span className="font-mono text-[15px] text-paper">\settings</span>) draw reactions, molecules, free-body diagrams and
              circuits.
            </p>
          </ReadMore>
        </Section>

        <Section n={4} id="publish">
          <p className={LEAD}>publish a paper and it gets a page of its own, then lands on discover, where the right people can find it.</p>
          <ol className="mt-10 grid gap-px border border-rule bg-rule md:grid-cols-3">
            {[
              ["\\publish", "your paper gets its own page and a link to its pdf, and search engines and Google Scholar can read it."],
              ["\\discover", "it shows up in the feed and on the map, and the theorems and equations inside it surface on their own."],
              ["\\build", "people comment, upvote, follow you, and write ideas that build on your paper. you hear about each of them."],
            ].map(([cmd, text], i) => (
              <li key={cmd} className="flex flex-col gap-3 bg-ink p-6">
                <p className="font-mono text-[13px]">
                  <span className="text-faint">0{i + 1}</span> <span className="ml-2 text-accent">{cmd}</span>
                </p>
                <p className="text-[16px] leading-7 text-soft">{text}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section n={5} id="more">
          <p className={LEAD}>the parts of locus that exist because it&apos;s for people who like this stuff. and press \ anywhere: the whole site answers to commands.</p>
          <ul className="mt-10 grid gap-px border border-rule bg-rule sm:grid-cols-2">
            {ROOMS.map(([cmd, href, text]) => (
              <li key={cmd} className="flex flex-col gap-3 bg-ink p-6">
                <p className="font-mono text-[13px]">
                  {href ? (
                    <Link href={href} className="text-accent underline-offset-4 hover:underline">
                      {cmd} →
                    </Link>
                  ) : (
                    <span className="text-accent">{cmd}</span>
                  )}
                </p>
                <p className="text-[16px] leading-7 text-soft">{text}</p>
              </li>
            ))}
          </ul>
        </Section>

        <section id="questions" aria-labelledby="questions-title" className="scroll-mt-6 border-t border-rule py-16 lg:py-24">
          <p className="font-mono text-[13px]">
            <span className="text-faint">6</span> <span className="ml-2 text-accent">\faq</span>
          </p>
          <h2 id="questions-title" className="mt-4 text-[2.5rem] leading-[1.08] md:text-5xl">
            questions.
          </h2>
          <div className="mt-10 max-w-[48rem] border-t border-rule">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} className="group border-b border-rule">
                <summary className="flex cursor-pointer list-none items-baseline gap-4 py-5 text-[19px] text-paper transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="w-3 shrink-0 font-mono text-[14px] text-faint transition-transform group-open:rotate-90">
                    ›
                  </span>
                  {q}
                </summary>
                <p className="pb-6 pl-7 text-[16px] leading-7 text-soft">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="border-t border-rule py-16 lg:py-24">
          <p className="font-mono text-[13px] text-muted">% that&apos;s everything</p>
          <p className="mt-4 text-4xl leading-tight md:text-5xl">write something worth reading.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/create"
              className="border border-accent bg-accent px-5 py-3 font-mono text-[14px] text-ink transition-colors hover:bg-transparent hover:text-accent"
            >
              \create <span aria-hidden="true">→</span> start writing
            </Link>
            <Link href="/" className="border border-rule-strong px-5 py-3 font-mono text-[14px] text-paper transition-colors hover:border-accent hover:text-accent">
              \discover
            </Link>
          </div>
        </section>
      </div>

      <SiteFooter />
    </main>
  );
}
