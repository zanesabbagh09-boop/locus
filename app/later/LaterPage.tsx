"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import Waiting from "@/components/Waiting";
import LoadError from "@/components/LoadError";
import { Icon } from "@/components/PostActions";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import { getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { shortDate } from "@/lib/date";
import { getIdeasByIds, type Idea } from "@/lib/ideas";
import { postKey } from "@/lib/social/endorse";
import { retrySaves, toggleSaved, useSaves, type Saved } from "@/lib/social/saves";
import { forgetOpened, markOpened, useOpened } from "@/lib/social/opened";
import { texToPlain } from "@/lib/tex/plain";
import { useDemo } from "@/lib/dots/useDemo";

// \later: what you kept to come back to, newest saved first. One you've opened since saving it goes grey ("mark
// unread" brings it back). A page of rows at a time. ?demo=N (development) is a made-up list of N.
const PAGE = 24;
type Post = { kind: "paper"; p: PublicationSummary } | { kind: "idea"; idea: Idea };
type Row = Saved & { post: Post };
const fieldOf = (post: Post) => (post.kind === "paper" ? post.p.field : post.idea.field);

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
  const count = (f: string) => rows?.filter((r) => fieldOf(r.post) === f).length ?? 0;
  const inField = field && count(field) > 0 ? field : null; // (the last of a field was removed: show them all again)
  const listed = rows?.filter((r) => !inField || fieldOf(r.post) === inField) ?? [];
  const unread = rows?.filter((r) => !isRead(r)).length ?? 0;
  const cant = failed || (saves.failed && demo === null);

  return (
    <>
      <SiteHeader active="later" />
      <main className={`flex-1 bg-ink text-paper ${rows === null && !cant ? "min-h-dvh" : ""}`}>
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <h1 className="locus-head mt-4">read later.</h1>
          <div className="locus-meta mt-3 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
            {rows && rows.length > 0 && (
              <p role="status">
                {rows.length} saved, {unread} unread{demo !== null && " (sample)"}
              </p>
            )}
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
              <span>
                % nothing saved. press{" "}
                <span className="inline-flex items-center gap-1 whitespace-nowrap align-middle text-paper">
                  <Icon.readLater />
                  \readlater
                </span>{" "}
                on anything you want to come back to.
              </span>
              <Link href="/" className="locus-link text-paper">
                {"\\discover"}
              </Link>
            </p>
          ) : (
            <>
              <div className="mt-8 border-y border-rule">
              <div role="group" aria-label="Field" className="locus-filter">
                <button type="button" aria-pressed={inField === null} onClick={() => (setField(null), setShown(PAGE))}>
                  all <span className="tabular-nums text-muted">{rows.length}</span>
                </button>
                {FIELDS.filter((f) => count(f) > 0).map((f) => (
                  <button key={f} type="button" aria-pressed={inField === f} onClick={() => (setField(f), setShown(PAGE))}>
                    <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: fieldMark(f) }} />
                    {f.toLowerCase()} <span className="tabular-nums text-muted">{count(f)}</span>
                  </button>
                ))}
              </div>
              </div>
              <ul aria-label="Saved to read later">
                {listed.slice(0, shown).map((row) => (
                  <Entry key={postKey(row.kind, row.id)} row={row} read={isRead(row)} />
                ))}
              </ul>
              {listed.length > shown && (
                <p className="locus-meta mt-1 flex min-h-10 flex-wrap items-center gap-x-6 text-muted">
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
  const field = fieldOf(post);
  const kind = post.kind === "paper" ? "paper" : post.idea.body.trim().endsWith("?") ? "question" : "idea";
  const by = post.kind === "paper" ? { id: post.p.authorId, name: post.p.authorName } : { id: post.idea.authorId, name: post.idea.authorName };
  return (
    <li data-post-key={postKey(row.kind, row.id)} data-read={read || undefined} tabIndex={-1} className="grid gap-x-8 gap-y-2 border-b border-rule py-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0">
        <p className="locus-meta" style={{ color: read ? "var(--color-muted)" : fieldColor(field) }}>
          {`\\${kind}`}
          <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: read ? "var(--color-muted)" : fieldMark(field) }} />
          {field.toLowerCase()}, <span className="whitespace-nowrap">saved {shortDate(row.at)}</span>
          {read && ", read"}
        </p>
        {post.kind === "paper" ? (
          <Link data-open href={`/p/${post.p.slug}`} className={`locus-title mt-2 block w-fit max-w-full underline-offset-[5px] hover:underline ${read ? "text-muted!" : ""}`}>
            <MathText inline text={post.p.title || "Untitled"} />
          </Link>
        ) : (
          <Link data-open href={`/#post-${post.idea.id}`} onClick={() => markOpened("idea", post.idea.id)} className={`mt-2 line-clamp-3 max-w-[60ch] text-[19px] leading-[1.4] underline-offset-4 hover:underline ${read ? "text-muted" : "text-paper"}`}>
            <MathText inline text={post.idea.body} />
          </Link>
        )}
        <p className="locus-meta mt-2 text-muted">
          <Link href={`/u/${by.id}`} className="underline-offset-4 hover:text-paper hover:underline">
            {by.name}
          </Link>
        </p>
      </div>
      <p className="-ml-3 flex items-center gap-x-1 md:ml-0">
        {read && (
          <button type="button" className="locus-control locus-bare" onClick={() => forgetOpened(row.kind, row.id)}>
            mark unread
          </button>
        )}
        <button type="button" className="locus-control locus-bare" aria-label={`Remove “${texToPlain(post.kind === "paper" ? post.p.title : post.idea.body).slice(0, 80)}” from read later`} onClick={() => void toggleSaved(row.kind, row.id)}>
          remove
        </button>
      </p>
    </li>
  );
}
