"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type MouseEvent as Press } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import PaperPages, { type Place } from "@/components/PaperPages";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import Discussion from "@/components/Discussion";
import CiteBox from "@/components/CiteBox";
import BuildOnBox from "@/components/BuildOnBox";
import PaperReplay from "@/components/PaperReplay";
import PaperPresent from "@/components/PaperPresent";
import SeminarBar from "@/components/SeminarBar";
import { FEATURES } from "@/lib/features";
import ReadingNow from "@/components/ReadingNow";
import ProofMap from "@/components/ProofMap";
import RefereeReports from "@/components/RefereeReports";
import PaperHistory from "@/components/PaperHistory";
import DotFrame from "@/components/dots/DotFrame";
import CalmPaper, { type Fold } from "@/components/calm/CalmPaper";
import QuietActions, { copyText, MENU_ITEM } from "@/components/calm/QuietActions";
import DotGlyph, { GlyphKey } from "@/components/dots/DotGlyph";
import LinksHere from "./LinksHere";
import { glyphOfSummary, sectionCount, tally, type Glyph, type Mark } from "@/lib/dots/glyph";
import { abstractFrom } from "@/lib/tex/abstract";
import { say } from "@/lib/say";
import { headings, type Heading } from "@/lib/tex/headings";
import { useHeldHash } from "@/lib/useHeldHash";
import { useGlyph } from "@/lib/dots/useGlyph";
import { useDemo } from "@/lib/dots/useDemo";
import { journalsOfPaper, volumeOf, type Journal } from "@/lib/social/journals";
import { mapName, proofMap, type MapNode } from "@/lib/tex/proofmap";
import { paperNumber } from "@/lib/publications/number";
import { markOpened } from "@/lib/social/opened";
import { fieldColor, fieldHex, fieldMark, documentPaint, fieldsOf } from "@/lib/fields";
import { PLAIN } from "@/components/calm/Teaser";
import { getPaperPage, getPaperSource, type PaperPage, getPaperOrigin, getPaperLicense } from "@/lib/publications";
import { LINKS_SHOWN, MORE_SHOWN, NO_LINKS, NO_NEXT, paperLinks, paperNext, type PaperLinks, type PaperNext } from "@/lib/publications/links";
import type { PaperVersion } from "@/lib/publications/versions";
import { licenseOf } from "@/lib/settings";
import { trackDownload, trackPaperPage } from "@/lib/track/client";
import { texToPlain } from "@/lib/tex/plain";
import { countWords, readingMinutes } from "@/lib/tex/words";
import type { Idea } from "@/lib/ideas";
import { avatarsFor } from "@/lib/profile/avatar";
import { commentCountsFor } from "@/lib/social/comments";
import { endorsementsFor, postKey, setVote, type EndorseState, type Vote } from "@/lib/social/endorse";
import { createClient } from "@/lib/supabase/client";
import { useFieldColors } from "@/lib/fieldColors";
import type { PaperOrigin } from "@/lib/documents/types";
import Waiting from "@/components/Waiting";
import When from "@/components/When";
import { whatWentWrong } from "@/lib/wrong";

// The reading page: everything a paper's page knows and does. How it's laid out is components/calm/CalmPaper.tsx: the
// paper opens like an article, and what's known about it (its contents and map, how to cite it, what links here:
// LinksHere.tsx, its versions, the referees' reports) sits in rows under it.
// The server reads the paper first (page.tsx) and hands it over as `initial`, so the page arrives with the paper in
// it; here it's read again in the browser (in case it changed a moment ago) and everything that moves wakes up.
// However much links to a paper, the page asks for counts and the first few rows (lib/publications/links.ts).
// ?demo=<n>, in development: the paper as it would be with n things linking to it, made up and marked "(sample)".

const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };

const smooth = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const tidy = (s: string) => texToPlain(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export default function ReadingPage({ slug, initial, glyph, words }: { slug: string; initial?: PaperPage; glyph?: Glyph | null; words?: number }) {
  const [publication, setPublication] = useState<PaperPage | null | undefined>(initial); // undefined = loading
  const [loadError, setLoadError] = useState(""); // set when loading FAILED (different from not found)
  const [me, setMe] = useState<string | null>(null);
  const [endorse, setEndorse] = useState<EndorseState>(NO_ENDORSE);
  const [comments, setComments] = useState(0);
  const [avatar, setAvatar] = useState<string | undefined>(undefined); // the author's picture

  // Read it again here: the server's copy can be a few minutes old. If this read fails but the server's worked, keep that.
  useEffect(() => {
    let cancelled = false;
    getPaperPage(slug)
      // (a paper stored without an abstract: the server found one in its source; keep it rather than show its opening
      // lines until this page has read the source too, which jumped the page by the difference for a frame)
      .then((p) => !cancelled && setPublication(p ? (p.abstract.trim() || p.id !== initial?.id ? p : { ...p, abstract: initial.abstract }) : null))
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

  const [meKnown, setMeKnown] = useState(false); // (the dashboard doesn't count the author: wait to know who this is)
  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setMe(data.session?.user.id ?? null))
      .catch(() => {})
      .finally(() => setMeKnown(true));
  }, []);

  // Its score (and your vote), how many comments, and its author's picture.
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
    avatarsFor([authorId])
      .then((a) => !cancelled && setAvatar(a[authorId]))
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
    } catch (e) {
      say(whatWentWrong(e, "that vote didn't go through", "you can't vote on this"), undefined, true);
      setEndorse(before);
    }
  }

  return (
    <>
      <SiteHeader active="paper" />
      <main className="locus-read min-h-dvh flex-1 bg-ink text-paper">
        {publication === undefined && (
          <section className="locus-wrap py-24">
            <Waiting>% opening the paper…</Waiting>
          </section>
        )}

        {publication === null && (
          <section className="locus-wrap locus-section">
            <h1 className="locus-head mt-4">{loadError ? "this paper couldn't be loaded." : "no paper here."}</h1>
            <p className="locus-copy mt-4">{loadError || "unpublished, or a mistyped link."}</p>
            <p className="mt-4">
              <Link href="/discover" className="locus-link locus-meta font-mono">
                {"\\discover"}
              </Link>
            </p>
          </section>
        )}

        {publication && <Paper key={publication.id} glyph={publication.id === initial?.id ? glyph : null} words={publication.id === initial?.id ? words : undefined} meKnown={meKnown} p={publication} me={me} endorse={endorse} onVote={castVote} comments={comments} onComments={setComments} avatar={avatar} />}
      </main>
    </>
  );
}

function Paper({
  p,
  glyph: served,
  words: counted,
  me,
  meKnown,
  endorse,
  onVote,
  comments,
  onComments,
  avatar,
}: {
  p: PaperPage;
  glyph?: Glyph | null; // read on the server, when it could be
  words?: number; // …and counted there
  me: string | null;
  meKnown: boolean;
  endorse: EndorseState;
  onVote: (v: Vote) => void;
  comments: number;
  onComments: (n: number) => void;
  avatar: string | undefined;
}) {
  useHeldHash(/^page-/); // (a page of the PDF finds its own place: components/PaperPages.tsx)
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const color = fieldColor(p.field);
  const demo = useDemo(); // ?demo=<n>, in development: made-up links, neighbours and versions
  const sample = demo !== null;
  const mine = me !== null && me === p.authorId;
  // For its author's dashboard (lib/track/client.ts): this open, how far it was read, and PDF downloads. Never the
  // author's own visits; nothing that says who the reader is.
  const paperId = p.id;
  const paperAuthor = p.authorId;
  useEffect(() => {
    if (!meKnown) return;
    const stop = trackPaperPage(paperId, paperAuthor, mine, () => document.getElementById("paper-end"));
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (a && /[?&]download=/.test(a.getAttribute("href") ?? "") && !mine) trackDownload(paperId);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      stop();
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, [meKnown, mine, paperId, paperAuthor]);
  const updated = p.updatedAt - p.publishedAt > 60_000;
  const download = `${p.pdfUrl}&download=${p.slug}.pdf`;
  const [pages, setPages] = useState<number | null>(null);
  const [places, setPlaces] = useState<(Place | null)[]>([]); // where each section starts, once found in the text
  const sectionPages = useMemo(() => places.map((at) => at?.page ?? null), [places]);
  // Its headings, numbered as LaTeX does: read from its source, and until that's here, the titles kept with it.
  const [heads, setHeads] = useState<Heading[] | null>(null);
  const sections = useMemo(() => heads ?? p.sections.map((title) => ({ title, level: 1, number: "" })), [heads, p.sections]);
  const [building, setBuilding] = useState<"top" | "end" | null>(null); // the box to build on it: under its actions, or at its end, wherever it was asked for
  const [number, setNumber] = useState<number | null>(null); // "no. 143"
  const [origin, setOrigin] = useState<PaperOrigin | null>(null); // imported from arXiv: its license, and the original
  const [license, setLicense] = useState<string | null>(null); // the license its author published it under (\settings → \writing)
  useEffect(() => {
    let cancelled = false;
    getPaperOrigin(p.id)
      .then((o) => !cancelled && setOrigin(o))
      .catch(() => {});
    getPaperLicense(p.id)
      .then((l) => !cancelled && setLicense(l))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [p.id]);
  const shownLicense = origin ? null : licenseOf(license); // (an imported paper shows arXiv's license instead)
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
  useEffect(() => markOpened("paper", p.id), [p.id]); // (\later greys what you've opened)
  const [replaying, setReplaying] = useState(false); // \replay: the paper performing itself
  // The proof map (its results and which lean on which, read from the source) and where each is in the pages.
  const [results, setResults] = useState<MapNode[]>([]);
  const [resultPages, setResultPages] = useState<(number | null)[]>([]);
  const [words, setWords] = useState(counted); // in its body: how long it takes to read (the server has counted them, when it could)
  const [written, setWritten] = useState(""); // the abstract in its source, for a paper stored without one
  const [inJournals, setInJournals] = useState<{ journal: Journal; issue: number; decidedAt: number }[]>([]);
  const [reportCount, setReportCount] = useState(0); // referee reports on it
  useEffect(() => {
    let cancelled = false;
    getPaperSource(p.slug)
      .then((source) => {
        if (cancelled || !source) return;
        setResults(proofMap(source));
        setHeads(headings(source));
        setWritten(abstractFrom(source));
        setWords(countWords(source));
      })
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
  // What links here, what to read next, and (in the demo) a made-up history. Each is a count and a first page.
  const [links, setLinks] = useState<PaperLinks>(NO_LINKS);
  const [next, setNext] = useState<PaperNext>(NO_NEXT);
  const [versions, setVersions] = useState<PaperVersion[] | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && demo !== null) {
      import("@/lib/dots/demo")
        .then((made) => {
          if (cancelled) return;
          const now = Date.now();
          setLinks(made.samplePaperLinks(p, demo, now, LINKS_SHOWN));
          setNext(made.samplePaperNext(p, demo, MORE_SHOWN));
          setVersions(made.samplePaperVersions(p, demo, now));
        })
        .catch(() => {});
    } else {
      paperLinks(p)
        .then((read) => !cancelled && setLinks(read))
        .catch(() => {});
      paperNext(p)
        .then((read) => !cancelled && setNext(read))
        .catch(() => {}); // nothing more to suggest: the page is fine without it
    }
    return () => {
      cancelled = true;
    };
  }, [p, demo]);
  const onIdea = (idea: Idea) => {
    setLinks((l) => ({ ...l, ideas: [idea, ...l.ideas].slice(0, LINKS_SHOWN), ideasCount: l.ideasCount + 1 }));
    setBuilding(null);
    say("shared. it's under this paper now", { label: "see it", href: `/discover#post-${idea.id}` });
  };
  const openBuild = () => {
    setBuilding("end");
    requestAnimationFrame(() => document.getElementById("build")?.scrollIntoView({ behavior: smooth(), block: "center" }));
  };

  // The map: the paper's glyph, read from its LaTeX; until it's here, what the page already knows of it.
  const read = useGlyph(p.id, p.updatedAt);
  const glyph = useMemo(() => read ?? served ?? glyphOfSummary(p.sections ?? [], p.fragments ?? []), [read, served, p.sections, p.fragments]);
  const mapped = glyph.rows.length > 1 || (glyph.rows[0]?.marks.length ?? 0) > 0; // (one unnamed row with nothing in it is no map)
  // Which of the paper's sections each row of the glyph is. They are the same titles read two ways: by place when the
  // two lists line up, otherwise by name.
  const rowSection = useMemo(() => {
    const opening = glyph.rows.length > 1 && glyph.rows[0].title === "" ? 1 : 0;
    if (glyph.rows.length - opening === sections.length) return glyph.rows.map((_, r) => (r - opening >= 0 ? r - opening : null));
    const found: (number | null)[] = [];
    let from = 0;
    for (const row of glyph.rows) {
      const want = tidy(row.title);
      const at = want ? sections.findIndex(({ title }, j) => j >= from && tidy(title) === want) : -1;
      found.push(at >= 0 ? at : null);
      if (at >= 0) from = at + 1;
    }
    return found;
  }, [glyph, sections]);
  // The page a mark is on: a statement's own page when the proof map found every statement the glyph counts;
  // otherwise the page its section starts on. null when that isn't known (yet).
  const statementsIn = useMemo(() => glyph.rows.map((row) => [...row.marks].filter((m) => m === "t").length), [glyph]);
  const statementsBefore = useMemo(() => statementsIn.map((_, r) => statementsIn.slice(0, r).reduce((sum, n) => sum + n, 0)), [statementsIn]);
  const statements = statementsIn.reduce((sum, n) => sum + n, 0);
  const pageOf = useCallback(
    (row: number, index: number): number | null => {
      const marks = glyph.rows[row]?.marks ?? "";
      if (marks[index] === "t" && statements === results.length) {
        const nth = statementsBefore[row] + [...marks.slice(0, index)].filter((m) => m === "t").length;
        if (resultPages[nth]) return resultPages[nth];
      }
      const section = rowSection[row];
      if (section === null || section === undefined) return row === 0 && pages !== null ? 1 : null;
      return sectionPages[section] ?? null;
    },
    [glyph, statements, statementsBefore, results.length, resultPages, rowSection, sectionPages, pages],
  );
  // Only a statement has a page of its own; any other mark is found by its section ("from p. 4").
  const exact = useCallback((row: number, index: number) => (glyph.rows[row]?.marks ?? "")[index] === "t" && statements === results.length, [glyph, statements, results.length]);
  const where = useCallback((row: number, index: number) => ((n) => (n ? `${exact(row, index) ? "" : "from "}p. ${n}` : null))(pageOf(row, index)), [pageOf, exact]);
  const [went, setWent] = useState(""); // where the last press on the map went, said under it
  // A jump into the paper is a real one (the address changes), so Back returns to where it was pressed and Tab
  // goes on from the page; the page it lands on is ringed for a moment.
  const jump = (page: number | null) => {
    const id = page ? `page-${page}` : "paper";
    const el = document.getElementById(id);
    if (!el) return;
    if (window.location.hash === `#${id}`) el.scrollIntoView({ block: "start" });
    else window.location.hash = id;
    el.dataset.arrived = "";
    window.setTimeout(() => delete el.dataset.arrived, 1600);
  };
  const pick = (row: number, index: number, mark: Mark) => {
    const page = pageOf(row, index);
    jump(page);
    const name = glyph.rows[row]?.title.toLowerCase() || "the opening";
    const at = page ? `, p. ${page}` : "";
    setWent(exact(row, index) ? `${{ t: "a statement", e: "an equation", f: "a figure", c: "a citation" }[mark]} in ${name}${at}` : `${name}${at}`);
  };
  // What the map holds, in words, for whoever can't see it.
  const held = tally(glyph);
  const mapSays = [
    ...(sectionCount(glyph) > 0 ? [`${sectionCount(glyph)} ${sectionCount(glyph) === 1 ? "section" : "sections"}`] : []),
    ...(["t", "e", "f", "c"] as Mark[]).flatMap((m) => (held[m] ? [`${held[m]} ${{ t: "statement", e: "equation", f: "figure", c: "citation" }[m]}${held[m] === 1 ? "" : "s"}`] : [])),
  ].join(", ");
  // Its abstract: the stored one, or the one in its source (the server reads that too: lib/publications/server.ts).
  const abstract = p.abstract.trim() || written;

  // The contents: each section a link to where it starts, once that's been found in the text.
  const numbered = sections.some((s) => s.number);
  const deep = sections.some((s) => s.number.length > 1);
  // (the address says which page, and works as a plain link; pressed here, it goes on down to the heading itself)
  const goTo = (e: Press, at: Place) => {
    const page = document.getElementById(`page-${at.page}`);
    if (!page || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (window.location.hash !== `#page-${at.page}`) window.history.pushState(null, "", `#page-${at.page}`);
    const box = page.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + box.top + box.height * at.y - 88 });
  };
  const contents = (
    <ol className="border-b border-rule">
      {sections.map((s, i) => {
        const at = places[i] ?? null;
        const inner = (
          <>
            {numbered && <span className={`${deep ? "w-9" : "w-5"} shrink-0 tabular-nums text-muted`}>{s.number}</span>}
            <span className={`min-w-0 flex-1 ${s.level > 1 ? "text-muted" : ""}`}>{texToPlain(s.title).toLowerCase()}</span>
            {at !== null && <span className="shrink-0 text-muted">p. {at.page}</span>}
          </>
        );
        return (
          <li key={i} className="locus-meta border-t border-rule leading-5 text-soft">
            {at !== null ? (
              <a href={`#page-${at.page}`} onClick={(e) => goTo(e, at)} className="flex items-baseline gap-2 py-2 transition-colors hover:text-paper max-lg:py-3">
                {inner}
              </a>
            ) : (
              <span className="flex items-baseline gap-2 py-2 max-lg:py-3">{inner}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
  // What's inside, under the actions: its section titles in its color, as its story on Discover lists them, each going to its place.
  const told = sections.flatMap((s, i) => (s.level === 1 && s.title.trim() && !PLAIN.test(s.title.trim()) ? [{ title: s.title, at: places[i] ?? null }] : [])).slice(0, 8);
  const inside = told.length > 1 && (
    <nav aria-label="What's inside">
      <ul className="tease-inside paper-inside">
        {told.map(({ title, at }, i) => (
          <li key={i}>
            {at ? (
              <a href={`#page-${at.page}`} onClick={(e) => goTo(e, at)}>
                <MathText inline text={title} />
              </a>
            ) : (
              <span>
                <MathText inline text={title} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
  // Its ★ figure, drawn at the size it's shown at (so its numbers stay readable).
  const figure = p.featuredGraph && (
    <DotFrame caption="figure ★">
      <GraphView graph={p.featuredGraph} color={fieldHex(p.field)} width={300} height={200} />
      {p.featuredGraph.title && (
        <p className="mt-2 text-[15px] leading-snug text-soft">
          <MathText inline text={p.featuredGraph.title} />
        </p>
      )}
    </DotFrame>
  );
  const stops = sections.flatMap(({ title }, i) => (sectionPages[i] ? [{ label: texToPlain(title), page: sectionPages[i] as number }] : []));
  const licensed = shownLicense && (
    shownLicense.url ? (
      <a href={shownLicense.url} target="_blank" rel="noopener noreferrer license" className="underline underline-offset-4">
        {shownLicense.label}
      </a>
    ) : (
      `© ${new Date(p.publishedAt).getUTCFullYear()} ${p.authorName}, ${shownLicense.label}`
    )
  );

  const present = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    setPresenting(true);
  };
  const linked = links.citesCount + links.citedByCount + links.ideasCount;
  const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const folds: Fold[] = [
    ...(sections.length > 0 || mapped
      ? [{
          id: "contents",
          title: "contents and map",
          note: sections.length > 0 ? plural(sections.length, "section") : null,
          body: (
            <>
              {sections.length > 0 && <nav aria-label="Contents">{contents}</nav>}
              {mapped && (
                <div className="mt-8">
                  <p className="calm-small mb-4">each dot is something in the paper. press one to go to it.</p>
                  <DotGlyph large glyph={glyph} color={fieldMark(p.field)} label={`The map of ${texToPlain(p.title)}: ${mapSays}`} onPick={pick} where={where} />
                  <GlyphKey glyph={{ ...glyph, pages: null }} color={fieldMark(p.field)} className="mt-4" />
                  <p role="status" className="calm-small mt-2 min-h-[1.5em]">{went && `went to ${went}.`}</p>
                </div>
              )}
            </>
          ),
        }]
      : []),
    { id: "cite", title: "cite this paper", note: null, body: <CiteBox paper={number !== null ? { ...p, number } : p} citedBy={links.citedByCount} /> },
    {
      id: "links",
      title: "citations and family tree",
      note: linked > 0 ? plural(linked, "link") : "none yet",
      body: (
        <>
          <LinksHere paper={p} links={links} sample={sample} onBuild={openBuild} />
          <Link href={`/p/${p.slug}/tree`} className="calm-act underline underline-offset-4">
            see the whole tree
          </Link>
        </>
      ),
    },
    { id: "versions", title: "versions", note: updated ? <>updated <When at={p.updatedAt} /></> : "the first", body: <PaperHistory paperId={p.id} updatedAt={p.updatedAt} color={fieldMark(p.field)} sample={versions} /> },
    ...(showMap ? [{ id: "results", title: "how its results fit together", note: plural(results.length, "result"), body: <div className="overflow-x-auto"><ProofMap nodes={results} pages={resultPages} onPick={(i) => resultPages[i] && jump(resultPages[i])} /></div> }] : []),
    ...(p.fragments.length > 0
      ? [{
          id: "cards",
          title: "statements to share",
          note: p.fragments.length,
          body: (
            <ul className="columns-1 gap-8 sm:columns-2">
              {p.fragments.map((f, i) => (
                <li key={i}>
                  <Link href={`/p/${p.slug}/card/${i + 1}`} className="calm-act max-w-full underline decoration-rule-strong underline-offset-4">
                    <span className="truncate leading-normal">{f.kind === "theorem" ? `${f.env.toLowerCase()}${f.title ? `: ${texToPlain(f.title)}` : ""}` : `equation ${i + 1}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ),
        }]
      : []),
    ...(p.featuredGraph ? [{ id: "figure", title: "its figure", note: null, body: figure }] : []),
    { id: "referee", title: "referee reports", note: reportCount > 0 ? reportCount : "none yet", body: <RefereeReports paperId={p.id} paperAuthorId={p.authorId} me={me} onCount={setReportCount} /> },
    {
      id: "more",
      title: "source, license and sharing",
      note: null,
      body: (
        <div className="calm-sum flex flex-col items-start">
          {licensed && <p>{licensed}</p>}
          {number !== null && <p>no. {number} on locus</p>}
          {words !== undefined && <p>{plural(words, "word")}</p>}
          {inJournals.map(({ journal, issue, decidedAt }) => (
            <p key={journal.id}>
              in <Link href={`/j/${journal.slug}`} className="underline underline-offset-4">{journal.name}</Link>, vol. {volumeOf(journal, decidedAt)}, no. {issue}
            </p>
          ))}
          <a href={`/p/${p.slug}/source`} className="calm-act underline underline-offset-4">its latex source</a>
          <button type="button" className="calm-act underline underline-offset-4" onClick={() => void copyText(`${window.location.origin}/p/${p.slug}?replay`, "the replay's link")}>copy a link to the replay</button>
          <button type="button" className="calm-act underline underline-offset-4" onClick={() => void copyText(`<iframe src="${window.location.origin}/embed/p/${p.slug}" width="560" height="250" style="border:0;max-width:100%" loading="lazy" title="${texToPlain(p.title).replace(/"/g, "&quot;")}"></iframe>`, "embed")}>copy an embed for another site</button>
        </div>
      ),
    },
  ];
  return (
    <article data-page-key={`paper:${p.id}`} className="calm" style={{ "--field": color, ...documentPaint(p.id, fieldsOf(p)) } as CSSProperties}>
      <CalmPaper
        p={p}
        me={me}
        mine={mine}
        avatar={avatar}
        color={color}
        abstract={abstract || p.excerpt.replace(/\s+\S*…$/, "…")}
        facts={[...(words !== undefined ? [`${readingMinutes(words)} min read`] : [])]}
        origin={
          origin && (
            <p className="calm-small mt-4">
              imported from{" "}
              <a href={`https://arxiv.org/abs/${origin.arxiv}`} target="_blank" rel="noopener noreferrer" className="text-soft underline underline-offset-4">
                arXiv:{origin.arxiv}
              </a>
              , under{" "}
              {origin.licenseUrl ? <a href={origin.licenseUrl} target="_blank" rel="noopener noreferrer license" className="text-soft underline underline-offset-4">{origin.license}</a> : origin.license}
            </p>
          )
        }
        actions={
          <QuietActions
            endorse={endorse}
            signedIn={me !== null}
            isMine={mine}
            onVote={onVote}
            cite={number !== null ? { ...p, number } : p}
            discuss={{ count: comments, open: false, onToggle: toDiscussion }}
            buildOn={{ count: links.ideasCount, open: building !== null, onToggle: openBuild }}
            later={{ kind: "paper", id: p.id }}
            link={`/p/${p.slug}`}
            report={mine ? undefined : { kind: "publication", targetId: p.id }}
            extra={(close) => (
              <>
                <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), setReplaying(true))}>watch it being written</button>
                <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), present())}>present it as a talk</button>
                <Link role="menuitem" href={`/p/${p.slug}/tree`} className={MENU_ITEM}>see its family tree</Link>
              </>
            )}
          />
        }
        inside={inside}
        buildBox={building !== null && (
          <div id="build" className="scroll-mt-24">
            <BuildOnBox paper={p} signedIn={me !== null} onPosted={onIdea} onClose={() => setBuilding(null)} />
          </div>
        )}
        pages={<PaperPages url={p.pdfUrl} sections={sections} onPages={setPages} onSectionPages={setPlaces} finds={resultNames} onFinds={setResultPages} margin={margin} cited={links.cited} />}
        folds={folds}
        edit={mine && p.documentId ? `/documents/${p.documentId}` : undefined}
        download={download}
        onBuild={openBuild}
        discussion={<Discussion kind="paper" targetId={p.id} me={me} postAuthorId={p.authorId} onCount={onComments} />}
        comments={comments}
        next={next}
        sample={sample}
        over={
          <>
            {replaying && <PaperReplay slug={p.slug} title={texToPlain(p.title)} pdfUrl={p.pdfUrl} onClose={() => setReplaying(false)} />}
            {presenting && <PaperPresent title={texToPlain(p.title)} pdfUrl={p.pdfUrl} stops={stops} onClose={() => setPresenting(false)} />}
            <ReadingNow paperId={p.id} me={me} className="calm-col" />
            {FEATURES.seminars && <SeminarBar paper={{ id: p.id, slug: p.slug, title: texToPlain(p.title), pdfUrl: p.pdfUrl }} stops={stops} me={me} className="calm-col" />}
          </>
        }
      />
    </article>
  );
}

// Down to the discussion, and into its box (or its sign-in link), so what's typed next is a comment and the next Tab
// goes on from there. On a touch screen it only scrolls: the keyboard would cover the discussion.
function toDiscussion() {
  const section = document.getElementById("discussion");
  section?.scrollIntoView({ behavior: smooth(), block: "start" });
  if (!window.matchMedia("(pointer: coarse)").matches) section?.querySelector<HTMLElement>("[data-comment-box]")?.focus({ preventScroll: true });
}
