import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import Reveal from "@/components/Reveal";
import DotFrame from "@/components/dots/DotFrame";
import DotCount from "@/components/dots/DotCount";
import DotSpark from "@/components/dots/DotSpark";
import DotTimeline from "@/components/dots/DotTimeline";
import DotGlyph, { GlyphKey } from "@/components/dots/DotGlyph";
import ArcList from "@/components/dots/ArcList";
import DotRose from "@/components/dots/DotRose";
import DotShelf from "@/components/dots/DotShelf";
import DotPath from "@/components/dots/DotPath";
import { glyphOf } from "@/lib/dots/glyph";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import KitField from "./KitField";

// /dev/kit, in development only: the whole system on one page, to review it apart from any real page. The type
// scale, the three kinds of button and link, the filter row, and every part of the dot kit. It follows the theme:
// press the square sun or moon in the bar to see the other one. Everything on it is a sample.
export const metadata: Metadata = { title: "the kit", robots: { index: false } };

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 30);
const SAMPLE_TEX = String.raw`\begin{document}\maketitle\begin{abstract}a\end{abstract}
\section{Introduction} As in \cite{a,b} and \cite{c}. \[ x \] \begin{figure}\includegraphics{f}\end{figure}
\section{Preliminaries} \begin{definition}d\end{definition} \begin{lemma}l\end{lemma} $$y$$ \cite{d}
\section{Main result} \begin{theorem}t\end{theorem} \begin{equation}e\end{equation} \begin{align}a\end{align} \begin{corollary}c\end{corollary} \cite{e,f,g}
\section{Proof} \begin{lemma}l\end{lemma} \[a\] \[b\] \[c\] \begin{lemma}l\end{lemma} \[d\] \begin{tikzpicture}\end{tikzpicture} \[e\] \cite{h}
\section{Open questions} \begin{conjecture}c\end{conjecture} \cite{i,j}
\end{document}`;

function Part({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <Reveal as="section" className="locus-hair py-14">
      <p className="locus-eyebrow">{name}</p>
      <div className="mt-6">{children}</div>
    </Reveal>
  );
}

export default function Kit() {
  if (process.env.NODE_ENV === "production") notFound();
  const glyph = glyphOf(SAMPLE_TEX, 12);
  // a paper far longer than most: what the caps do
  const long = { pages: 214, rows: Array.from({ length: 30 }, (_, r) => ({ title: `Section ${r + 1}, with a name that runs on and on`, marks: "ecetcefcet".repeat(1 + ((r * 7) % 13)).slice(0, 160) })) };
  const rows = FIELDS.map((f) => ({ key: f, label: f.toLowerCase(), color: fieldMark(f), text: fieldColor(f) }));
  const items = [0.4, 1.2, 2.5, 2.9, 3.1, 5, 6.4, 7.7, 8.2, 9.5, 10.1, 11.6, 12.2, 12.4, 13.5].map((d, i) => ({ id: `t${i}`, row: FIELDS[(i * 3) % 5], at: T0 + d * DAY, title: `sample paper ${i + 1}`, href: "/dev/kit" }));
  const ticks = [0, 7, 14].map((d) => ({ at: T0 + d * DAY, label: new Date(T0 + d * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).toLowerCase() }));
  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader />
      <div className="locus-wrap pb-24 pt-10">
        <p className="locus-eyebrow">dev only · everything here is a sample</p>
        <h1 className="locus-hero mt-4">
          the
          <br />
          dot
          <br />
          kit
        </h1>

        <Part name="type">
          <p className="locus-statement">
            every idea starts as a <span className="locus-gradient">point.</span>
          </p>
          <p className="locus-eyebrow mt-3">statement · 8vw · one gradient word a page</p>
          <h2 className="locus-head mt-12">a section headline</h2>
          <p className="locus-eyebrow mt-3">head · 40 to 64px</p>
          <h3 className="locus-title mt-10">On the spectral gap of random lifts</h3>
          <p className="locus-eyebrow mt-3">title · 28 to 44px</p>
          <p className="locus-copy locus-narrow mt-10">body copy is the same face at 400, 16 to 17px on a 1.45 line, and never wider than 60 characters (45 in a statement section).</p>
          <p className="locus-meta mt-6" style={{ color: fieldColor("Mathematics") }}>
            [1] \paper ● mathematics · dec 12
          </p>
          <p className="locus-meta mt-1 text-muted">% a comment, in the mono face</p>
        </Part>

        <Part name="buttons and links">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className="locus-control">
              \outlined
            </button>
            <button type="button" className="locus-control locus-primary">
              \solid
            </button>
            <button type="button" className="locus-control" disabled>
              \off
            </button>
            <Link href="/dev/kit" className="locus-arrow font-mono text-[13px]">
              \create <span className="locus-arr">→</span>
            </Link>
          </div>
          <div className="locus-hair mt-10 flex items-center justify-between py-5">
            <span className="locus-eyebrow">a hairline row</span>
            <Link href="/dev/kit" className="locus-arrow locus-title">
              next: the garden <span className="locus-arr">→</span>
            </Link>
          </div>
        </Part>

        <Part name="field">
          <KitField />
        </Part>

        <Part name="dot timeline">
          <div className="max-w-[760px]">
            <DotFrame caption="papers by field · the last 14 days (sample)" word="week" line="one dot for each paper, in its field's row.">
              <DotTimeline rows={rows} items={items} from={T0} to={T0 + 14 * DAY} ticks={ticks} label="Sample papers by field over fourteen days" />
            </DotFrame>
          </div>
        </Part>

        <Part name="dot glyph">
          <div className="grid gap-10 md:grid-cols-[320px_1fr]">
            <DotFrame caption="12 pp · 5 sections">
              <DotGlyph glyph={glyph} color={fieldColor("Mathematics")} label="The shape of a sample paper" />
              <GlyphKey glyph={glyph} color={fieldColor("Mathematics")} className="mt-3" />
            </DotFrame>
            <DotFrame caption="large, on the paper's page">
              <DotGlyph glyph={glyph} color={fieldColor("Physics")} label="The shape of a sample paper, large" large />
              <GlyphKey glyph={glyph} color={fieldColor("Physics")} className="mt-3" />
            </DotFrame>
          </div>
        </Part>

        <Part name="dot glyph, a long paper: 30 sections and 2,000 marks, of which 24 rows are drawn and the rest of a row is counted">
          <div className="grid gap-10 md:grid-cols-[320px_1fr]">
            <DotFrame caption="in a feed row">
              <DotGlyph glyph={long} color={fieldMark("Computer Science")} label="The shape of a long sample paper" />
            </DotFrame>
            <DotFrame caption="large: the paper's map">
              <DotGlyph glyph={long} color={fieldMark("Computer Science")} label="The shape of a long sample paper, large" large />
              <GlyphKey glyph={long} color={fieldMark("Computer Science")} className="mt-3" />
            </DotFrame>
          </div>
        </Part>

        <Part name="dot rose: a locus is every point that satisfies a rule (/about)">
          <div className="max-w-[560px]">
            <DotFrame caption="a locus · 240 points">
              <DotRose />
            </DotFrame>
          </div>
        </Part>

        <Part name="dot shelf: papers as books, filled when published, rings while they're drafts (\\write)">
          <DotFrame caption="the shelf (sample)">
            <DotShelf
              label="Sample documents as books"
              books={FIELDS.flatMap((f, i) =>
                [0, 1, 2].map((k) => ({
                  id: `${f}-${k}`,
                  title: `a ${f.toLowerCase()} paper`,
                  glyph: { rows: long.rows.slice(i + k, i + k + 2 + ((i * 3 + k * 5) % 10)).map((row, r) => ({ ...row, marks: row.marks.slice(r * 3, r * 3 + ((r + i + k) % 5)) })), pages: null },
                  color: fieldMark(f),
                  draft: (i + k) % 3 === 0,
                })),
              )}
            />
          </DotFrame>
        </Part>

        <Part name="dot path: a reading order, a dot a step (\\lists)">
          <div className="grid gap-6">
            <DotPath label="A list of five papers" steps={FIELDS.slice(0, 5).map((f) => ({ id: f, color: fieldMark(f) }))} />
            <DotPath label="A list of forty papers, fourteen drawn" total={40} steps={Array.from({ length: 14 }, (_, i) => ({ id: String(i), color: i % 5 === 4 ? null : fieldMark(FIELDS[(i * 3) % FIELDS.length]) }))} />
            <DotPath label="An empty list" steps={[]} />
          </div>
        </Part>

        <Part name="dot count and dot spark">
          <div className="grid grid-cols-2 gap-x-10 gap-y-10 md:grid-cols-4">
            {[
              { n: 0, label: "upvote" },
              { n: 7, label: "upvote" },
              { n: 34, label: "read" },
              { n: 412, label: "view" },
            ].map((c) => (
              <div key={c.n}>
                <p className="locus-eyebrow mb-3">
                  {c.n} {c.label}s
                </p>
                <DotCount n={c.n} label={c.label} color={c.n === 7 ? "var(--vote-up)" : undefined} />
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap items-end gap-10">
            <div>
              <p className="locus-eyebrow mb-3">opened, 14 days</p>
              <DotSpark values={[1, 0, 2, 3, 2, 5, 4, 6, 3, 7, 8, 6, 9, 12]} label="Opened, last 14 days: 1 rising to 12" />
            </div>
            <div>
              <p className="locus-eyebrow mb-3">a quiet fortnight</p>
              <DotSpark values={[0, 0, 1, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0]} label="Opened, last 14 days: mostly none" width={200} />
            </div>
          </div>
        </Part>

        <Part name="arc list">
          <ArcList
            label="What a sample paper cites, and what built on it"
            entries={[
              { id: "a", date: "mar 2026", title: "A note on prime gaps", href: "/dev/kit", note: "cited" },
              { id: "b", date: "jun 2026", title: "Bounds for random graphs", href: "/dev/kit", note: "cited" },
              { id: "c", date: "sep 2026", title: "On the spectral gap of random lifts", note: "this paper", color: fieldMark("Mathematics") },
              { id: "d", date: "nov 2026", title: "is the constant optimal?", href: "/dev/kit", note: "idea" },
              { id: "e", date: "dec 2026", title: "Small cases of the lift conjecture", href: "/dev/kit", note: "builds on it" },
            ]}
            arcs={[
              { from: "a", to: "c" },
              { from: "b", to: "c" },
              { from: "c", to: "d" },
              { from: "c", to: "e" },
            ]}
          />
        </Part>
      </div>
    </main>
  );
}
