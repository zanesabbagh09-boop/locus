"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import KindMark, { KIND_COLOR } from "@/components/KindMark";
import { ERROR, HINT } from "@/components/panelUi";
import { documentStore } from "@/lib/documents";
import { getMyProfile } from "@/lib/profile/avatar";
import { TEMPLATES, TEMPLATE_KINDS, documentFromTemplate, kindOf, type Template, type TemplateKind } from "@/lib/templates";

// Templates: whole papers to start from. Each box shows the first page as it's really typeset; "use this"
// makes a new document from it in your library and opens it in the editor, where it compiles as it stands.
// (\create still opens a blank document at once.) Two kinds, papers and coursework, each told by its name, its
// shape and its color (components/KindMark.tsx).
const TAB = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";

function TemplateBox({ t, busy, onUse }: { t: Template; busy: string | null; onUse: () => void }) {
  const kind = kindOf(t);
  return (
    <article
      className="locus-box locus-rise group flex flex-col"
      style={{ "--field": KIND_COLOR[kind] } as CSSProperties}
    >
      {/* the first page, on the editor's dark desk: the top of it, large enough to read the headings */}
      <button type="button" onClick={onUse} disabled={busy !== null} aria-label={`Use the ${t.name} template`} className="locus-desk flex h-[300px] items-center justify-center overflow-hidden border-b border-rule px-6 py-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small picture of a page, already the right size */}
        <img
          src={`/templates/${t.id}.png`}
          alt={`The first page of the ${t.name} template`}
          width={t.landscape ? 880 : 680}
          height={t.landscape ? 680 : 880}
          loading="lazy"
          className={`${t.landscape ? "w-full max-w-[360px]" : "h-auto w-full max-w-[330px] self-start"} bg-white shadow-[0_10px_40px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:-translate-y-1.5`}
        />
      </button>
      <div className="flex flex-1 flex-col px-5 pb-4 pt-4">
        <p className="flex items-center gap-2 font-mono text-[12.5px]" style={{ color: KIND_COLOR[kind] }}>
          <KindMark kind={kind} />
          {kind}
        </p>
        <h2 className="mt-2 text-[26px] leading-tight text-paper">{t.name}</h2>
        <p className="mt-2 text-[15.5px] leading-7 text-soft">{t.what}</p>
        <p className={`mt-2 ${HINT}`}>% for {t.goodFor}</p>
        <div className="mt-auto pt-4">
          <button type="button" onClick={onUse} disabled={busy !== null} className="font-mono text-[13px] text-accent underline-offset-4 hover:underline disabled:opacity-50">
            {busy === t.id ? "opening…" : "use this →"}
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
    getMyProfile()
      .then((me) => setAuthor(me?.name.trim() || undefined))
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
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="templates" />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title */}
        <div>
          <div className="min-w-0">
            <p className="font-mono text-[13px] text-muted">\templates</p>
            <h1 className="mt-5 text-5xl leading-none md:text-7xl">start from something.</h1>
            <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">
              Whole papers, already set up: pick one, and it opens in the editor with everything in place to write over. Each one compiles as it stands.
            </p>
            <p className={`mt-4 ${HINT}`}>
              % want an empty page instead?{" "}
              <Link href="/create" className="text-accent underline-offset-4 hover:underline">
                \create
              </Link>{" "}
              opens a blank document.
            </p>
          </div>
        </div>

        {/* one kind, or all of them */}
        <div className="sticky top-0 z-20 mt-10 flex items-center gap-5 overflow-x-auto border-y border-rule bg-ink/95 py-3.5 backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)} className={`${TAB} ${kind === null ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
            all <span className="font-mono text-[13px] font-normal text-muted">{TEMPLATES.length}</span>
          </button>
          {TEMPLATE_KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)} className={`${TAB} flex items-center gap-2 ${kind === k ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
              <KindMark kind={k} />
              {k} <span className="font-mono text-[13px] font-normal text-muted">{TEMPLATES.filter((t) => kindOf(t) === k).length}</span>
            </button>
          ))}
        </div>

        {problem && (
          <p role="alert" className={`mt-5 ${ERROR}`}>
            {problem}
          </p>
        )}

        <div className="mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t) => (
            <TemplateBox key={t.id} t={t} busy={busy} onUse={() => use(t)} />
          ))}
        </div>

        <p className={`mt-8 ${HINT}`}>
          % the title, your name and the abstract are filled in from the panel beside the editor.
          <br />% fonts, spacing, margins and paper come from \design: each template sets the ones it&apos;s meant to be read in.
        </p>
      </section>
      <SiteFooter />
    </main>
  );
}
