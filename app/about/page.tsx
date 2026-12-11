import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CompileDemo from "@/components/about/CompileDemo";
import DesignDemo from "@/components/about/DesignDemo";
import GraphDemo from "@/components/about/GraphDemo";
import Bloom from "@/components/about/Bloom";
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
  ["\\locus", "/locus", "the locus of everything: every paper, theorem, idea and person on the site as one map, drawn as a single plant of light. switch to the garden to see everyone's own plant, planted in rows."],
  ["\\thebook", "/book", "every theorem published here that a reader has upvoted, a chapter for each field. a result others build on earns its author's name."],
  ["\\problems", "/problems", "things people can state but can't settle. each gets a number and keeps it, and a paper that settles one goes on it."],
  ["\\replay", null, "any paper can be played back: its source types itself on the left while the page typesets on the right. the button is on every paper."],
  ["\\margin", null, "the margins of a paper are open. press a page's right edge to leave a note there, up to 140 characters (fermat's margin was too narrow too)."],
  ["\\card", null, "every theorem has a card of its own, with a link and a picture, so a result can travel without the whole paper."],
  ["\\scriptorium", null, "focus mode in the editor has a candle. light it and write until it burns down; your profile counts the sittings."],
  ["\\crest", null, "everyone gets a crest and a prime number, both drawn from their account. the crest seals your papers and your notes, and nobody else has yours."],
  ["\\journals", "/journals", "anyone can found a journal and sit as its editor. authors submit published papers, and the editor accepts them into numbered issues."],
  ["\\referee", null, "any reader can referee a paper in a signed report that sums it up, sets out its concerns and gives a verdict. the author replies under it."],
  ["\\proofmap", null, "every paper shows a map of its own results: which lemma each theorem leans on, drawn from the paper's source."],
  ["\\present", null, "any paper can be given as a talk, full screen and half a page at a time, with the arrow keys to move on, a clock and a laser pointer."],
  ["\\cite", null, "papers here cite each other. import a result from another paper into yours with its citation, and that paper lists yours under cited by."],
  ["\\honors", null, "what you've earned, recorded the way an academy would, each honor with a certificate of its own. the first is for publishing a paper."],
  ["\\number", null, "papers are numbered in the order they were published, like a journal's. the number is in the masthead and in the citation."],
  ["\\tour", "/locus?tour=1", "a walk round the map of everything, from root to petal, stopping at what stands out. the map can also draw the path between any two things, or make a poster of the view."],
  ["\\lineage", null, "every paper has a family tree: what it stands on above it, what grew from it below."],
  ["\\field", "/f/mathematics", "each field has a page of its own: the papers and ideas in it, and who writes them."],
  ["\\gazette", "/gazette", "one week on locus as an issue of a paper, set like the front of an old journal. the site writes it, and every past week has its own."],
  ["\\lists", "/lists", "reading lists: papers in the order they should be read, each with a line on why. on the map, a list is a vine from paper to paper."],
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
    a: "a place to write research in LaTeX and watch it typeset as you go, then publish it where people can read it and build on it.",
  },
  {
    q: "do i need to install anything?",
    a: "no. the TeX engine (TeX Live's pdfLaTeX, compiled to WebAssembly) runs in your browser. the first compile downloads it, about 17 MB, and every compile after that is quick.",
  },
  {
    q: "do i need an account?",
    a: "not to write. without one, your documents stay in your own browser and never reach locus's servers. sign in with Google, or with a code sent to your email, when you want to publish or join the discussion.",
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
        <Link href="/privacy" className={`font-mono text-[0.9em] text-accent underline underline-offset-4 ${FOCUS}`}>
          \privacy
        </Link>
        .
      </>
    ),
  },
  {
    q: "how will people find my work?",
    a: "on discover, the feed of everything published, which anyone can search and narrow to a field, and on \\locus, the map of all of it. each paper also gets a page of its own, with the tags search engines and Google Scholar read, so people can find it from outside locus too.",
  },
  {
    q: "who is locus for?",
    a: "anyone with something worth writing down properly, in a school or a university or on their own.",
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
    <main className={`min-h-screen bg-ink text-paper ${ebGaramond.variable} ${firaSans.variable}`}>
      <SiteHeader active="about" />

      <div className="mx-auto max-w-[1400px] px-6 lg:px-12 xl:px-16">
        {/* The opening: what locus is, beside a locus that blooms. */}
        <section className="grid items-center gap-x-12 gap-y-8 pb-20 pt-12 lg:pb-28 lg:pt-20 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
          <h1 className="max-w-[15ch] text-balance text-[3.25rem] leading-[1.02] sm:text-6xl lg:text-[5rem] 2xl:text-[6rem]">every idea starts as a point.</h1>
          <p className="mt-9 max-w-[52ch] text-[20px] leading-[1.7] text-soft md:text-[23px]">
            locus is where you write it out properly. your LaTeX typesets while you write, every page can be designed the way you want it, and graphs draw
            themselves. when it&apos;s ready, publish it here, where people can find it and build on it.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href="/create" className={PRIMARY}>
              \create a document
            </Link>
            <Link href="/" className={SECONDARY}>
              \discover
            </Link>
          </div>
          <p className="mt-5 font-mono text-[13px] text-muted">% you don&apos;t need an account to write, and there&apos;s nothing to install.</p>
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
            there&apos;s no compile button to hunt for. stop typing for a second and locus typesets the page with TeX, running in your browser, so there&apos;s
            nothing to install and no queue to wait in. if you make a mistake, the last good version stays up, with the line that broke and a plain-english guess
            at the fix.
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
            fonts, sizes, spacing, margins, paper, page numbers, the color of the page and the color of the type. change any of it in the design panel and the
            whole paper resets itself, while the LaTeX you wrote stays exactly as it was.
          </p>
          <div className="mt-10 overflow-x-auto text-[17px] text-paper">
            <div className="hidden xl:block" dangerouslySetInnerHTML={{ __html: COUNT_WIDE }} />
            <div className="xl:hidden" dangerouslySetInnerHTML={{ __html: COUNT_NARROW }} />
          </div>
          <p className="mt-3 font-mono text-[13px] leading-6 text-muted">
            % about 50 octillion from the panel alone, and since it&apos;s all LaTeX underneath, there&apos;s no limit past the panel.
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
            type a formula, a distribution, a table of measurements, a polar curve, a vector field or a surface, and watch it plot. on screen it draws itself
            in, and you can turn the 3D ones by dragging them. in your paper it&apos;s a pgfplots figure, typeset with everything else.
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
            publishing gives your paper a page of its own and a link to its pdf, which search engines and Google Scholar can read. it lands in the feed on
            discover and on the map, and the theorems and equations inside it surface on their own. from there people can comment on it, upvote it, follow
            you and write ideas that build on it, and you hear about each one.
          </p>
        </Section>

        <Section id="more">
          <p className={LEAD}>
            the parts of locus that exist because it&apos;s for people who like this stuff. press <span className={CMD}>\</span> anywhere and the whole site answers
            to commands.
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

      <SiteFooter />
    </main>
  );
}
