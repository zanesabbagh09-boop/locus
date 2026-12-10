"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import CrestMark from "@/components/Crest";
import MathText from "@/components/MathText";
import { BUTTON, ERROR, HINT, INPUT, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { fieldColor } from "@/lib/fields";
import { markSeen, seenSet } from "@/lib/locus/seen";
import { getPaperPage, getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { LIST_LIMITS, addToList, deleteReadingList, getReadingList, noteOnList, removeFromList, reorderList, updateReadingList, type ReadingList } from "@/lib/social/lists";
import { slugFromLink } from "@/lib/social/problems";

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

  useEffect(() => {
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
  }, [slug, attempt]);

  const mine = !!list && !!me && list.ownerId === me;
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
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="lists" />
      <section className="mx-auto max-w-[900px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        <p className="font-mono text-[13px] text-muted">
          <Link href="/lists" className="underline-offset-4 hover:text-paper hover:underline">
            {"\\lists"}
          </Link>{" "}
          / a reading list
        </p>
        {list === undefined && !failed && <Waiting className="mt-10">% fetching the list…</Waiting>}
        {failed && <LoadError what="the list" onRetry={retry} className="mt-10" />}
        {list === null && !failed && (
          <>
            <h1 className="mt-5 text-5xl leading-none">no such list.</h1>
            <p className={`mt-4 ${HINT}`}>% it may have been taken down.</p>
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
                    save
                  </button>
                  <button type="button" onClick={() => setEditing(null)} className={SMALL}>
                    never mind
                  </button>
                </p>
              </div>
            ) : (
              <>
                <h1 className="mt-5 text-4xl leading-[1.06] md:text-6xl">{list.title}</h1>
                <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[13px] text-muted">
                  <CrestMark seed={list.ownerId} size={22} />
                  <Link href={`/u/${list.ownerId}`} className="text-soft underline-offset-4 hover:text-paper hover:underline">
                    {list.ownerName}
                  </Link>
                  · {day(list.createdAt)} · {list.paperIds.length} {list.paperIds.length === 1 ? "paper" : "papers"}
                  {known.length > 0 && done > 0 && ` · you've opened ${done} of ${known.length}`}
                </p>
                {list.about && <p className="mt-5 max-w-2xl whitespace-pre-wrap text-[19px] leading-8 text-soft">{list.about}</p>}
              </>
            )}
            <p className="mt-6 flex flex-wrap items-center gap-3">
              {next && papers[next] && (
                <Link href={`/p/${papers[next].slug}`} className={PRIMARY}>
                  {done > 0 && done < known.length ? "go on reading →" : "start reading →"}
                </Link>
              )}
              {list.paperIds.length > 0 && (
                <Link href={`/locus?at=${encodeURIComponent(`list:${list.id}`)}&stars=1`} className={BUTTON} title="This list as a vine on the map of everything">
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
              <p className="mt-10 text-[18px] text-soft">{mine ? "Nothing on it yet. Add the first paper below, or from any paper's page." : "Nothing on it yet."}</p>
            ) : (
              <ol className="mt-10 border-y border-rule">
                {list.paperIds.map((id, index) => {
                  const p = papers[id];
                  const seen = read.has(`paper:${id}`);
                  return (
                    <li key={id} className="flex gap-4 border-b border-rule py-4 last:border-b-0">
                      <span className={`w-8 shrink-0 pt-0.5 text-right font-mono text-[15px] tabular-nums ${seen ? "text-accent" : "text-muted"}`} title={seen ? "You've opened this one" : undefined}>
                        {seen ? "✓" : `${index + 1}.`}
                      </span>
                      <div className="min-w-0 flex-1">
                        {p ? (
                          <>
                            <Link href={`/p/${p.slug}`} className="text-[21px] leading-snug text-paper underline-offset-4 hover:underline">
                              <MathText inline text={p.title || "Untitled"} />
                            </Link>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[12px] text-muted">
                              <span className="h-2 w-2 rounded-full" style={{ background: fieldColor(p.field) }} />
                              {p.authorName} · {p.field.toLowerCase()} · {day(p.publishedAt)}
                            </p>
                          </>
                        ) : (
                          <p className="text-[18px] text-muted">{Object.keys(papers).length || list.paperIds.length === 0 ? "a paper that's no longer here" : "…"}</p>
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
                              save
                            </button>
                          </form>
                        ) : (
                          list.notes[id] && <p className="mt-2 max-w-2xl border-l-2 border-rule-strong pl-3 text-[16.5px] italic leading-7 text-soft">{list.notes[id]}</p>
                        )}
                        {mine && noting?.id !== id && dropping === id && (
                          <p className={`mt-2 ${HINT}`}>
                            % take {p ? <i>{p.title ? <MathText inline text={p.title} /> : "it"}</i> : "it"} off the list?{list.notes[id] ? " its note goes with it." : ""}{" "}
                            <button type="button" disabled={busy} className="text-error underline-offset-4 hover:underline disabled:opacity-40" onClick={() => drop(id)}>
                              yes, take it off
                            </button>{" "}
                            ·{" "}
                            <button type="button" className="underline-offset-4 hover:text-paper hover:underline" onClick={() => setDropping(null)}>
                              keep it
                            </button>
                          </p>
                        )}
                        {mine && noting?.id !== id && dropping !== id && (
                          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                            <button type="button" onClick={() => setNoting({ id, text: list.notes[id] ?? "" })} className={SMALL}>
                              {list.notes[id] ? "change the note" : "+ a note"}
                            </button>
                            <button type="button" disabled={busy || index === 0} onClick={() => move(index, -1)} className={SMALL} aria-label="Move it earlier">
                              ↑ earlier
                            </button>
                            <button type="button" disabled={busy || index === list.paperIds.length - 1} onClick={() => move(index, 1)} className={SMALL} aria-label="Move it later">
                              ↓ later
                            </button>
                            <button type="button" disabled={busy} onClick={() => setDropping(id)} className={SMALL}>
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
                        className="text-error underline-offset-4 hover:underline"
                        onClick={() =>
                          run(async () => {
                            await deleteReadingList(list.id);
                            router.push("/lists");
                          })
                        }
                      >
                        yes, take it down
                      </button>{" "}
                      ·{" "}
                      <button type="button" className="underline-offset-4 hover:underline" onClick={() => setSure(false)}>
                        keep it
                      </button>
                    </>
                  ) : (
                    <button type="button" className="underline-offset-4 hover:text-paper hover:underline" onClick={() => setSure(true)}>
                      take this list down
                    </button>
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

export default function ListPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ink" />}>
      <Content />
    </Suspense>
  );
}
