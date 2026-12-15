"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import KindMark from "@/components/KindMark";
import { ERROR } from "@/components/panelUi";
import DotCount from "@/components/dots/DotCount";
import { MARK_NAME, glyphOf, type Mark } from "@/lib/dots/glyph";
import { documentStore } from "@/lib/documents";
import { myPublicName } from "@/lib/publications";
import { TEMPLATES, TEMPLATE_KINDS, documentFromTemplate, kindOf, type Template, type TemplateKind } from "@/lib/templates";
import Rose from "@/components/Rose";

// Templates: whole papers to start from. Each one shows its first page as it's really typeset, in a thin frame, and
// under it what it starts you with, counted from the template's own LaTeX: a dot a section, then its statements,
// equations, figures and citations. "use this" makes a new document from it in your library and opens it
// in the editor, where it compiles as it stands. (\create still opens a blank document at once.) Two kinds, papers
// and coursework, each told by its name and its shape (components/KindMark.tsx). The list is fixed and short.

function TemplateBox({ t, busy, onUse }: { t: Template; busy: string | null; onUse: () => void }) {
  const kind = kindOf(t);
  // what's in it, read from its LaTeX (the same reading a paper's glyph is drawn from)
  const { sections, inside } = useMemo(() => {
    const rows = glyphOf(t.source).rows;
    const marks = rows.map((row) => row.marks).join("");
    const inside = (Object.keys(MARK_NAME) as Mark[]).map((m) => [marks.split(m).length - 1, MARK_NAME[m]] as const).filter(([n]) => n > 0);
    return { sections: rows.filter((row) => row.title).length, inside };
  }, [t.source]);
  return (
    <article className="group flex flex-col">
      {/* the first page, on the editor's dark desk: the top of it, large enough to read the headings */}
      <button type="button" onClick={onUse} disabled={busy !== null} aria-label={`Use the ${t.name} template`} className="locus-frame locus-desk relative flex h-[300px] items-center justify-center overflow-hidden px-6 py-5">
        <span className="locus-frame-cap locus-eyebrow flex items-center gap-2">
          <KindMark kind={kind} size={7} className="text-muted!" />
          {kind}
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small picture of a page, already the right size */}
        <img
          src={`/templates/${t.id}.png`}
          alt={`The first page of the ${t.name} template`}
          width={t.landscape ? 880 : 680}
          height={t.landscape ? 680 : 880}
          loading="lazy"
          className={`${t.landscape ? "mt-6 w-full max-w-[360px]" : "mt-9 h-auto w-full max-w-[330px] self-start"} bg-white shadow-[0_0_0_1px_var(--color-rule)] transition-transform duration-300 group-hover:-translate-y-1.5 motion-reduce:transition-none`}
        />
      </button>
      <div className="flex flex-1 flex-col pt-4">
        <h2 className="locus-title">{t.name}</h2>
        <p className="mt-2 text-[16px] leading-[1.5] text-soft">{t.what}</p>
        <p className="locus-meta mt-2 text-muted">% for {t.goodFor}</p>
        {/* what it starts you with: a dot a section, and what's in them */}
        {sections > 0 && (
          <p className="locus-meta mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            <DotCount n={sections} label="section" max={16} cols={16} dot={5} gap={3} />
            <span>
              {sections} {sections === 1 ? "section" : "sections"}
              {inside.map(([n, name]) => ` · ${n} ${name}${n === 1 ? "" : "s"}`).join("")}
            </span>
          </p>
        )}
        <div className="mt-auto pt-4">
          <button type="button" onClick={onUse} disabled={busy !== null} className="locus-control">
            {busy === t.id ? <><Rose label={null} /> opening</> : "use this"}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function TemplatesPage() {
  const router = useRouter();
  const [kind, setKind] = useState<TemplateKind | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // the template being made into a document
  const [problem, setProblem] = useState("");
  const [author, setAuthor] = useState<string | undefined>(undefined); // your public name, if you're signed in and have one

  useEffect(() => {
    myPublicName()
      .then((me) => setAuthor(me || undefined))
      .catch(() => {});
  }, []);

  async function use(t: Template) {
    if (busy) return;
    setBusy(t.id);
    setProblem("");
    try {
      const doc = documentFromTemplate(t, author);
      await documentStore.save(doc);
      router.push(`/documents/${doc.id}`);
    } catch {
      setProblem("That couldn't be added to your library. Try again in a moment.");
      setBusy(null);
    }
  }

  const shown = kind ? TEMPLATES.filter((t) => kindOf(t) === kind) : TEMPLATES;

  return (
    <>
      <SiteHeader active="templates" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\templates"}</span> · {TEMPLATES.length} to start from
          </p>
          <h1 className="locus-head mt-4">start from something.</h1>
          <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
            % or a blank page.
            <Link href="/create" className="locus-arrow text-paper">
              {"\\create"} <span className="locus-arr">→</span>
            </Link>
          </p>

          {/* one kind, or all of them */}
          <div className="sticky top-[var(--bar-h)] z-20 mt-10 border-y border-rule bg-ink">
            <div className="locus-filter" role="group" aria-label="Which kind">
              <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)}>
                all <span className="tabular-nums text-muted">{TEMPLATES.length}</span>
              </button>
              {TEMPLATE_KINDS.map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>
                  <KindMark kind={k} size={8} className="text-current!" />
                  {k} <span className="tabular-nums text-muted">{TEMPLATES.filter((t) => kindOf(t) === k).length}</span>
                </button>
              ))}
            </div>
          </div>

          {problem && (
            <p role="alert" className={`mt-5 ${ERROR}`}>
              {problem}
            </p>
          )}

          <div className="mt-10 grid items-stretch gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((t) => (
              <TemplateBox key={t.id} t={t} busy={busy} onUse={() => use(t)} />
            ))}
          </div>

          <p className="locus-meta mt-14 border-t border-rule pt-6 text-muted">
            % the title, your name and the abstract are filled in from the panel beside the editor.
            <br />% fonts, spacing, margins and paper come from \design: each template sets the ones it&apos;s meant to be read in.
          </p>
        </section>
      </main>
    </>
  );
}
