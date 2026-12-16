"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, HINT, INPUT, PRIMARY } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { fieldMark } from "@/lib/fields";
import DotPath from "@/components/dots/DotPath";
import { useDemo } from "@/lib/dots/useDemo";
import { markSeen, seenSet } from "@/lib/locus/seen";
import { getPaperPage, getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { LIST_LIMITS, addToList, deleteReadingList, getReadingList, noteOnList, removeFromList, reorderList, updateReadingList, type ReadingList } from "@/lib/social/lists";
import { slugFromLink } from "@/lib/social/problems";
import Rose from "@/components/Rose";

// A reading list (/l/<slug>): its papers in the order they should be read, each with the list-maker's line
// on why it's there, and a tick on the ones you've already opened. Its maker can add papers by link, move
// them up and down, write the notes, rename it or take it down.

const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();

function Content() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [list, setList] = useState<ReadingList | null | undefined>(undefined);
  const [papers, setPapers] = useState<Record<string, PublicationSummary>>({});
  const [me, setMe] = useState<string | null>(null);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [link, setLink] = useState("");
  const [editing, setEditing] = useState<{ title: string; about: string } | null>(null);
  const [noting, setNoting] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [dropping, setDropping] = useState<string | null>(null); // the paper being asked about before it's taken off
  const [failed, setFailed] = useState(false); // it couldn't be read (not the same as no such list)
  const [attempt, setAttempt] = useState(0); // bumped by \retry to read it again
  const retry = () => {
    setFailed(false);
    setList(undefined);
    setAttempt((a) => a + 1);
  };

  // ?demo=N (development): a made-up list of N papers, in place of the real one
  const asked = useDemo();
  const sample = process.env.NODE_ENV !== "production" && asked !== null;
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null)
      import("@/lib/dots/demo")
        .then((m) => {
          const made = m.sampleList(asked, Date.now());
          setPapers(made.papers);
          setList(made.list);
        })
        .catch(() => {});
  }, [asked]);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    (async () => {
      const { data } = await createClient().auth.getSession();
      if (!cancelled) setMe(data.session?.user.id ?? null);
      const found = await getReadingList(slug);
      if (cancelled) return;
      setList(found);
      setRead(seenSet());
      if (!found) return;
      markSeen(`list:${found.id}`);
      const all = found.paperIds.length ? await getPublicationsByIds(found.paperIds).catch(() => []) : [];
      if (!cancelled) setPapers(Object.fromEntries(all.map((p) => [p.id, p])));
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [slug, attempt, sample]);

  const mine = !sample && !!list && !!me && list.ownerId === me;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setDropping(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That couldn't be saved.");
    } finally {
      setBusy(false);
    }
  };
  const add = () =>
    run(async () => {
      if (!list) return;
      const wanted = slugFromLink(link);
      const paper = wanted ? await getPaperPage(wanted) : undefined;
      if (!paper) throw new Error("That isn't a paper on locus. Paste the link to its page.");
      if (list.paperIds.includes(paper.id)) throw new Error("It's on the list already.");
      await addToList(list, paper.id);
      setPapers((all) => ({ ...all, [paper.id]: paper }));
      setList({ ...list, paperIds: [...list.paperIds, paper.id] });
      setLink("");
    });
  const move = (index: number, by: 1 | -1) =>
    run(async () => {
      if (!list) return;
      const order = [...list.paperIds];
      const to = index + by;
      if (to < 0 || to >= order.length) return;
      [order[index], order[to]] = [order[to], order[index]];
      setList({ ...list, paperIds: order });
      try {
        await reorderList(list.id, order);
      } catch (e) {
        setList(list); // back to the order that's saved
        throw e;
      }
    });
  const drop = (paperId: string) =>
    run(async () => {
      if (!list) return;
      await removeFromList(list.id, paperId);
      const order = list.paperIds.filter((id) => id !== paperId);
      setList({ ...list, paperIds: order });
      await reorderList(list.id, order);
    });
  const saveNote = () =>
    run(async () => {
      if (!list || !noting) return;
      await noteOnList(list.id, noting.id, noting.text);
      setList({ ...list, notes: { ...list.notes, [noting.id]: noting.text.trim() } });
      setNoting(null);
    });
  const saveHead = () =>
    run(async () => {
      if (!list || !editing) return;
      if (editing.title.trim().length < 3) throw new Error("Give it a title of at least three letters.");
      await updateReadingList(list.id, editing);
      setList({ ...list, title: editing.title.trim(), about: editing.about.trim() });
      setEditing(null);
    });
  const known = list ? list.paperIds.filter((id) => papers[id]) : [];
  const done = known.filter((id) => read.has(`paper:${id}`)).length;
  const next = known.find((id) => !read.has(`paper:${id}`)) ?? known[0];

  return (
    <>
    <SiteHeader active="lists" />
    <main className="flex-1 bg-ink text-paper">
      <section className="locus-wrap max-w-[960px]! pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
        <p className="locus-eyebrow">
          <Link href="/lists" className="normal-case tracking-normal underline decoration-current/40 underline-offset-4 hover:text-paper">
            {"\\lists"}
          </Link>{" "}
          / a reading list{sample && " (sample)"}
        </p>
        {list === undefined && !failed && <Waiting className="mt-10">% fetching the list…</Waiting>}
        {failed && <LoadError what="the list" onRetry={retry} className="mt-10" />}
        {list === null && !failed && (
          <>
            <h1 className="locus-head mt-4">no such list.</h1>
            <p className="locus-meta mt-4 text-muted">% it may have been taken down.</p>
          </>
        )}
        {list && !failed && (
          <>
            {editing ? (
              <div className="mt-5 max-w-xl">
                <input className={`${INPUT} text-[22px]`} value={editing.title} maxLength={LIST_LIMITS.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} aria-label="The list's title" />
                <textarea className={`${INPUT} mt-3 min-h-24`} value={editing.about} maxLength={LIST_LIMITS.about} onChange={(e) => setEditing({ ...editing, about: e.target.value })} aria-label="What the list is for" placeholder="who it's for, and what they'll know by the end" />
                <p className="mt-3 flex items-center gap-3">
                  <button type="button" disabled={busy} onClick={saveHead} className={PRIMARY}>
                    {busy && <Rose label={null} />}
                    save
                  </button>
                  <button type="button" onClick={() => setEditing(null)} className="locus-control">
                    never mind
                  </button>
                </p>
              </div>
            ) : (
              <>
                <h1 className="locus-head mt-4">{list.title}</h1>
                {/* the list as a path: a dot a paper, in reading order, in its field's color */}
                {list.paperIds.length > 0 && (
                  <DotPath
                    className="mt-6"
                    steps={list.paperIds.slice(0, 40).map((id) => ({ id, color: papers[id] ? fieldMark(papers[id].field) : null }))}
                    total={list.paperIds.length}
                    label={`${list.paperIds.length} ${list.paperIds.length === 1 ? "paper" : "papers"}, in reading order, each a dot in its field's color`}
                  />
                )}
                <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
                  <CrestMark seed={list.ownerId} size={22} />
                  <Link href={`/u/${list.ownerId}`} className="text-soft underline-offset-4 hover:text-paper hover:underline">
                    {list.ownerName}
                  </Link>
                  <span>
                    · {day(list.createdAt)} · {list.paperIds.length} {list.paperIds.length === 1 ? "paper" : "papers"}
                    {known.length > 0 && done > 0 && ` · you've opened ${done} of ${known.length}`}
                  </span>
                </p>
                {list.about && <p className="locus-copy mt-5 whitespace-pre-wrap">{list.about}</p>}
              </>
            )}
            <p className="mt-6 flex flex-wrap items-center gap-3">
              {next && papers[next] && (
                <Link href={`/p/${papers[next].slug}`} className={PRIMARY}>
                  {done > 0 && done < known.length ? "go on reading" : "start reading"}
                </Link>
              )}
              {list.paperIds.length > 0 && (
                <Link prefetch={false} href={`/locus?at=${encodeURIComponent(`list:${list.id}`)}&stars=1`} className={BUTTON} title="This list as a vine on the map of everything">
                  see its vine on \locus
                </Link>
              )}
              {mine && !editing && (
                <button type="button" onClick={() => setEditing({ title: list.title, about: list.about })} className={BUTTON}>
                  rename
                </button>
              )}
            </p>

            {list.paperIds.length === 0 ? (
              <p className="locus-meta mt-10 border-t border-rule pt-6 text-muted">% nothing on it yet.</p>
            ) : (
              <ol className="mt-12 border-b border-rule">
                {list.paperIds.map((id, index) => {
                  const p = papers[id];
                  const seen = read.has(`paper:${id}`);
                  return (
                    <li key={id} className="relative flex gap-4 border-t border-rule py-5">
                      {/* the path down the page: a dot a step, full once you've opened it, a ring until then */}
                      <span className="relative flex w-8 shrink-0 justify-center" title={seen ? "You've opened this one" : undefined}>
                        {index < list.paperIds.length - 1 && <span aria-hidden="true" className="absolute -bottom-5 top-[22px] w-px bg-rule-strong" />}
                        <svg width="14" height="14" viewBox="0 0 14 14" role="img" aria-label={seen ? `${index + 1}, opened` : `${index + 1}`} className="relative mt-[7px]">
                          {seen ? <circle cx="7" cy="7" r="5" fill={p ? fieldMark(p.field) : "var(--color-paper)"} /> : <circle cx="7" cy="7" r="4.4" fill="var(--color-ink)" stroke={p ? fieldMark(p.field) : "var(--color-muted)"} strokeWidth="1.4" />}
                        </svg>
                      </span>
                      <div className="min-w-0 flex-1">
                        {p ? (
                          <>
                            <Link href={`/p/${p.slug}`} className="locus-title block w-fit max-w-full underline-offset-[5px] hover:underline">
                              <MathText inline text={p.title || "Untitled"} />
                            </Link>
                            <p className="locus-meta mt-2 text-muted">
                              {index + 1} · {p.authorName} · {p.field.toLowerCase()} · <span className="whitespace-nowrap">{day(p.publishedAt)}</span>
                            </p>
                          </>
                        ) : (
                          <p className="locus-meta text-muted">{Object.keys(papers).length || list.paperIds.length === 0 ? "a paper that's no longer here" : <Rose />}</p>
                        )}
                        {noting?.id === id ? (
                          <form
                            className="mt-2 flex max-w-xl gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void saveNote();
                            }}
                          >
                            <input className={INPUT} autoFocus value={noting.text} maxLength={LIST_LIMITS.note} onChange={(e) => setNoting({ id, text: e.target.value })} placeholder="why it's on the list, what to look for" aria-label="A note on this paper" />
                            <button type="submit" disabled={busy} className={BUTTON}>
                              {busy && <Rose label={null} />}
                              save
                            </button>
                          </form>
                        ) : (
                          list.notes[id] && <p className="mt-2 max-w-[60ch] text-[16.5px] italic leading-[1.5] text-soft">{list.notes[id]}</p>
                        )}
                        {mine && noting?.id !== id && dropping === id && (
                          <p className={`mt-2 ${HINT}`}>
                            % take {p ? <i>{p.title ? <MathText inline text={p.title} /> : "it"}</i> : "it"} off the list?{list.notes[id] ? " its note goes with it." : ""}{" "}
                            <button type="button" disabled={busy} className="locus-control text-error" onClick={() => drop(id)}>
                              yes, take it off
                            </button>
{" "}
                            <button type="button" className="locus-control" onClick={() => setDropping(null)}>
                              keep it
                            </button>
                          </p>
                        )}
                        {mine && noting?.id !== id && dropping !== id && (
                          <p className="mt-2 flex flex-wrap gap-2">
                            <button type="button" onClick={() => setNoting({ id, text: list.notes[id] ?? "" })} className="locus-control">
                              {list.notes[id] ? "change the note" : "+ a note"}
                            </button>
                            <button type="button" disabled={busy || index === 0} onClick={() => move(index, -1)} className="locus-control" aria-label="Move it earlier">
                              ↑ earlier
                            </button>
                            <button type="button" disabled={busy || index === list.paperIds.length - 1} onClick={() => move(index, 1)} className="locus-control" aria-label="Move it later">
                              ↓ later
                            </button>
                            <button type="button" disabled={busy} onClick={() => setDropping(id)} className="locus-control">
                              take it off
                            </button>
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {mine && (
              <div className="mt-8 max-w-xl">
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (link.trim()) void add();
                  }}
                >
                  <input className={INPUT} value={link} onChange={(e) => setLink(e.target.value)} placeholder="paste a paper's link to add it" aria-label="A paper's link" />
                  <button type="submit" disabled={busy || !link.trim()} className={BUTTON}>
                    {busy && <Rose label={null} />}
                    add
                  </button>
                </form>
                {error && <p className={`mt-2 ${ERROR}`}>{error}</p>}
                <p className={`mt-6 ${HINT}`}>
                  %{" "}
                  {sure ? (
                    <>
                      take the whole list down?{" "}
                      <button
                        type="button"
                        className="locus-control text-error"
                        onClick={() =>
                          run(async () => {
                            await deleteReadingList(list.id);
                            router.push("/lists");
                          })
                        }
                      >
                        yes, take it down
                      </button>
{" "}
                      <button type="button" className="locus-control" onClick={() => setSure(false)}>
                        keep it
                      </button>
                    </>
                  ) : (
                    <button type="button" className="locus-control" onClick={() => setSure(true)}>
                      take this list down
                    </button>
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </section>
    </main>
    </>
  );
}

export default function ListPage() {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader active="lists" />
          <main className="flex-1 bg-ink text-paper">
            <Rose size="page" className="mt-24" />
          </main>
        </>
      }
    >
      <Content />
    </Suspense>
  );
}
