"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PaperPages from "@/components/PaperPages";
import ReportLink from "@/components/ReportLink";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import Discussion from "@/components/Discussion";
import BuildOnBox from "@/components/BuildOnBox";
import PostActions from "@/components/PostActions";
import OneTimeHint from "@/components/OneTimeHint";
import LogoMark from "@/components/LogoMark";
import { IdeaPost } from "@/components/FeedCards";
import { fieldColor, fieldHex } from "@/lib/fields";
import { getPaperPage, listPublications, type PaperPage, type PublicationSummary } from "@/lib/publications";
import { texToPlain } from "@/lib/tex/plain";
import { listIdeas, type Idea } from "@/lib/ideas";
import { avatarsFor } from "@/lib/profile/avatar";
import { commentCountsFor } from "@/lib/social/comments";
import { endorsementsFor, postKey, setVote, type EndorseState, type Vote } from "@/lib/social/endorse";
import { mySaves, setSaved } from "@/lib/social/saves";
import { createClient } from "@/lib/supabase/client";

// The reading page. Written like the paper's own LaTeX: a \paper[field] header with the field's bar,
// the title and author, the abstract between \begin{abstract} and \end{abstract}, the same actions as on
// Discover, then the paper itself as part of the page (its pages flow down it: components/PaperPages.tsx),
// its contents and ★ figure beside it,
// the ideas that build on it, the discussion, and more to read.
// The server reads the paper first (page.tsx) and hands it over as `initial`, so the page arrives with the
// paper in it; here it's read again in the browser (in case it changed a moment ago) and everything that
// moves wakes up: votes, the pdf, the discussion.

const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };
// Dates: the server writes them in UTC (it can't know your time zone); once the page is running in the browser
// they switch to your own, the same day Discover shows. (Writing local dates on the server would disagree with
// the browser and break hydration.)
const never = () => () => {};
const useLocalDates = () => useSyncExternalStore(never, () => true, () => false);
const longDate = (ms: number, local: boolean) =>
  new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: local ? undefined : "UTC" }).toLowerCase();
const shortDate = (ms: number, local: boolean) =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: local ? undefined : "UTC" }).toLowerCase();

const PRIMARY = "border border-accent bg-accent px-3 py-1.5 font-mono text-[13px] text-ink transition-colors hover:bg-transparent hover:text-accent";
const BUTTON = "border border-rule px-3 py-1.5 font-mono text-[13px] text-soft transition-colors hover:border-accent hover:text-accent";
const NOTE = "font-mono text-[12px] text-faint";

export default function ReadingPage({ slug, initial }: { slug: string; initial?: PaperPage }) {
  const [publication, setPublication] = useState<PaperPage | null | undefined>(initial); // undefined = loading
  const [loadError, setLoadError] = useState(""); // set when loading FAILED (different from not found)
  const [me, setMe] = useState<string | null>(null);
  const [endorse, setEndorse] = useState<EndorseState>(NO_ENDORSE);
  const [comments, setComments] = useState(0);
  const [ideas, setIdeas] = useState<Idea[]>([]); // ideas that build on this paper, newest first
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [building, setBuilding] = useState(false); // the "build on this" box is open
  const [pages, setPages] = useState<number | null>(null);

  // Read it again here: the server's copy can be a few minutes old. If this read fails but the server's worked, keep that.
  useEffect(() => {
    let cancelled = false;
    getPaperPage(slug)
      .then((p) => !cancelled && setPublication(p ?? null))
      .catch((err) => {
        console.error("[reading page] could not load publication:", err);
        if (!cancelled && !initial) {
          setLoadError(err?.message ?? String(err));
          setPublication(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, initial]);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setMe(data.session?.user.id ?? null))
      .catch(() => {});
  }, []);

  // Its score (and your vote), how many comments, and which ideas build on it.
  const id = publication?.id;
  const authorId = publication?.authorId;
  useEffect(() => {
    if (!id || !authorId) return;
    let cancelled = false;
    endorsementsFor([{ kind: "paper", id }], me)
      .then((r) => !cancelled && setEndorse(r[postKey("paper", id)] ?? NO_ENDORSE))
      .catch(() => {});
    commentCountsFor([{ kind: "paper", id }])
      .then((r) => !cancelled && setComments(r[postKey("paper", id)] ?? 0))
      .catch(() => {});
    listIdeas()
      .then((all) => {
        if (cancelled) return;
        const mine = all.filter((i) => i.buildsOn === id).sort((a, b) => b.createdAt - a.createdAt);
        setIdeas(mine);
        return avatarsFor([authorId, ...mine.map((i) => i.authorId)]).then((a) => !cancelled && setAvatars(a));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, authorId, me]);

  // Vote: the arrows change at once; if saving fails, they change back. Same arrow again = take it back.
  async function castVote(want: Vote) {
    if (!id) return;
    const before = endorse;
    const vote: Vote = before.vote === want ? 0 : want;
    const up = before.up - (before.vote === 1 ? 1 : 0) + (vote === 1 ? 1 : 0);
    const down = before.down - (before.vote === -1 ? 1 : 0) + (vote === -1 ? 1 : 0);
    setEndorse({ up, down, count: up - down, vote, mine: vote === 1 });
    try {
      await setVote("paper", id, vote);
    } catch {
      setEndorse(before);
    }
  }

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />

      {publication === undefined && (
        <section className="mx-auto flex max-w-[1180px] items-center gap-4 px-6 py-24 lg:px-12">
          <LogoMark size={28} className="animate-[spin_5s_linear_infinite] text-accent" />
          <p className={NOTE}>% opening the paper…</p>
        </section>
      )}

      {publication === null && (
        <section className="mx-auto max-w-[1180px] px-6 py-20 lg:px-12 lg:py-28">
          <p className="font-mono text-[13px] text-muted">{"\\paper"}</p>
          <h1 className="mt-4 text-[44px] leading-tight text-paper">{loadError ? "this paper couldn't be loaded." : "no paper here."}</h1>
          <p className="mt-4 max-w-xl text-[17px] leading-8 text-soft">{loadError || "it may have been unpublished, or the link is mistyped."}</p>
          <Link href="/" className="mt-6 inline-block font-mono text-[13px] text-accent underline-offset-4 hover:underline">
            {"\\discover"} →
          </Link>
        </section>
      )}

      {publication && (
        <Paper
          p={publication}
          me={me}
          endorse={endorse}
          onVote={castVote}
          comments={comments}
          onComments={setComments}
          ideas={ideas}
          avatars={avatars}
          building={building}
          onBuilding={setBuilding}
          onIdea={(idea) => {
            setIdeas((list) => [idea, ...list]);
            setBuilding(false);
          }}
          pages={pages}
          onPages={setPages}
        />
      )}

      <SiteFooter />
    </main>
  );
}

function Paper({
  p,
  me,
  endorse,
  onVote,
  comments,
  onComments,
  ideas,
  avatars,
  building,
  onBuilding,
  onIdea,
  pages,
  onPages,
}: {
  p: PaperPage;
  me: string | null;
  endorse: EndorseState;
  onVote: (v: Vote) => void;
  comments: number;
  onComments: (n: number) => void;
  ideas: Idea[];
  avatars: Record<string, string>;
  building: boolean;
  onBuilding: (open: boolean) => void;
  onIdea: (idea: Idea) => void;
  pages: number | null;
  onPages: (n: number) => void;
}) {
  const color = fieldColor(p.field);
  const local = useLocalDates();
  const mine = me !== null && me === p.authorId;
  const updated = p.updatedAt - p.publishedAt > 60_000;
  const download = `${p.pdfUrl}&download=${p.slug}.pdf`;
  const [wide, setWide] = useState(false); // the paper takes the whole width; the side notes step aside
  const [sectionPages, setSectionPages] = useState<(number | null)[]>([]); // where each section starts, once found in the text
  const [copied, setCopied] = useState(false);
  const [others, setOthers] = useState<PublicationSummary[]>([]); // other papers, for "more to read"
  const [saved, setSavedHere] = useState(false); // kept in your library
  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    mySaves(me)
      .then((all) => !cancelled && setSavedHere(all.has(postKey("paper", p.id))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [me, p.id]);
  // The ribbon changes at once; if saving fails, it changes back.
  async function toggleSave() {
    const on = !saved;
    setSavedHere(on);
    try {
      await setSaved("paper", p.id, on);
    } catch (e) {
      setSavedHere(!on);
      console.warn(e instanceof Error ? e.message : e);
    }
  }
  useEffect(() => {
    let cancelled = false;
    listPublications()
      .then((list) => !cancelled && setOthers(list.filter((x) => x.id !== p.id)))
      .catch(() => {}); // nothing more to suggest: the page is fine without it
    return () => {
      cancelled = true;
    };
  }, [p.id]);
  const byAuthor = others.filter((x) => x.authorId === p.authorId).slice(0, 3);
  const inField = others.filter((x) => x.field === p.field && x.authorId !== p.authorId).slice(0, 3);
  const toPage = (n: number) => document.getElementById(`page-${n}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const share = () =>
    navigator.clipboard
      ?.writeText(window.location.href.split("#")[0])
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});

  return (
    <article className="mx-auto max-w-[1180px] px-6 pb-24 pt-10 lg:px-12 lg:pt-14" style={{ "--field": color, "--tone": color } as CSSProperties}>
      {/* \paper[field] · date, the title and who wrote it, on the field's bar */}
      <header className="locus-rise border-l-2 border-[var(--field)] pl-5 md:pl-7">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-mono text-[13px]">
          <span>
            <span className="text-muted">{"\\paper"}</span>
            <span className="text-faint">[</span>
            <span style={{ color }}>{p.field.toLowerCase()}</span>
            <span className="text-faint">]</span>
          </span>
          <span className="text-faint">
            {longDate(p.publishedAt, local)}
            {updated && <> · updated {longDate(p.updatedAt, local)}</>}
            {pages !== null && (
              <>
                {" "}
                · {pages} {pages === 1 ? "page" : "pages"}
              </>
            )}
          </span>
        </div>
        <h1 className="mt-4 max-w-4xl text-[38px] leading-[1.1] text-paper md:text-[54px] md:leading-[1.06]">
          <MathText inline text={p.title} />
        </h1>
        <Link href={`/u/${p.authorId}`} className="mt-5 inline-flex items-center gap-2.5 text-[17px] text-soft transition-colors hover:text-paper">
          <Avatar url={avatars[p.authorId]} name={p.authorName} size={26} color={fieldHex(p.field)} />
          {p.authorName}
        </Link>
      </header>

      {/* the abstract, the way the paper writes it */}
      {p.abstract && (
        <section className="mt-10 max-w-3xl">
          <p className="font-mono text-[12.5px]">
            <span className="text-[#859900]">\begin</span>
            <span className="text-faint">{"{"}</span>
            <span className="text-[#6c71c4]">abstract</span>
            <span className="text-faint">{"}"}</span>
          </p>
          <MathText text={p.abstract} className="my-3 whitespace-pre-line border-l border-rule pl-5 text-[17px] leading-8 text-soft" />
          <p className="font-mono text-[12.5px]">
            <span className="text-[#859900]">\end</span>
            <span className="text-faint">{"{"}</span>
            <span className="text-[#6c71c4]">abstract</span>
            <span className="text-faint">{"}"}</span>
          </p>
        </section>
      )}

      {/* the same actions as on Discover; the pdf, and (for the author) a way back into the editor */}
      <div className="mt-9 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-rule py-1.5">
        <PostActions
          endorse={endorse}
          signedIn={me !== null}
          isMine={mine}
          onVote={onVote}
          discuss={{ count: comments, open: false, onToggle: () => document.getElementById("discussion")?.scrollIntoView({ behavior: "smooth", block: "start" }) }}
          buildOn={{ count: ideas.length, open: building, onToggle: () => onBuilding(!building) }}
          cite={p}
          save={{ on: saved, onToggle: toggleSave }}
        />
        <div className="flex items-center gap-2">
          {mine && p.documentId && (
            <Link href={`/documents/${p.documentId}`} className={BUTTON} title="Open it in the editor">
              {"\\edit"}
            </Link>
          )}
          <button type="button" onClick={share} className={BUTTON} title="Copy a link to this paper">
            {copied ? "copied ✓" : "\\share"}
          </button>
          <a href={download} className={PRIMARY} title="Download the PDF">
            ↓ .pdf
          </a>
          {!mine && <ReportLink kind="publication" targetId={p.id} small />}
        </div>
      </div>
      {building && (
        <div className="max-w-2xl">
          <BuildOnBox paper={p} signedIn={me !== null} onPosted={onIdea} />
        </div>
      )}

      {/* what this page can do, pointed out once */}
      <OneTimeHint id="reader" className="mt-8">
        % reading on locus: the paper is part of the page, so just scroll.
        <br />% {p.sections?.length ? "press a section in \\contents to jump to it. " : ""}the bar above the paper zooms it, widens it, and fills the screen.
        <br />% the text is real: select it, copy it, or find in it with ⌘F.
      </OneTimeHint>
      {/* the paper itself, part of the page; its contents and ★ figure keep you company beside it */}
      <div className={`mt-10 grid gap-x-10 gap-y-8 ${wide ? "" : "lg:grid-cols-[minmax(0,1fr)_250px]"}`}>
        <section aria-label="The paper" className="min-w-0">
          <PaperPages url={p.pdfUrl} title={texToPlain(p.title)} download={download} sections={p.sections} wide={wide} onWide={setWide} onPages={onPages} onSectionPages={setSectionPages} />
          <p className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-rule pt-4 font-mono text-[12.5px] text-faint">
            <span>% the end{pages !== null && ` · ${pages} ${pages === 1 ? "page" : "pages"}`}</span>
            <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="text-accent underline-offset-4 hover:underline">
              ↑ back to the top
            </button>
            <a href="#discussion" className="text-accent underline-offset-4 hover:underline">
              {"\\discussion"} ↓
            </a>
          </p>
        </section>

        {/* On phones this comes first: tap a section to jump into the paper. */}
        <aside className={`flex flex-col gap-9 max-lg:order-first lg:sticky lg:top-16 lg:self-start ${wide ? "lg:hidden" : ""}`}>
          {p.sections.length > 0 && (
            <nav aria-label="Contents">
              <p className={NOTE}>% contents</p>
              <ol className="mt-3 flex flex-col gap-2">
                {p.sections.map((s, i) => {
                  const at = sectionPages[i] ?? null;
                  const inner = (
                    <>
                      <span className="w-4 shrink-0 text-right tabular-nums text-faint">{i + 1}</span>
                      <span className="min-w-0 flex-1">{s.toLowerCase()}</span>
                      {at !== null && <span className="shrink-0 text-[11.5px] text-faint">p. {at}</span>}
                    </>
                  );
                  return (
                    <li key={i} className="font-mono text-[13px] leading-5 text-soft">
                      {at !== null ? (
                        <button type="button" onClick={() => toPage(at)} title={`Go to page ${at}`} className="flex w-full items-baseline gap-3 text-left transition-colors hover:text-accent">
                          {inner}
                        </button>
                      ) : (
                        <span className="flex items-baseline gap-3">{inner}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
          {p.featuredGraph && (
            <figure>
              <p className={NOTE}>% figure ★</p>
              <div className="mt-3 border border-rule bg-panel px-2 pb-1 pt-2">
                <GraphView graph={p.featuredGraph} color={fieldHex(p.field)} width={360} height={240} />
              </div>
              {p.featuredGraph.title && (
                <figcaption className="mt-2 text-[14px] leading-6 text-soft">
                  <span className="font-bold text-paper">figure.</span> <MathText inline text={p.featuredGraph.title} />
                </figcaption>
              )}
            </figure>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 font-mono text-[12.5px]">
            <dt className="text-faint">\field</dt>
            <dd style={{ color }}>{p.field.toLowerCase()}</dd>
            <dt className="text-faint">\date</dt>
            <dd className="text-soft">{shortDate(p.publishedAt, local)}</dd>
            {pages !== null && (
              <>
                <dt className="text-faint">\pages</dt>
                <dd className="text-soft">{pages}</dd>
              </>
            )}
            <dt className="text-faint">\buildson</dt>
            <dd className="text-soft">{ideas.length === 1 ? "1 idea" : `${ideas.length} ideas`}</dd>
          </dl>
        </aside>
      </div>

      {/* the ideas it started */}
      {ideas.length > 0 && (
        <section className="mt-16">
          <h2 className="font-mono text-[13px] text-muted">
            {"\\buildson"} <span className="text-faint">% {ideas.length === 1 ? "1 idea builds" : `${ideas.length} ideas build`} on this paper</span>
          </h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {ideas.map((idea) => (
              <IdeaPost key={idea.id} idea={idea} avatarUrl={avatars[idea.authorId]} date={shortDate(idea.createdAt, local)} />
            ))}
          </div>
        </section>
      )}

      {/* more to read: by the same author, and in the same field */}
      {(byAuthor.length > 0 || inField.length > 0) && (
        <section className="mt-16">
          <h2 className="font-mono text-[13px] text-muted">
            {"\\more"} <span className="text-faint">% keep reading</span>
          </h2>
          <div className="mt-4 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {[
              [`by ${p.authorName}`, byAuthor] as const,
              [`in ${p.field.toLowerCase()}`, inField] as const,
            ].map(
              ([label, list]) =>
                list.length > 0 && (
                  <div key={label}>
                    <p className={NOTE}>% {label}</p>
                    <ul className="mt-2 flex flex-col">
                      {list.map((x) => (
                        <li key={x.id}>
                          <Link href={`/p/${x.slug}`} className="group block border-l-2 py-2.5 pl-4 transition-colors hover:bg-panel" style={{ borderColor: fieldColor(x.field) }}>
                            <span className="block text-[18px] leading-snug text-paper underline-offset-4 group-hover:underline">
                              <MathText inline text={x.title} />
                            </span>
                            <span className="mt-0.5 block font-mono text-[12px] text-faint">
                              {x.authorName} · {shortDate(x.publishedAt, local)}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
            )}
          </div>
        </section>
      )}

      {/* the discussion, always open here */}
      <section id="discussion" className="mt-16 max-w-3xl scroll-mt-8">
        <h2 className="font-mono text-[13px] text-muted">
          {"\\discussion"} <span className="text-faint">% {comments === 0 ? "no comments yet" : comments === 1 ? "1 comment" : `${comments} comments`}</span>
        </h2>
        <div className="mt-2">
          <Discussion kind="paper" targetId={p.id} me={me} postAuthorId={p.authorId} onCount={onComments} />
        </div>
      </section>
    </article>
  );
}
