"use client";

import { withoutInvisible } from "@/lib/tex/plainText";
import { useEffect, useRef, useState, Fragment, type CSSProperties } from "react";
import Link from "next/link";
import FilterRow from "@/components/FilterRow";
import SiteHeader from "@/components/SiteHeader";
import { fieldsSaid } from "@/lib/fieldWords";
import Voice from "@/components/calm/Voice";
import Feed, { type FeedPost } from "@/components/Feed";
import MathText from "@/components/MathText";
import { ERROR } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { ideaMax, postIdea, IDEA_MAX_LENGTH, type Idea } from "@/lib/ideas";
import { myPublicName, NeedsName } from "@/lib/profile/name";
import NameFirst from "@/components/NameFirst";
import { documentStore, type TheoremDocument } from "@/lib/documents";
import { getPublishedSlugsByDocument } from "@/lib/publications";
import { documentPaint, FIELDS, fieldColor, fieldFromSlug, fieldsOf } from "@/lib/fields";
import Rose from "@/components/Rose";
import CharCount from "@/components/CharCount";
import When, { useNow } from "@/components/When";
import { whatWentWrong } from "@/lib/wrong";

// Publishing: an idea, written right here, or a paper, written in the editor.
// The idea is the page: written as large as a title, on nothing, with what you've typed as a wave of points under it
// (components/calm/Voice.tsx), in its field's color. Math and the preview are a press away; your drafts wait below.
// What you've written is kept in this browser until it's shared, so signing in (or closing the tab) loses nothing.

const DRAFT = "locus-idea-draft";
const ASK = "what's on your mind?";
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
  const [fields, setFields] = useState<string[]>([]); // in the order they were pressed: the first is its own
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState("");
  const [naming, setNaming] = useState(false); // pressed share without a public name: asked for one
  const [maths, setMaths] = useState(false); // the math to press is out
  const [looking, setLooking] = useState(false); // the preview is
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
        if (saved) setFields(fieldsOf({ field: "", fields: Array.isArray(saved.fields) ? saved.fields : [saved.field] }));
      } catch {}
      // came to write an idea (/publish?field=physics#idea): the cursor is in its box, and its field is picked
      const asked = fieldFromSlug(new URLSearchParams(window.location.search).get("field") ?? "");
      if (asked) setFields([asked]);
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
      if (body.trim() || fields.length) localStorage.setItem(DRAFT, JSON.stringify({ body, fields }));
      else localStorage.removeItem(DRAFT);
    } catch {}
  }, [body, fields]);

  async function share() {
    setPosting(true);
    setMessage("");
    try {
      const idea = await postIdea(body, fields);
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
    if (next.length > most) return;
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from + open.length, to + open.length);
    });
  }

  const now = useNow();
  const said = fieldsSaid(body); // the fields named in it, each word in its field's color
  const most = ideaMax(fields); // (naming several fields takes a little of the room)
  const paint = (fields.length ? documentPaint("", fields) : { "--tone": "var(--color-paper)" }) as CSSProperties;
  const written = withoutInvisible(body).trim() !== "";
  const question = body.trim().endsWith("?");
  const next = !written ? "write your idea" : body.length > most ? "make it shorter" : !fields.length ? "choose its fields" : null; // what's still missing
  // The post, as Discover's feed will draw it.
  const preview: FeedPost | null = written
    ? {
        kind: "idea",
        id: "preview",
        when: now ?? 0, // ("just now", as it will say)
        field: fields[0] ?? "Other",
        author: me?.name ?? "you",
        authorId: me?.id ?? "",
        bar: null,
        thread: null,
        idea: { id: "preview", authorId: me?.id ?? "", authorName: me?.name ?? "you", field: fields[0] ?? "Other", fields, body, createdAt: 0, buildsOn: null },
        parent: null,
      }
    : null;

  return (
    <>
      <SiteHeader active="paper" />
      <main className="calm-page say-page flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className="sr-only">share an idea</h1>

          {/* the idea, written here, and under it how it will look on Discover */}
          <div id="idea" className="scroll-mt-24" style={paint}>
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
              <div>
                <label className="block">
                  <span className="sr-only">{question ? "your question" : "your idea"}</span>
                  <span className="say-box" data-long={body.length > 320 ? "very" : body.length > 90 ? "yes" : undefined}>
                    {/* the same words, drawn under the ones being typed (which are clear): these can be in color, and give the box its height */}
                    <span aria-hidden="true">
                      {said.map((w, i) => (
                        <Fragment key={i}>
                          {body.slice(said[i - 1]?.to ?? 0, w.from)}
                          <span style={{ color: fieldColor(w.field) }}>{body.slice(w.from, w.to)}</span>
                        </Fragment>
                      ))}
                      {body.slice(said.at(-1)?.to ?? 0) || (body ? "" : ASK)}
                      {"\u200b"}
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
                      maxLength={most}
                      placeholder={ASK}
                    />
                  </span>
                </label>
                <div className="mt-6">
                  <Voice text={body} fields={fields} said={said} />
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-1 sm:gap-x-3 sm:[&_.front-word]:text-[16px]" role="group" aria-label="Its fields">
                  {FIELDS.map((f) => (
                    <button key={f} type="button" aria-pressed={fields.includes(f)} onClick={() => setFields(fields.includes(f) ? fields.filter((x) => x !== f) : [...fields, f])} className="front-word" style={{ "--tone": fieldColor(f) } as CSSProperties}>
                      {f.toLowerCase()}
                    </button>
                  ))}
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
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
                        "share it"
                      )}
                    </button>
                  )}
                  {next ? <span className="locus-meta text-muted">% next: {next}</span> : signedIn === false ? <span className="locus-meta text-muted">% kept while you sign in</span> : <span className="locus-meta text-muted max-md:hidden">% ⌘↵ shares it</span>}
                  <span className="flex flex-wrap items-center gap-x-6 sm:ml-auto">
                    <CharCount length={body.length} max={most} sep=" / " className="text-paper" />
                    <button type="button" aria-expanded={maths} onClick={() => setMaths(!maths)} className="calm-tab">
                      add math
                    </button>
                    {written && (
                      <button type="button" aria-expanded={looking} onClick={() => setLooking(!looking)} className="calm-tab">
                        preview
                      </button>
                    )}
                    {written && (
                      <button
                        type="button"
                        className="calm-tab"
                        onClick={() => {
                          setBody("");
                          setFields([]);
                          setMessage("");
                          box.current?.focus();
                        }}
                      >
                        clear
                      </button>
                    )}
                  </span>
                </div>
                {maths && (
                  <FilterRow label="Insert math" className="mt-3">
                    {MATH.map(([label, before, after]) => (
                      <button key={label} type="button" className="font-mono! text-[15px]!" onClick={() => insert(label, before, after)}>
                        {label}
                      </button>
                    ))}
                  </FilterRow>
                )}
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
                  <p role="alert" className={`mt-4 ${ERROR}`}>
                    {message}
                  </p>
                )}
                {/* the post, as Discover will show it: shown by itself once there's math in it to set */}
                {preview && (looking || /\$[^$]+\$/.test(body)) && (
                  <div className="mt-10">
                    <Feed posts={[preview]} leadId={null} badge={null} byDate={false} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* the paper: one you've already started */}
          <div className="locus-hair mt-[72px] pt-8">
            <h2 className="calm-h2">{drafts.length ? "or finish a paper" : "or write a paper"}</h2>
            {drafts.length > 0 && (
              <ul>
                {drafts.slice(0, 3).map((d) => (
                  <li key={d.id} className="row-lined" style={documentPaint(d.id, fieldsOf(d.metadata)) as CSSProperties}>
                    <Link href={`/documents/${d.id}`} className="locus-link-row flex min-h-14 items-center gap-4">
                      <span className="min-w-0 flex-1">
                        <span className="calm-row-title block truncate font-bold text-paper">
                          <MathText inline text={d.metadata.title.trim() || "Untitled"} />
                        </span>
                        <span className="locus-meta mt-1 block text-muted">
                          a draft{d.metadata.field ? `, ${d.metadata.field.toLowerCase()}` : ""}, edited <When at={d.updatedAt} />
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
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Link href="/create" className="locus-control">
                new document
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
