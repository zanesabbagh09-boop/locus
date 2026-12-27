"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { ListBar } from "@/components/calm/ListRow";
import { ERROR } from "@/components/panelUi";
import { documentStore } from "@/lib/documents";
import { myPublicName } from "@/lib/profile/name";
import { TEMPLATES, TEMPLATE_KINDS, documentFromTemplate, kindOf, type Template, type TemplateKind } from "@/lib/templates";
import Rose from "@/components/Rose";

// Templates: whole papers to start from. Each one shows its first page as it's typeset, its name and what it's good for.
// "use this" makes a new document from it in your library and opens it in the editor, where it compiles as it stands.
// (\create still opens a blank document at once.) Two kinds, papers and coursework. The list is fixed and short.

function TemplateBox({ t, busy, onUse }: { t: Template; busy: string | null; onUse: () => void }) {
  const kind = kindOf(t);
  return (
    <article className="flex flex-col">
      {/* the first page, on the editor's dark desk: the top of it, large enough to read the headings */}
      <button type="button" onClick={onUse} disabled={busy !== null} aria-label={`${kind}: use the ${t.name} template`} className="relative flex h-[300px] items-start justify-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small picture of a page, already the right size */}
        <img
          src={`/templates/${t.id}.png`}
          alt="" // (the button says what it is)
          width={t.landscape ? 880 : 680}
          height={t.landscape ? 680 : 880}
          loading="lazy"
          className={`${t.landscape ? "w-full" : "h-auto w-full"} bg-white border border-rule`}
        />
      </button>
      <div className="flex flex-1 flex-col pt-4">
        <h2 className="locus-title">{t.name}</h2>
        <p className="locus-meta mt-2 text-muted">for {t.goodFor}</p>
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
      <main className="calm-page calm-wide flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className="locus-head">start from something.</h1>
          <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted">
            % or a blank page
            <Link href="/create" className="locus-link text-paper font-mono">
              {"\\create"}
            </Link>
          </p>

          {/* one kind, or all of them */}
          <div className="mt-6">
            <ListBar label="Which kind" chosen={kind ?? "all"} onPick={(k) => setKind(TEMPLATE_KINDS.find((x) => x === k) ?? null)} tabs={[{ key: "all", name: "all", count: TEMPLATES.length }, ...TEMPLATE_KINDS.map((k) => ({ key: k, name: k, count: TEMPLATES.filter((t) => kindOf(t) === k).length }))]} />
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
        </section>
      </main>
    </>
  );
}
