"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Feed, { type FeedPost } from "@/components/Feed";
import MathText from "@/components/MathText";
import { StepFlower } from "@/components/Petals";
import { BUTTON, ERROR, HINT, LABEL, PRIMARY, SMALL, chip } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { postIdea, IDEA_MAX_LENGTH, type Idea } from "@/lib/ideas";
import { documentStore, type TheoremDocument } from "@/lib/documents";
import { getPublishedSlugsByDocument } from "@/lib/publications";
import { getMyAvatar } from "@/lib/profile/avatar";
import { FIELDS, fieldColor } from "@/lib/fields";

// Publishing: an idea, written right here, or a paper, written in the editor.
// Two blueprint boxes say which is which, each with a small flower: the idea's is all buds until you give it
// a field (then that field's petal opens); the paper's is in full bloom. Under them the idea is written with
// the post beside it exactly as Discover will show it, and your unpublished drafts wait to be opened.
// What you've written is kept in this browser until it's shared, so signing in (or closing the tab) loses nothing.

const DRAFT = "locus-idea-draft";
// Math to drop in at the cursor. [what the button says, what goes before the cursor, what goes after].
const MATH: [string, string, string][] = [
  ["$ inline $", "$", "$"],
  ["$$ display $$", "$$", "$$"],
  ["\\frac", "\\frac{", "}{}"],
  ["x^2", "^{", "}"],
  ["x_i", "_{", "}"],
  ["\\sqrt", "\\sqrt{", "}"],
  ["\\sum", "\\sum_{", "}"],
  ["\\int", "\\int_{", "}"],
  ["\\to", "\\to ", ""],
  ["\\in", "\\in ", ""],
];

function shortDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
}

export default function PublishPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [me, setMe] = useState<{ id: string; name: string } | null>(null); // for the preview's byline
  const [avatar, setAvatar] = useState<string | undefined>(undefined);
  const [body, setBody] = useState("");
  const [field, setField] = useState("");
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState("");
  const [posted, setPosted] = useState<Idea | null>(null);
  const [drafts, setDrafts] = useState<TheoremDocument[]>([]); // documents not published yet, newest first
  const box = useRef<HTMLTextAreaElement>(null);
  const restored = useRef(false);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user;
        setSignedIn(!!user);
        // the same byline postIdea writes: the account's name, or the part of the email before the @
        if (user) setMe({ id: user.id, name: (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous" });
        if (user) getMyAvatar().then((url) => setAvatar(url ?? undefined)).catch(() => {});
      });
    // Your drafts: every document that isn't published yet.
    Promise.all([documentStore.list(), getPublishedSlugsByDocument().catch(() => new Map<string, string>())])
      .then(([docs, slugs]) => setDrafts(docs.filter((d) => !slugs.has(d.id))))
      .catch(() => {});
    // What you were writing last time, if it was never shared.
    const frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
        if (saved && typeof saved.body === "string") setBody(saved.body.slice(0, IDEA_MAX_LENGTH));
        if (saved && typeof saved.field === "string" && (FIELDS as readonly string[]).includes(saved.field)) setField(saved.field);
      } catch {}
      restored.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // Keep what's written, as it's written.
  useEffect(() => {
    if (!restored.current) return;
    try {
      if (body.trim() || field) localStorage.setItem(DRAFT, JSON.stringify({ body, field }));
      else localStorage.removeItem(DRAFT);
    } catch {}
  }, [body, field]);

  async function share() {
    setPosting(true);
    setMessage("");
    try {
      const idea = await postIdea(body, field);
      setBody("");
      setPosted(idea);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not share your idea.");
    } finally {
      setPosting(false);
    }
  }

  // Put math in at the cursor (around what's selected). Outside of $…$ a command gets its own dollars.
  function insert(label: string, before: string, after: string) {
    const el = box.current;
    if (!el) return;
    const from = el.selectionStart;
    const to = el.selectionEnd;
    const inMath = (body.slice(0, from).match(/\$/g) ?? []).length % 2 === 1;
    const wrap = !label.startsWith("$") && !inMath;
    const open = (wrap ? "$" : "") + before;
    const close = after + (wrap ? "$" : "");
    const next = body.slice(0, from) + open + body.slice(from, to) + close + body.slice(to);
    if (next.length > IDEA_MAX_LENGTH) return;
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from + open.length, to + open.length);
    });
  }

  const written = body.trim() !== "";
  const question = body.trim().endsWith("?");
  const next = !written ? "write your idea" : !field ? "choose its field" : null; // what's still missing
  // The post, as Discover's feed will draw it.
  const preview: FeedPost | null = written
    ? {
        kind: "idea",
        id: "preview",
        date: "today",
        field: field || "Other",
        author: me?.name ?? "you",
        authorId: me?.id ?? "",
        avatar,
        bar: <span className={`py-2 ${HINT}`}>% endorse, comment and build on go here</span>,
        thread: null,
        idea: { id: "preview", authorId: me?.id ?? "", authorName: me?.name ?? "you", field: field || "Other", body, createdAt: 0, buildsOn: null },
        parent: null,
      }
    : null;

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="paper" />

      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">\publish</p>
        <h1 className="mt-5 text-5xl leading-none md:text-7xl">what are you sharing?</h1>
        <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Contribute to the exchange of ideas: share a thought, or publish a whole paper.</p>

        {/* the two ways to publish */}
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
              box.current?.focus({ preventScroll: true });
            }}
            className="locus-box group flex flex-col items-start gap-x-5 gap-y-3 px-5 py-6 text-left sm:flex-row sm:px-6"
            style={{ "--field": field ? fieldColor(field) : "var(--color-accent)" } as CSSProperties}
          >
            <span className="shrink-0">
              <StepFlower steps={FIELDS.map((f) => ({ key: f, done: written && field === f, color: fieldColor(f) }))} size={96} title="A flower in bud" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-mono text-[13px] text-muted">\idea</span>
              <span className="mt-3 text-[30px] leading-tight text-paper">share an idea</span>
              <span className="mt-2 text-[15.5px] leading-7 text-soft">A question, an observation, or a thought still in progress. It goes on Discover as soon as you share it.</span>
              <span className="mt-5 font-mono text-[13px] text-accent underline-offset-4 group-hover:underline">write it below ↓</span>
            </span>
          </button>
          <Link href="/create" className="locus-box group flex flex-col items-start gap-x-5 gap-y-3 px-5 py-6 sm:flex-row sm:px-6">
            <span className="shrink-0">
              <StepFlower steps={FIELDS.map((f) => ({ key: f, done: true, color: fieldColor(f) }))} size={96} title="A flower in full bloom" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="font-mono text-[13px] text-muted">\paper</span>
              <span className="mt-3 text-[30px] leading-tight text-paper">write a paper</span>
              <span className="mt-2 text-[15.5px] leading-7 text-soft">Research, an essay, or theoretical work, written in LaTeX. Publish it from the editor when it&apos;s ready.</span>
              <span className="mt-5 font-mono text-[13px] text-accent underline-offset-4 group-hover:underline">open the editor →</span>
            </span>
          </Link>
        </div>

        {/* the idea, written here, with how it will look on Discover beside it */}
        <div id="idea" className="mt-12 scroll-mt-8 border-t border-rule pt-8">
          <h2 className="flex flex-wrap items-baseline gap-x-3 font-mono text-[14px]">
            <span className="text-paper">\idea</span>
            <span className="text-[12px] text-faint">% {question ? "ends in a ?: it will be posted as a \\question" : "write it here"}</span>
          </h2>

          {posted ? (
            <div className="mt-6 border-l-2 border-[#859900] py-1 pl-5">
              <p className="text-[19px] text-paper">Shared. It&apos;s on Discover now.</p>
              <MathText text={posted.body} className="mt-2 line-clamp-3 max-w-2xl text-[16px] leading-7 text-soft" />
              <div className="mt-4 flex flex-wrap items-center gap-5">
                <Link href={`/#post-${posted.id}`} className={PRIMARY}>
                  see it on discover →
                </Link>
                <button type="button" onClick={() => setPosted(null)} className={SMALL}>
                  share another
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-5">
                <div>
                  <label className="block">
                    <span className={`${LABEL} flex justify-between`}>
                      your idea
                      <span className={body.length > IDEA_MAX_LENGTH - 50 ? "text-accent" : "text-faint"}>
                        {body.length} / {IDEA_MAX_LENGTH}
                      </span>
                    </span>
                    <textarea
                      ref={box}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !next && !posting && signedIn) {
                          e.preventDefault();
                          share(); // ⌘↵ shares
                        }
                      }}
                      maxLength={IDEA_MAX_LENGTH}
                      placeholder="What's on your mind?"
                      rows={8}
                      className="w-full resize-y border border-rule-strong bg-transparent px-4 py-3 text-[17px] leading-7 text-paper outline-none transition-colors placeholder:text-faint focus:border-accent"
                    />
                  </label>
                  {/* math, a press away */}
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Insert math">
                    {MATH.map(([label, before, after]) => (
                      <button key={label} type="button" onClick={() => insert(label, before, after)} className="border border-rule px-2 py-1 font-mono text-[12px] text-muted transition-colors hover:border-accent hover:text-accent">
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className={`mt-2 ${HINT}`}>% $…$ for math in a sentence, $$…$$ for math on its own line. end with a ? and it&apos;s posted as a \question.</p>
                </div>
                <div>
                  <span className={LABEL}>field</span>
                  <div className="flex flex-wrap gap-1.5">
                    {FIELDS.map((f) => (
                      <button key={f} type="button" aria-pressed={field === f} onClick={() => setField(f)} className={chip(field === f)}>
                        <span className="h-2 w-2 rounded-full" style={{ background: fieldColor(f) }} />
                        {f.toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {signedIn === false ? (
                    <Link href="/sign-in" className={PRIMARY}>
                      sign in to share →
                    </Link>
                  ) : (
                    <button type="button" onClick={share} disabled={posting || next !== null || !signedIn} className={PRIMARY}>
                      {posting ? "sharing…" : "share idea →"}
                    </button>
                  )}
                  {next ? <span className={HINT}>next: {next}</span> : signedIn === false ? <span className={HINT}>% it&apos;s kept in this browser while you sign in</span> : <span className={`${HINT} max-md:hidden`}>⌘↵ shares it</span>}
                  {written && (
                    <button
                      type="button"
                      className={`ml-auto ${SMALL}`}
                      onClick={() => {
                        setBody("");
                        setField("");
                        setMessage("");
                      }}
                    >
                      clear
                    </button>
                  )}
                </div>
                {message && (
                  <p role="alert" className={ERROR}>
                    {message}
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <span className={LABEL}>how it will look on discover</span>
                {preview ? (
                  <div className="-mt-6">
                    <Feed posts={[preview]} leadId={null} badge={null} />
                  </div>
                ) : (
                  <div className="flex min-h-44 items-center justify-center border border-dashed border-rule-strong px-5">
                    <p className={HINT}>% your idea shows here as you write it</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* the paper: one you've already started */}
        <div className="mt-12 border-t border-rule pt-8">
          <h2 className="flex flex-wrap items-baseline gap-x-3 font-mono text-[14px]">
            <span className="text-paper">\paper</span>
            <span className="text-[12px] text-faint">% {drafts.length ? "or publish one you've started" : "written and published in the editor"}</span>
          </h2>
          {drafts.length > 0 && (
            <ul className="mt-5 grid gap-4 md:grid-cols-3">
              {drafts.slice(0, 3).map((d) => (
                <li key={d.id}>
                  <Link href={`/documents/${d.id}`} className="locus-box group flex h-full flex-col px-4 pb-3 pt-4" style={{ "--field": d.metadata.field ? fieldColor(d.metadata.field) : "var(--color-rule-strong)" } as CSSProperties}>
                    <span className="font-mono text-[12.5px] text-faint">
                      \draft{d.metadata.field && <span style={{ color: fieldColor(d.metadata.field) }}>[{d.metadata.field.toLowerCase()}]</span>} · edited {shortDate(d.updatedAt)}
                    </span>
                    <span className="mt-2 line-clamp-2 text-[21px] leading-tight text-paper">
                      <MathText inline text={d.metadata.title.trim() || "Untitled"} />
                    </span>
                    <span className="mt-auto pt-3 font-mono text-[12.5px] text-accent underline-offset-4 group-hover:underline">open it →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {/* what publishing does, in three steps: the same flower, opening */}
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {(
              [
                ["\\draft", 0.1, "Your document. Private: only you can open it, and you can keep changing it."],
                ["\\publish", 0.55, "A copy is frozen as it is now, and gets a link of its own. Your draft stays yours."],
                ["\\discover", 1, "The copy becomes a light on the flower, where people endorse it, discuss it and build on it."],
              ] as const
            ).map(([cmd, open, text], i) => (
              <li key={cmd} className="relative flex items-start gap-4 border border-rule px-4 py-4">
                <span className="shrink-0">
                  <StepFlower steps={FIELDS.map((f, k) => ({ key: f, done: open === 1 || (open > 0.5 && k % 2 === 0), color: fieldColor(f) }))} size={76} title={`Step ${i + 1}`} />
                </span>
                <span className="min-w-0">
                  <span className="block font-mono text-[13px] text-paper">
                    <span className="text-faint">{i + 1}.</span> {cmd}
                  </span>
                  <span className="mt-1.5 block text-[15px] leading-6 text-soft">{text}</span>
                </span>
                {i < 2 && (
                  <span aria-hidden="true" className="absolute -right-[13px] top-1/2 z-10 hidden -translate-y-1/2 bg-ink px-0.5 font-mono text-accent md:block">
                    →
                  </span>
                )}
              </li>
            ))}
          </ol>
          <p className="mt-5 max-w-2xl text-[16px] leading-7 text-soft">
            A paper is published from the editor: open a document and press <span className="font-mono text-[14px] text-paper">\publish</span> in its top bar. Publishing freezes a copy; your draft stays yours to keep editing.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/create" className={BUTTON}>
              + new document
            </Link>
            <Link href="/templates" className={BUTTON}>
              start from a template
            </Link>
            {drafts.length > 3 && (
              <Link href="/library" className={SMALL}>
                all {drafts.length} drafts in your library →
              </Link>
            )}
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
