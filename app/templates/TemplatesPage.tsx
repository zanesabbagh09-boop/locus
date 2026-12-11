"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { StepFlower } from "@/components/Petals";
import { ERROR, HINT } from "@/components/panelUi";
import { documentStore } from "@/lib/documents";
import { getMyProfile } from "@/lib/profile/avatar";
import { TEMPLATES, TEMPLATE_GROUPS, documentFromTemplate, type Template, type TemplateGroup } from "@/lib/templates";
import { useTones } from "@/lib/useTheme";

// Templates: whole papers to start from. Each box shows the first page as it's really typeset; "use this"
// makes a new document from it in your library and opens it in the editor, where it compiles as it stands.
// Beside the title a flower with a petal for each template, colored by kind: point at a template and its
// petal opens. (\create still opens a blank document at once.)

// Groups are told apart by name, with a step of gold for the flower and the dots: the field hues are for fields only.
const GROUP_COLOR: Record<TemplateGroup, string> = { papers: "#ffc53d", coursework: "#c9a227", writing: "#f4d58d" };
const TAB = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";

function TemplateBox({ t, busy, onUse, onPoint }: { t: Template; busy: string | null; onUse: () => void; onPoint: (on: boolean) => void }) {
  const { ink, text } = useTones(); // (the golds are night's: by day, deeper)
  return (
    <article
      className="locus-box locus-rise group flex flex-col"
      style={{ "--field": ink(GROUP_COLOR[t.group]) } as CSSProperties}
      onPointerEnter={() => onPoint(true)}
      onPointerLeave={() => onPoint(false)}
      onFocus={() => onPoint(true)}
      onBlur={() => onPoint(false)}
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
        <p className="font-mono text-[12.5px] text-muted">
          \template<span className="text-muted">[</span>
          <span style={{ color: text(GROUP_COLOR[t.group]) }}>{t.group}</span>
          <span className="text-muted">]</span>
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
  const tones = useTones();
  const router = useRouter();
  const [group, setGroup] = useState<TemplateGroup | null>(null);
  const [pointed, setPointed] = useState<string | null>(null); // the template under the pointer: its petal opens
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

  const shown = group ? TEMPLATES.filter((t) => t.group === group) : TEMPLATES;
  const lit = TEMPLATES.find((t) => t.id === pointed);

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="templates" />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title, and the templates as a flower */}
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px]">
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
          <figure className="flex flex-col items-center">
            <StepFlower
              steps={TEMPLATES.map((t) => ({ key: t.id, done: pointed === t.id || (pointed === null && (group === null || t.group === group)), color: GROUP_COLOR[t.group] }))}
              size={230}
              title={`A flower with ${TEMPLATES.length} petals, one for each template`}
            />
            <figcaption className={`mt-3 h-10 text-center ${HINT}`}>
              {lit ? (
                <>
                  <span className="block text-[13px] text-paper">{lit.name}</span>
                  {lit.group}
                </>
              ) : (
                <>
                  % a petal for each template.
                  <br />
                  point at one to see which.
                </>
              )}
            </figcaption>
          </figure>
        </div>

        {/* one kind, or all of them */}
        <div className="sticky top-0 z-20 mt-10 flex items-center gap-5 overflow-x-auto border-y border-rule bg-ink/95 py-3.5 backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)} className={`${TAB} ${group === null ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
            all <span className="font-mono text-[13px] font-normal text-muted">{TEMPLATES.length}</span>
          </button>
          {TEMPLATE_GROUPS.map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)} className={`${TAB} flex items-center gap-2 ${group === g ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: tones.ink(GROUP_COLOR[g]) }} />
              {g} <span className="font-mono text-[13px] font-normal text-muted">{TEMPLATES.filter((t) => t.group === g).length}</span>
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
            <TemplateBox key={t.id} t={t} busy={busy} onUse={() => use(t)} onPoint={(on) => setPointed((now) => (on ? t.id : now === t.id ? null : now))} />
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
