"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { FIELDS, documentPaint, fieldColor, fieldsOf } from "@/lib/fields";
import ColorTabs from "@/components/ColorTabs";
import MathText from "@/components/MathText";
import When from "@/components/When";
import SiteHeader from "@/components/SiteHeader";
import Waiting from "@/components/Waiting";
import LoadError from "@/components/LoadError";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { getIdeasByIds, type Idea } from "@/lib/ideas";
import { postKey } from "@/lib/social/endorse";
import { retrySaves, toggleSaved, useSaves, type Saved } from "@/lib/social/saves";
import { forgetOpened, markOpened, useOpened } from "@/lib/social/opened";
import { texToPlain } from "@/lib/tex/plain";
import { shortCount } from "@/lib/count";
import { useDemo } from "@/lib/dots/useDemo";

// \later: what you kept to come back to, newest saved first. One you've opened since saving it goes grey ("mark
// unread" brings it back). The titles are the page:
// huge, each in its fields' colors, grey once it's been read. A page of rows at a time. ?demo=N (development) is a made-up list of N.
const PAGE = 24;
type Post = { kind: "paper"; p: PublicationSummary } | { kind: "idea"; idea: Idea };
type Row = Saved & { post: Post };
const fieldsIn = (post: Post) => (post.kind === "paper" ? fieldsOf(post.p) : fieldsOf(post.idea));

// The posts behind the saved ids, in chunks the lookups take. One that's been deleted since isn't in the answer.
async function look(items: Saved[]): Promise<Map<string, Post>> {
  const found = new Map<string, Post>();
  const ids = (kind: Saved["kind"]) => items.filter((s) => s.kind === kind).map((s) => s.id);
  const chunks = (list: string[]) => Array.from({ length: Math.ceil(list.length / 100) }, (_, i) => list.slice(i * 100, i * 100 + 100));
  await Promise.all([
    ...chunks(ids("paper")).map(async (part) => (await getPublicationsByIds(part)).forEach((p) => found.set(postKey("paper", p.id), { kind: "paper", p }))),
    ...chunks(ids("idea")).map(async (part) => (await getIdeasByIds(part)).forEach((idea) => found.set(postKey("idea", idea.id), { kind: "idea", idea }))),
  ]);
  return found;
}

export default function LaterPage() {
  const saves = useSaves();
  const opened = useOpened();
  const [posts, setPosts] = useState<Map<string, Post> | null>(null);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set()); // the ones looked up so far, found or not
  const [failed, setFailed] = useState(false);
  const [field, setField] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const demo = useDemo();
  const [made, setMade] = useState<{ items: Saved[]; posts: Map<string, Post> } | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && demo !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleLater(demo, Date.now()))).catch(() => {});
  }, [demo]);

  const items = demo !== null ? (made?.items ?? null) : saves.items;
  useEffect(() => {
    if (demo !== null || !items) return;
    const fresh = items.filter((s) => !asked.has(postKey(s.kind, s.id)));
    if (fresh.length === 0) return;
    let cancelled = false;
    look(fresh)
      .then((found) => {
        if (cancelled) return;
        setPosts((before) => new Map([...(before ?? []), ...found]));
        setAsked((before) => new Set([...before, ...fresh.map((s) => postKey(s.kind, s.id))]));
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [items, asked, demo]);

  const from = demo !== null ? (made?.posts ?? null) : posts;
  const rows = useMemo<Row[] | null>(() => {
    if (!items) return null;
    if (items.length === 0) return [];
    if (!from) return null;
    return items.flatMap((s) => {
      const post = from.get(postKey(s.kind, s.id));
      return post ? [{ ...s, post }] : [];
    });
  }, [items, from]);
  const isRead = (row: Row) => (opened[postKey(row.kind, row.id)] ?? 0) > row.at;
  const count = (f: string) => rows?.filter((r) => fieldsIn(r.post).includes(f)).length ?? 0;
  const inField = field && count(field) > 0 ? field : null; // (the last of a field was removed: show them all again)
  const listed = rows?.filter((r) => !inField || fieldsIn(r.post).includes(inField)) ?? [];
  const cant = failed || (saves.failed && demo === null);

  return (
    <>
      <SiteHeader active="later" />
      <main className="min-h-dvh flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className="locus-head locus-big">read later.</h1>
          <div className="locus-meta mt-3 flex flex-wrap items-center gap-x-6 text-muted">
            {!saves.account && saves.items && demo === null && (
              <p>
                % kept in this browser. saving across devices needs{" "}
                <Link href="/sign-in" className="text-paper underline underline-offset-4">
                  {"\\signin"}
                </Link>
              </p>
            )}
          </div>

          {cant ? (
            <LoadError what="your list" onRetry={() => (retrySaves(), setFailed(false), setAsked(new Set()))} className="mt-10" />
          ) : rows === null ? (
            <Waiting className="mt-10">% finding what you kept…</Waiting>
          ) : rows.length === 0 ? (
            <p className="locus-meta mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-rule pt-6 text-soft">
              <span>% nothing saved yet</span>
              <Link href="/discover" className="locus-link text-paper font-mono">
                {"\\discover"}
              </Link>
            </p>
          ) : (
            <>
              <ColorTabs
                label="Which field"
                chosen={inField ?? ""}
                onPick={(f) => (setField(f || null), setShown(PAGE))}
                items={[
                  { key: "", name: "everything", color: "var(--color-head)", count: shortCount(rows.length) },
                  ...FIELDS.filter((f) => count(f) > 0).map((f) => ({ key: f, name: f.toLowerCase(), color: fieldColor(f), count: shortCount(count(f)) })),
                ]}
              />
              <ul aria-label="Saved to read later" className="mt-6 divide-y divide-rule border-b border-rule">
                {listed.slice(0, shown).map((row) => (
                  <Entry key={postKey(row.kind, row.id)} row={row} read={isRead(row)} />
                ))}
              </ul>
              {listed.length > shown && (
                <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-6 text-muted">
                  <button type="button" onClick={() => setShown(shown + PAGE)} className="locus-link">
                    {Math.min(PAGE, listed.length - shown)} more
                  </button>
                  <span>
                    % {shown} of {listed.length}
                  </span>
                </p>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}

function Entry({ row, read }: { row: Row; read: boolean }) {
  const { post } = row;
  const idea = post.kind === "idea" ? post.idea : null;
  const it = post.kind === "paper" ? post.p : post.idea;
  const title = post.kind === "paper" ? post.p.title : post.idea.body;
  const words = <MathText inline text={title || "Untitled"} />;
  const fields = fieldsIn(post);
  const paint = documentPaint(it.id, fields) as CSSProperties;
  // (several fields run into each other across the letters; not with math in it, whose fraction lines would vanish)
  const ombre = !read && fields.length > 1 && !/[$\\]/.test(title);
  const look = `line-clamp-3 w-fit max-w-full pb-1 text-[clamp(30px,4vw,56px)] font-bold leading-[1.1] tracking-[-0.025em] [overflow-wrap:anywhere] ${read ? "text-muted" : ombre ? "bg-clip-text text-transparent [background-image:var(--ombre)]" : "text-(--tone)"}`;
  const act = "min-h-10 underline-offset-4 hover:text-paper hover:underline pointer-coarse:min-h-11";
  return (
    <li
      data-post-key={`${post.kind}:${it.id}`}
      data-read={read || undefined}
      tabIndex={-1}
      className="py-6 sm:py-8"
      style={paint}
    >
      <Link data-open href={post.kind === "paper" ? `/p/${post.p.slug}` : `/discover#post-${it.id}`} onClick={idea ? () => markOpened("idea", idea.id) : undefined} className={`${look} transition-opacity hover:opacity-75`}>
        {words}
      </Link>
      <div className="mt-1 flex flex-wrap items-center gap-x-5 text-[16px] text-muted">
        <Link href={`/u/${it.authorId}`} className="text-soft underline-offset-4 hover:underline">
          {it.authorName}
        </Link>
        <When at={row.at} />
        {read && (
          <button type="button" className={act} onClick={() => forgetOpened(row.kind, row.id)}>
            mark unread
          </button>
        )}
        <button type="button" className={act} aria-label={`Remove “${texToPlain(title).slice(0, 80)}” from read later`} onClick={() => void toggleSaved(row.kind, row.id)}>
          remove
        </button>
      </div>
    </li>
  );
}
