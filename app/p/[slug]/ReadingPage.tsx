"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PaperPages from "@/components/PaperPages";
import PostMenu from "@/components/PostMenu";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import Discussion from "@/components/Discussion";
import BuildOnBox from "@/components/BuildOnBox";
import PostActions from "@/components/PostActions";
import OneTimeHint from "@/components/OneTimeHint";
import PaperReplay from "@/components/PaperReplay";
import PaperPresent from "@/components/PaperPresent";
import PaperExtras from "@/components/PaperExtras";
import SeminarBar from "@/components/SeminarBar";
import { FEATURES } from "@/lib/features";
import ReadingNow from "@/components/ReadingNow";
import ProofMap from "@/components/ProofMap";
import RefereeReports from "@/components/RefereeReports";
import PaperHistory from "@/components/PaperHistory";
import { journalsOfPaper, volumeOf, type Journal } from "@/lib/social/journals";
import { mapName, proofMap, type MapNode } from "@/lib/tex/proofmap";
import { paperNumber } from "@/lib/publications/number";
import { markSeen } from "@/lib/locus/seen";
import LocusMark from "@/components/LocusMark";
import { IdeaPost } from "@/components/FeedCards";
import { fieldColor, fieldHex } from "@/lib/fields";
import { getPaperPage, getPaperSource, listCitedBy, listPublications, type PaperPage, type PublicationSummary, getPaperOrigin } from "@/lib/publications";
import { texToPlain } from "@/lib/tex/plain";
import { listIdeas, type Idea } from "@/lib/ideas";
import { avatarsFor } from "@/lib/profile/avatar";
import { commentCountsFor } from "@/lib/social/comments";
import { endorsementsFor, postKey, setVote, type EndorseState, type Vote } from "@/lib/social/endorse";
import { mySaves, setSaved } from "@/lib/social/saves";
import { createClient } from "@/lib/supabase/client";
import { useFieldColors } from "@/lib/fieldColors";
import type { PaperOrigin } from "@/lib/documents/types";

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
const NOTE = "font-mono text-[12px] text-muted";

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
      <SiteHeader active="paper" />

      {publication === undefined && (
        <section className="mx-auto flex max-w-[1180px] items-center gap-4 px-6 py-24 lg:px-12">
          <LocusMark size={28} className="animate-[spin_5s_linear_infinite] text-accent" />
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
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const color = fieldColor(p.field);
  const local = useLocalDates();
  const mine = me !== null && me === p.authorId;
  const updated = p.updatedAt - p.publishedAt > 60_000;
  const download = `${p.pdfUrl}&download=${p.slug}.pdf`;
  const [wide, setWide] = useState(false); // the paper takes the whole width; the side notes step aside
  const [sectionPages, setSectionPages] = useState<(number | null)[]>([]); // where each section starts, once found in the text
  const [copied, setCopied] = useState(false);
  const [others, setOthers] = useState<PublicationSummary[]>([]); // other papers, for "more to read"
  const [number, setNumber] = useState<number | null>(null); // "locus, no. 143"
  const [origin, setOrigin] = useState<PaperOrigin | null>(null); // imported from arXiv: its license, and the original
  useEffect(() => {
    let cancelled = false;
    getPaperOrigin(p.id)
      .then((o) => !cancelled && setOrigin(o))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [p.id]);
  useEffect(() => {
    let cancelled = false;
    paperNumber(p)
      .then((n) => !cancelled && setNumber(n))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [p]);
  const margin = useMemo(() => ({ paperId: p.id, paperAuthorId: p.authorId, me }), [p.id, p.authorId, me]); // the notes in the paper's margins
  useEffect(() => markSeen(`paper:${p.id}`), [p.id]); // (opened: explored, for the fog on \locus)
  const [replaying, setReplaying] = useState(false); // \replay: the paper performing itself
  const [replayCopied, setReplayCopied] = useState(false);
  const [embedCopied, setEmbedCopied] = useState(false);
  // The proof map (its results and which lean on which, read from the source) and where each is in the pages.
  const [results, setResults] = useState<MapNode[]>([]);
  const [resultPages, setResultPages] = useState<(number | null)[]>([]);
  const [citedBy, setCitedBy] = useState<PublicationSummary[]>([]); // the papers here that cite this one
  const [inJournals, setInJournals] = useState<{ journal: Journal; issue: number; decidedAt: number }[]>([]);
  const [reportCount, setReportCount] = useState(0); // referee reports on it
  useEffect(() => {
    let cancelled = false;
    getPaperSource(p.slug)
      .then((source) => !cancelled && source && setResults(proofMap(source)))
      .catch(() => {});
    listCitedBy(p.slug)
      .then((list) => !cancelled && setCitedBy(list))
      .catch(() => {});
    if (FEATURES.journals)
      journalsOfPaper(p.id)
        .then((list) => !cancelled && setInJournals(list))
        .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [p.slug, p.id, p.updatedAt]);
  const resultNames = useMemo(() => results.map(mapName), [results]);
  const showMap = results.length >= 3 || results.some((r) => r.uses.length > 0);
  const [presenting, setPresenting] = useState(false); // \present: the paper as a talk
  // A link ending in ?replay (or ?present) opens straight into it.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    if (!asked.has("replay") && !asked.has("present")) return;
    const frame = requestAnimationFrame(() => (asked.has("replay") ? setReplaying(true) : setPresenting(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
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
  // The bookmark changes at once; if saving fails, it changes back.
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
      {/* the masthead: where this was published, and its number there */}
      <p className="mb-7 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-y border-rule py-2 font-mono text-[12px] tracking-[0.22em] text-muted">
        <span>
          <span className="text-accent">locus</span>
          {number !== null && <> · no. {number}</>} · {new Date(p.publishedAt).getFullYear()}
        </span>
        <span>research · ideas · discovery</span>
      </p>
      <header className="locus-rise border-l-2 border-[var(--field)] pl-5 md:pl-7">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 font-mono text-[13px]">
          <span>
            <span className="text-muted">{"\\paper"}</span>
            <span className="text-muted">[</span>
            <span style={{ color }}>{p.field.toLowerCase()}</span>
            <span className="text-muted">]</span>
          </span>
          <span className="flex items-baseline gap-1 text-muted">
            <span>
            {longDate(p.publishedAt, local)}
            {updated && <> · updated {longDate(p.updatedAt, local)}</>}
            {pages !== null && (
              <>
                {" "}
                · {pages} {pages === 1 ? "page" : "pages"}
              </>
            )}
            </span>
            {!mine && <PostMenu signedIn={me !== null} report={{ kind: "publication", targetId: p.id }} className="-my-3 -mr-3 self-center sm:-my-1.5 sm:-mr-2" />}
          </span>
        </div>
        <h1 className="mt-4 max-w-4xl text-[38px] leading-[1.1] text-paper md:text-[54px] md:leading-[1.06]">
          <MathText inline text={p.title} />
        </h1>
        <Link href={`/u/${p.authorId}`} className="mt-5 inline-flex items-center gap-2.5 text-[17px] text-soft transition-colors hover:text-paper">
          <Avatar url={avatars[p.authorId]} name={p.authorName} size={26} color={fieldColor(p.field)} seed={p.authorId} />
          {p.authorName}
        </Link>
        {/* an imported paper: where it came from, under what license (which asks for this credit), and the original */}
        {origin && (
          <p className="mt-3 font-mono text-[12.5px] leading-6 text-muted">
            % imported from{" "}
            <a href={`https://arxiv.org/abs/${origin.arxiv}`} target="_blank" rel="noopener noreferrer" className="text-soft underline underline-offset-4 hover:text-paper">
              arXiv:{origin.arxiv}
            </a>{" "}
            · under{" "}
            {origin.licenseUrl ? (
              <a href={origin.licenseUrl} target="_blank" rel="noopener noreferrer license" className="text-soft underline underline-offset-4 hover:text-paper">
                {origin.license}
              </a>
            ) : (
              <span className="text-soft">{origin.license}</span>
            )}
          </p>
        )}
        {/* the journals it has been accepted into */}
        {inJournals.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[16px] text-soft">
            {inJournals.map(({ journal, issue, decidedAt }) => (
              <span key={journal.id}>
                in{" "}
                <Link href={`/j/${journal.slug}`} className="italic text-paper underline-offset-4 hover:underline">
                  {journal.name}
                </Link>
                <span className="font-mono text-[12px] text-muted">
                  {" "}
                  vol. {volumeOf(journal, decidedAt)}, no. {issue}
                </span>
              </span>
            ))}
          </p>
        )}
        <PaperHistory paperId={p.id} updatedAt={p.updatedAt} />
      </header>

      {/* the abstract, the way the paper writes it */}
      {p.abstract && (
        <section className="mt-10 max-w-3xl">
          <p className="font-mono text-[12.5px]">
            <span className="text-hue-green">\begin</span>
            <span className="text-muted">{"{"}</span>
            <span className="text-hue-violet">abstract</span>
            <span className="text-muted">{"}"}</span>
          </p>
          <MathText text={p.abstract} className="my-3 whitespace-pre-line border-l border-rule pl-5 text-[17px] leading-8 text-soft" />
          <p className="font-mono text-[12.5px]">
            <span className="text-hue-green">\end</span>
            <span className="text-muted">{"{"}</span>
            <span className="text-hue-violet">abstract</span>
            <span className="text-muted">{"}"}</span>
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
          cite={number !== null ? { ...p, number } : p}
          save={{ on: saved, onToggle: toggleSave }}
          field={p.field}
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
        </div>
      </div>
      {building && (
        <div className="max-w-2xl">
          <BuildOnBox paper={p} signedIn={me !== null} onPosted={onIdea} />
        </div>
      )}

      {/* \replay: watch the paper being written */}
      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={() => setReplaying(true)}
          className="group flex items-center gap-3 border border-accent px-4 py-2 font-mono text-[13.5px] text-accent transition-colors hover:bg-accent hover:text-ink"
        >
          <span aria-hidden="true" className="text-[11px]">
            ▶
          </span>
          {"\\replay"}
          <span className="text-soft transition-colors group-hover:text-ink">watch this paper write itself</span>
        </button>
        <button
          type="button"
          onClick={() => {
            document.documentElement.requestFullscreen?.().catch(() => {}); // asked for here, while it's still your click
            setPresenting(true);
          }}
          title="Give this paper as a talk: full screen, arrow keys, a clock and a laser"
          className="border border-rule px-4 py-2 font-mono text-[13.5px] text-soft transition-colors hover:border-accent hover:text-accent"
        >
          {"\\present"}
        </button>
        <button
          type="button"
          className="font-mono text-[12px] text-muted underline-offset-4 transition-colors hover:text-paper hover:underline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`${window.location.origin}/p/${p.slug}?replay`);
              setReplayCopied(true);
              setTimeout(() => setReplayCopied(false), 1800);
            } catch {}
          }}
        >
          {replayCopied ? "link copied ✓" : "copy a link to the replay"}
        </button>
        <button
          type="button"
          title="Copy a snippet that shows this paper on another site"
          className="font-mono text-[12px] text-muted underline-offset-4 transition-colors hover:text-paper hover:underline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`<iframe src="${window.location.origin}/embed/p/${p.slug}" width="560" height="250" style="border:0;max-width:100%" loading="lazy" title="${texToPlain(p.title).replace(/"/g, "&quot;")}"></iframe>`);
              setEmbedCopied(true);
              setTimeout(() => setEmbedCopied(false), 1800);
            } catch {}
          }}
        >
          {embedCopied ? "snippet copied ✓" : "embed </>"}
        </button>
        <Link href={`/locus?at=paper:${p.id}`} title="Where this paper sits on the map of everything" className="font-mono text-[12px] text-muted underline-offset-4 transition-colors hover:text-paper hover:underline">
          find it on {"\\locus"}
        </Link>
      </div>
      <PaperExtras paper={p} me={me} className="mt-3" />
      {FEATURES.seminars && <SeminarBar paper={{ id: p.id, slug: p.slug, title: texToPlain(p.title), pdfUrl: p.pdfUrl }} stops={p.sections.flatMap((label, i) => (sectionPages[i] ? [{ label: texToPlain(label), page: sectionPages[i] as number }] : []))} me={me} className="mt-4" />}
      {/* the statements inside it, each with a card (a link and a picture) of its own */}
      {p.fragments.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 font-mono text-[12.5px] text-muted">
          <span className="mr-1">{"\\cards"}</span>
          {p.fragments.map((f, i) => (
            <Link
              key={i}
              href={`/p/${p.slug}/card/${i + 1}`}
              title="This statement by itself, with a link and a picture of its own"
              className="border border-rule px-2.5 py-1 text-soft transition-colors hover:border-accent hover:text-accent"
            >
              {f.kind === "theorem" ? `${f.env.toLowerCase()}${f.title ? `: ${texToPlain(f.title).slice(0, 28)}` : ""}` : "equation"} ↗
            </Link>
          ))}
          <span className="text-muted">% share one result without the whole paper</span>
        </p>
      )}
      {replaying && <PaperReplay slug={p.slug} title={texToPlain(p.title)} pdfUrl={p.pdfUrl} onClose={() => setReplaying(false)} />}
      {presenting && (
        <PaperPresent
          title={texToPlain(p.title)}
          pdfUrl={p.pdfUrl}
          stops={p.sections.flatMap((label, i) => (sectionPages[i] ? [{ label: texToPlain(label), page: sectionPages[i] as number }] : []))}
          onClose={() => setPresenting(false)}
        />
      )}
      <ReadingNow paperId={p.id} me={me} className="mt-3" />
      {/* what this page can do, pointed out once */}
      <OneTimeHint id="reader" className="mt-5">
        % reading on locus: the paper is part of the page, so just scroll.
        <br />% {p.sections?.length ? "press a section in \\contents to jump to it. " : ""}the bar above the paper zooms it, widens it, and fills the screen.
        <br />% the text is real: select it, copy it, or find in it with ⌘F.
      </OneTimeHint>
      {/* the proof map: its results, and which lean on which */}
      {showMap && (
        <details open={results.length <= 10} className="group mt-6 border border-rule px-4 py-3 sm:px-5">
          <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[12.5px] text-muted [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="inline-block text-accent transition-transform group-open:rotate-90">
              ›
            </span>
            <span className="text-paper">{"\\proofmap"}</span>
            <span>
              % {results.length} results, {results.reduce((sum, r) => sum + r.uses.length, 0)} dependencies. an arc joins a result to each one it cites.
            </span>
          </summary>
          <div className="mt-4 overflow-x-auto pb-1">
            <ProofMap nodes={results} pages={resultPages} onPick={(i) => resultPages[i] && document.getElementById(`page-${resultPages[i]}`)?.scrollIntoView({ behavior: "smooth", block: "start" })} />
          </div>
        </details>
      )}
      {/* the paper itself, part of the page; its contents and ★ figure keep you company beside it */}
      <div className={`mt-10 grid gap-x-10 gap-y-8 ${wide ? "" : "lg:grid-cols-[minmax(0,1fr)_250px]"}`}>
        <section aria-label="The paper" className="min-w-0">
          <PaperPages url={p.pdfUrl} title={texToPlain(p.title)} download={download} sections={p.sections} wide={wide} onWide={setWide} onPages={onPages} onSectionPages={setSectionPages} finds={resultNames} onFinds={setResultPages} margin={margin} />
          <p className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-rule pt-4 font-mono text-[12.5px] text-muted">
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
                      <span className="w-4 shrink-0 text-right tabular-nums text-muted">{i + 1}</span>
                      <span className="min-w-0 flex-1">{s.toLowerCase()}</span>
                      {at !== null && <span className="shrink-0 text-[11.5px] text-muted">p. {at}</span>}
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
            <dt className="text-muted">\field</dt>
            <dd style={{ color }}>{p.field.toLowerCase()}</dd>
            <dt className="text-muted">\date</dt>
            <dd className="text-soft">{shortDate(p.publishedAt, local)}</dd>
            {pages !== null && (
              <>
                <dt className="text-muted">\pages</dt>
                <dd className="text-soft">{pages}</dd>
              </>
            )}
            <dt className="text-muted">\buildson</dt>
            <dd className="text-soft">{ideas.length === 1 ? "1 idea" : `${ideas.length} ideas`}</dd>
            {reportCount > 0 && (
              <>
                <dt className="text-muted">\refereed</dt>
                <dd>
                  <a href="#referee" className="text-soft underline-offset-4 hover:text-accent hover:underline">
                    {reportCount === 1 ? "1 report" : `${reportCount} reports`} ↓
                  </a>
                </dd>
              </>
            )}
            {citedBy.length > 0 && (
              <>
                <dt className="text-muted">\citedby</dt>
                <dd className="text-soft">{citedBy.length === 1 ? "1 paper" : `${citedBy.length} papers`}</dd>
              </>
            )}
          </dl>
          {citedBy.length > 0 && (
            <nav aria-label="Cited by">
              <p className={NOTE}>% cited by</p>
              <ul className="mt-3 flex flex-col gap-2.5">
                {citedBy.slice(0, 8).map((c) => (
                  <li key={c.id} className="text-[15px] leading-snug">
                    <Link href={`/p/${c.slug}`} className="italic text-soft underline-offset-4 transition-colors hover:text-accent hover:underline">
                      <MathText inline text={c.title || "Untitled"} />
                    </Link>
                    <span className="block font-mono text-[11.5px] text-muted">{c.authorName}</span>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </aside>
      </div>

      {/* the ideas it started */}
      {ideas.length > 0 && (
        <section className="mt-16">
          <h2 className="font-mono text-[13px] text-muted">
            {"\\buildson"} <span className="text-muted">% {ideas.length === 1 ? "1 idea builds" : `${ideas.length} ideas build`} on this paper</span>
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
            {"\\more"} <span className="text-muted">% keep reading</span>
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
                            <span className="mt-0.5 block font-mono text-[12px] text-muted">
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

      {/* the referees' reports */}
      <RefereeReports paperId={p.id} paperAuthorId={p.authorId} me={me} onCount={setReportCount} />

      {/* the discussion, always open here */}
      <section id="discussion" className="mt-16 max-w-3xl scroll-mt-8">
        <h2 className="font-mono text-[13px] text-muted">
          {"\\discussion"} <span className="text-muted">% {comments === 0 ? "no comments yet" : comments === 1 ? "1 comment" : `${comments} comments`}</span>
        </h2>
        <div className="mt-2">
          <Discussion kind="paper" targetId={p.id} me={me} postAuthorId={p.authorId} onCount={onComments} />
        </div>
      </section>
    </article>
  );
}
