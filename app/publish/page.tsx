"use client";

import { withoutInvisible } from "@/lib/tex/plainText";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Feed, { type FeedPost } from "@/components/Feed";
import MathText from "@/components/MathText";
import { ERROR } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { postIdea, IDEA_MAX_LENGTH, type Idea } from "@/lib/ideas";
import { myPublicName, NeedsName } from "@/lib/profile/name";
import NameFirst from "@/components/NameFirst";
import { documentStore, type TheoremDocument } from "@/lib/documents";
import { getPublishedSlugsByDocument } from "@/lib/publications";
import { FIELDS, fieldColor, fieldFromSlug } from "@/lib/fields";
import Rose from "@/components/Rose";
import CharCount from "@/components/CharCount";
import { shortDate } from "@/lib/date";
import { whatWentWrong } from "@/lib/wrong";

// Publishing: an idea, written right here, or a paper, written in the editor.
// Two rows say which is which. Under them the idea is written with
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


// "shared." appears where the form was: bring it into view and hand it the focus, once.
const arrive = (el: HTMLElement | null) => {
  el?.scrollIntoView({ block: "center" });
  el?.focus({ preventScroll: true });
};

export default function PublishPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [me, setMe] = useState<{ id: string; name: string } | null>(null); // for the preview's byline
  const [body, setBody] = useState("");
  const [field, setField] = useState("");
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState("");
  const [naming, setNaming] = useState(false); // pressed share without a public name: asked for one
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
        if (!user) return;
        setMe({ id: user.id, name: "you" });
        myPublicName().then((name) => name && setMe({ id: user.id, name }), () => {});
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
      // came to write an idea (/publish?field=physics#idea): the cursor is in its box, and its field is picked
      const asked = fieldFromSlug(new URLSearchParams(window.location.search).get("field") ?? "");
      if (asked) setField(asked);
      if (window.location.hash === "#idea") {
        document.getElementById("idea")?.scrollIntoView({ block: "start" });
        if (!window.matchMedia("(pointer: coarse)").matches) box.current?.focus({ preventScroll: true });
      }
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
      if (err instanceof NeedsName) setNaming(true);
      else setMessage(whatWentWrong(err, "Could not share your idea."));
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

  const written = withoutInvisible(body).trim() !== "";
  const question = body.trim().endsWith("?");
  const next = !written ? "write your idea" : !field ? "choose its field" : null; // what's still missing
  // The post, as Discover's feed will draw it.
  const preview: FeedPost | null = written
    ? {
        kind: "idea",
        id: "preview",
        when: 0, // only the date label is shown: the preview isn't under a day heading
        date: "today",
        field: field || "Other",
        author: me?.name ?? "you",
        authorId: me?.id ?? "",
        bar: null,
        thread: null,
        idea: { id: "preview", authorId: me?.id ?? "", authorName: me?.name ?? "you", field: field || "Other", body, createdAt: 0, buildsOn: null },
        parent: null,
      }
    : null;

  const QUIET = "font-mono text-[12.5px] text-soft underline-offset-4 transition-colors hover:text-paper hover:underline";
  return (
    <>
      <SiteHeader active="paper" />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className="locus-head mt-4">what are you sharing?</h1>

          {/* the two ways to publish, as two rows on hairlines */}
          <div className="mt-10 grid border-t border-rule md:grid-cols-2 md:gap-x-6">
            <button
              type="button"
              onClick={() => {
                box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                box.current?.focus({ preventScroll: true });
              }}
              className="locus-link-row group flex flex-col items-start border-b border-rule py-6 text-left"
            >
              <span className="locus-meta text-muted">
                <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: field ? fieldColor(field) : "var(--color-paper)" }} aria-hidden="true" />
                {"\\idea"}
              </span>
              <span className="locus-title mt-3">share an idea.</span>
              <span className="locus-copy mt-2">a question or a thought in progress.</span>
              <span className="locus-meta mt-4 text-paper">
                write it below
              </span>
            </button>
            <Link href="/create" className="locus-link-row group flex flex-col items-start border-b border-rule py-6">
              <span className="locus-meta text-muted">
                <span className="mr-2 inline-block h-2 w-2 rounded-full border border-paper align-middle" aria-hidden="true" />
                {"\\paper"}
              </span>
              <span className="locus-title mt-3">write a paper.</span>
              <span className="locus-copy mt-2">written in LaTeX, published from the editor.</span>
              <span className="locus-meta mt-4 text-paper">
                open the editor
              </span>
            </Link>
          </div>

          {/* the idea, written here, with how it will look on Discover beside it */}
          <div id="idea" className="locus-hair mt-[72px] scroll-mt-24 pt-8">
            <h2 className="locus-eyebrow flex flex-wrap items-baseline gap-x-3">
              <span className="normal-case tracking-normal text-paper">{"\\idea"}</span>
              <span className="normal-case tracking-normal">% {question ? "posts as a \\question" : "write it here"}</span>
            </h2>

            {posted ? (
              <div ref={arrive} tabIndex={-1} role="status" className="mt-6 border-t border-rule pt-5 outline-none">
                <p className="locus-title">shared. it&apos;s on discover now.</p>
                <MathText text={posted.body} className="locus-copy mt-3 line-clamp-3" />
                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <Link href={`/#post-${posted.id}`} className="locus-control locus-primary">
                    see it on discover
                  </Link>
                  <button type="button" onClick={() => setPosted(null)} className="locus-control">
                    share another
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid gap-x-10 gap-y-10 lg:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-6">
                  <div>
                    <label className="block">
                      <span className="locus-eyebrow mb-2 flex justify-between">
                        your idea
                        <CharCount length={body.length} max={IDEA_MAX_LENGTH} sep=" / " className="text-paper" />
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
                        placeholder="what's on your mind?"
                        rows={8}
                        className="w-full resize-y border border-rule-strong bg-transparent px-4 py-3 text-[17px] leading-7 text-paper outline-none transition-colors placeholder:text-muted focus:border-paper"
                      />
                    </label>
                    {/* math, a press away */}
                    <div className="locus-filter mt-1" role="group" aria-label="Insert math">
                      {MATH.map(([label, before, after]) => (
                        <button key={label} type="button" onClick={() => insert(label, before, after)}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="locus-meta mt-2 text-muted">% $…$ inline math, $$…$$ display</p>
                  </div>
                  <div>
                    <span className="locus-eyebrow mb-1 block">field</span>
                    <div className="locus-filter" role="group" aria-label="Its field">
                      {FIELDS.map((f) => (
                        <button key={f} type="button" aria-pressed={field === f} onClick={() => setField(f)} className="inline-flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: fieldColor(f) }} aria-hidden="true" />
                          {f.toLowerCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {signedIn === false ? (
                      <Link href="/sign-in" className="locus-control locus-primary">
                        sign in to share
                      </Link>
                    ) : (
                      <button type="button" onClick={share} disabled={posting || next !== null || !signedIn} className="locus-control locus-primary">
                        {posting ? (
                          <>
                            <Rose label={null} /> sharing
                          </>
                        ) : (
                          "share idea"
                        )}
                      </button>
                    )}
                    {next ? <span className="locus-meta text-muted">% next: {next}</span> : signedIn === false ? <span className="locus-meta text-muted">% kept while you sign in</span> : <span className="locus-meta text-muted max-md:hidden">% ⌘↵ shares it</span>}
                    {written && (
                      <button
                        type="button"
                        className={`ml-auto ${QUIET}`}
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
                  {naming && (
                    <NameFirst
                      onCancel={() => setNaming(false)}
                      then={(name) => {
                        setNaming(false);
                        setMe((m) => m && { ...m, name });
                        share();
                      }}
                    />
                  )}
                  {message && (
                    <p role="alert" className={ERROR}>
                      {message}
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <span className="locus-eyebrow mb-2 block">how it will look on discover</span>
                  {preview ? (
                    <div>
                      <Feed posts={[preview]} leadId={null} badge={null} byDay={false} />
                    </div>
                  ) : (
                    <div className="flex min-h-44 items-center border-t border-rule">
                      <p className="locus-meta text-muted">% your idea appears here as you write it.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* the paper: one you've already started */}
          <div className="locus-hair mt-[72px] pt-8">
            <h2 className="locus-eyebrow flex flex-wrap items-baseline gap-x-3">
              <span className="normal-case tracking-normal text-paper">{"\\paper"}</span>
              <span className="normal-case tracking-normal">% {drafts.length ? "or one you've started" : "written in the editor"}</span>
            </h2>
            {drafts.length > 0 && (
              <ul className="mt-5 border-t border-rule">
                {drafts.slice(0, 3).map((d) => (
                  <li key={d.id} className="border-b border-rule">
                    <Link href={`/documents/${d.id}`} className="locus-link-row flex min-h-16 items-center gap-4 py-3">
                      <span className="h-2 w-2 shrink-0 rounded-full border" style={{ borderColor: d.metadata.field ? fieldColor(d.metadata.field) : "var(--color-muted)" }} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[19px] leading-tight text-paper">
                          <MathText inline text={d.metadata.title.trim() || "Untitled"} />
                        </span>
                        <span className="locus-meta mt-1 block text-muted">
                          a draft{d.metadata.field ? `, ${d.metadata.field.toLowerCase()}` : ""}, edited {shortDate(d.updatedAt)}
                        </span>
                      </span>
                      <span className="locus-meta shrink-0 text-paper">
                        open it
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="locus-copy mt-5">
              press <span className="font-mono text-[14px] text-paper">\publish</span> in the editor&apos;s top bar.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Link href="/create" className="locus-control">
                + new document
              </Link>
              <Link href="/templates" className="locus-control">
                start from a template
              </Link>
              {drafts.length > 3 && (
                <Link href="/library" className="locus-link locus-meta ml-3 text-paper">
                  all {drafts.length} drafts in your library
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
