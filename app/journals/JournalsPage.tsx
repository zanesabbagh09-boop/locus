"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import LogoMark from "@/components/LogoMark";
import CrestMark from "@/components/Crest";
import { ERROR, HINT, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor } from "@/lib/fields";
import { acceptedCounts, foundJournal, listJournals, journalSlug, JOURNAL_LIMITS, type Journal } from "@/lib/social/journals";

// \journals: every journal founded here. A journal is a name, an editor and a run of numbered issues;
// anyone can found one (three at most), and its editor decides what goes in.

function Found({ onFounded }: { onFounded: (j: Journal) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [field, setField] = useState<string>(FIELDS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = async () => {
    setBusy(true);
    setError(null);
    try {
      onFounded(await foundJournal(name, about, field));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The journal couldn't be founded.");
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="group mt-8 flex w-full items-center gap-4 border border-dashed border-rule-strong px-5 py-4 text-left transition-colors hover:border-accent">
        <span className="text-[26px] leading-none text-accent transition-transform group-hover:rotate-90">+</span>
        <span>
          <span className="block text-[19px] text-paper">Found a journal</span>
          <span className={HINT}>% name it, say what it&apos;s for, and you&apos;re its editor. authors submit; you decide.</span>
        </span>
      </button>
    );
  }
  return (
    <div className="locus-box locus-still mt-8 px-5 py-5 sm:px-7">
      <p className="font-mono text-[13px] text-muted">{"\\newjournal"}</p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, JOURNAL_LIMITS.name))}
        autoFocus
        placeholder="The Journal of …"
        aria-label="The journal's name"
        className="mt-3 w-full border-0 border-b border-rule bg-transparent pb-2 text-[30px] leading-tight text-paper outline-none transition-colors placeholder:text-faint focus:border-accent"
      />
      {name.trim().length >= 3 && <p className={`mt-1.5 ${HINT}`}>% it will live at /j/{journalSlug(name)}</p>}
      <textarea
        value={about}
        onChange={(e) => setAbout(e.target.value.slice(0, JOURNAL_LIMITS.about))}
        rows={3}
        placeholder="What it publishes, and what it won't. (optional)"
        aria-label="What the journal is about"
        className="mt-4 w-full resize-y border border-rule bg-transparent px-3.5 py-3 text-[17px] leading-7 text-paper outline-none transition-colors placeholder:text-faint focus:border-accent"
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 font-mono text-[12.5px] text-muted">
          field
          <select value={field} onChange={(e) => setField(e.target.value)} className="border border-rule bg-ink px-2.5 py-1.5 font-mono text-[12.5px] text-paper outline-none focus:border-accent">
            {FIELDS.map((f) => (
              <option key={f} value={f}>
                {f.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={found} disabled={busy || name.trim().length < 3} className={`ml-auto ${PRIMARY}`}>
          {busy ? "founding…" : "found it"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={SMALL}>
          cancel
        </button>
      </div>
      {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
    </div>
  );
}

export default function JournalsPage() {
  const router = useRouter();
  const [journals, setJournals] = useState<Journal[] | null | undefined>(undefined); // undefined: loading. null: not set up yet
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [me, setMe] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => !cancelled && setMe(data.session?.user.id ?? null))
      .catch(() => {});
    (async () => {
      const list = await listJournals();
      const accepted = list?.length ? await acceptedCounts() : {};
      if (cancelled) return;
      setCounts(accepted);
      setJournals(list);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);
  const mine = (journals ?? []).filter((j) => j.editorId === me).length;

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="journals" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">{"\\journals"}</p>
        <h1 className="mt-5 text-6xl leading-none md:text-8xl">Journals.</h1>
        <p className="mt-6 max-w-xl text-[19px] leading-8 text-soft">
          A journal here is a name, an editor, and a run of numbered issues. Anyone can found one. Authors submit papers they&apos;ve published; the editor decides what goes in.
        </p>
        <ol className="mt-7 grid max-w-2xl gap-px border border-rule bg-rule sm:grid-cols-3">
          {[
            ["found", "Name a journal and say what it's for. You're its editor."],
            ["submit", "Authors send it papers they've already published here."],
            ["issue", "The editor accepts papers into the current issue, then opens the next."],
          ].map(([step, text], i) => (
            <li key={step} className="bg-ink px-4 py-3">
              <p className="font-mono text-[12.5px] text-paper">
                <span className="text-faint">{i + 1}.</span> {step}
              </p>
              <p className="mt-1 text-[14px] leading-5 text-soft">{text}</p>
            </li>
          ))}
        </ol>

        {journals && me && mine < JOURNAL_LIMITS.perEditor && <Found onFounded={(j) => router.push(`/j/${j.slug}`)} />}
        {journals && me && mine >= JOURNAL_LIMITS.perEditor && <p className={`mt-8 ${HINT}`}>% you edit {mine} journals: that&apos;s as many as one editor can run.</p>}
        {journals && !me && (
          <p className={`mt-8 ${HINT}`}>
            %{" "}
            <Link href="/sign-in" className="text-accent underline-offset-4 hover:underline">
              sign in
            </Link>{" "}
            to found one.
          </p>
        )}

        {journals === undefined && !failed && (
          <div className="mt-12 flex items-center gap-3">
            <LogoMark size={22} className="animate-[spin_5s_linear_infinite] text-accent" />
            <p className={HINT}>% fetching the journals…</p>
          </div>
        )}
        {failed && <p className="mt-12 border-l-2 border-[#dc322f] py-1 pl-5 text-[17px] text-soft">The journals couldn&apos;t be loaded. Try again in a moment.</p>}
        {journals !== undefined && !failed && (journals ?? []).length === 0 && (
          <div className="mt-12 border-l-2 border-rule-strong py-1 pl-5">
            <p className="text-[19px] text-soft">No journals yet.</p>
            <p className={`mt-1 ${HINT}`}>% the first one founded is the oldest journal on locus, for good.</p>
          </div>
        )}

        <ul className="mt-10 grid gap-5 md:grid-cols-2">
          {(journals ?? []).map((j) => (
            <li key={j.id}>
              <Link href={`/j/${j.slug}`} className="locus-box locus-rise flex h-full gap-4 px-5 py-5" style={{ "--field": fieldColor(j.field) } as CSSProperties}>
                <CrestMark seed={j.id} size={56} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[25px] leading-[1.15] text-paper">{j.name}</span>
                  <span className="mt-1.5 block font-mono text-[12px] text-faint">
                    <span style={{ color: fieldColor(j.field) }}>{j.field.toLowerCase()}</span> · edited by {j.editorName} · no. {j.currentIssue} · {counts[j.id] ?? 0} {counts[j.id] === 1 ? "paper" : "papers"}
                  </span>
                  {j.about && <span className="mt-2 line-clamp-2 block text-[15.5px] leading-6 text-soft">{j.about}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <SiteFooter />
    </main>
  );
}
