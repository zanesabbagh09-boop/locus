"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type MouseEvent as Press, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import PaperPages, { type Place } from "@/components/PaperPages";
import PostMenu from "@/components/PostMenu";
import Avatar from "@/components/Avatar";
import GraphView from "@/components/GraphView";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import Discussion from "@/components/Discussion";
import CiteBox from "@/components/CiteBox";
import BuildOnBox from "@/components/BuildOnBox";
import PostActions from "@/components/PostActions";
import PaperReplay from "@/components/PaperReplay";
import PaperPresent from "@/components/PaperPresent";
import PaperExtras from "@/components/PaperExtras";
import SeminarBar from "@/components/SeminarBar";
import { FEATURES } from "@/lib/features";
import ReadingNow from "@/components/ReadingNow";
import ProofMap from "@/components/ProofMap";
import RefereeReports from "@/components/RefereeReports";
import PaperHistory from "@/components/PaperHistory";
import DotFrame from "@/components/dots/DotFrame";
import CalmPaper, { type Fold } from "@/components/calm/CalmPaper";
import QuietActions, { copyText, MENU_ITEM } from "@/components/calm/QuietActions";
import { useCalm } from "@/lib/useCalm";
import DotGlyph, { GlyphKey } from "@/components/dots/DotGlyph";
import LinksHere from "./LinksHere";
import type { Hit } from "@/lib/searchResults";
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
import { fieldColor, fieldHex, fieldMark, fieldSlug } from "@/lib/fields";
import { getPaperPage, getPaperSource, type PaperPage, type PublicationSummary, getPaperOrigin, getPaperLicense } from "@/lib/publications";
import { LINKS_SHOWN, MORE_SHOWN, NO_LINKS, NO_NEXT, paperLinks, paperNext, type PaperLinks, type PaperNext } from "@/lib/publications/links";
import type { PaperVersion } from "@/lib/publications/versions";
import { licenseOf } from "@/lib/settings";
import { trackDownload, trackPaperPage } from "@/lib/track/client";
import FollowAuthor from "@/components/FollowAuthor";
import ReadLater from "@/components/ReadLater";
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

// The reading page. From the top: what the paper is (its field's line, its title, who wrote it, its abstract) beside
// its map, a large glyph with a row for each section and a mark for each statement, equation, figure and citation,
// where pressing a mark goes to it in the paper. Then the same actions as on Discover and the other ways in, the
// paper itself as part of the page (components/PaperPages.tsx) with its contents beside it, what links here (what it
// cites, what cites it, the ideas built on it: LinksHere.tsx), its history, the referees' reports, the discussion,
// and what to read next.
// The server reads the paper first (page.tsx) and hands it over as `initial`, so the page arrives with the paper in
// it; here it's read again in the browser (in case it changed a moment ago) and everything that moves wakes up.
// However much links to a paper, the page asks for counts and the first few rows (lib/publications/links.ts).
// ?demo=<n>, in development: the paper as it would be with n things linking to it, made up and marked "(sample)".

const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };

const QUIET = "locus-meta inline-flex min-h-10 items-center text-soft underline-offset-4 transition-colors hover:text-paper hover:underline";
const CARDS = 8; // statements with a card of their own that are listed before "and n more"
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
              <Link href="/" className="locus-link locus-meta">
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
  const calm = useCalm(); // ?v=a, ?v=b in development: the calmer page (components/calm/CalmPaper.tsx)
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
  const [wide, setWide] = useState(false); // the paper takes the whole width; the side notes step aside
  const [places, setPlaces] = useState<(Place | null)[]>([]); // where each section starts, once found in the text
  const sectionPages = useMemo(() => places.map((at) => at?.page ?? null), [places]);
  // Its headings, numbered as LaTeX does: read from its source, and until that's here, the titles kept with it.
  const [heads, setHeads] = useState<Heading[] | null>(null);
  const sections = useMemo(() => heads ?? p.sections.map((title) => ({ title, level: 1, number: "" })), [heads, p.sections]);
  const [copied, setCopied] = useState(""); // which link was just copied: "page", "replay", "embed"
  const [building, setBuilding] = useState<"top" | "end" | null>(null); // the box to build on it: under its actions, or at its end, wherever it was asked for
  const [allCards, setAllCards] = useState(false);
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
    say("shared. it's under this paper now", { label: "see it", href: `/#post-${idea.id}` });
  };
  const openBuild = () => {
    setBuilding("end");
    requestAnimationFrame(() => document.getElementById("build")?.scrollIntoView({ behavior: smooth(), block: "center" }));
  };

  // The map: the paper's glyph, read from its LaTeX; until it's here, what the page already knows of it.
  const read = useGlyph(p.id, p.updatedAt);
  const glyph = useMemo(() => read ?? served ?? glyphOfSummary(p.sections ?? [], p.fragments ?? []), [read, served, p.sections, p.fragments]);
  const mapped = glyph.rows.length > 1 || (glyph.rows[0]?.marks.length ?? 0) > 0; // (one unnamed row with nothing in it is no map)
  const marked = glyph.rows.some((row) => row.marks.length > 0);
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

  const copy = (what: string, text: string) =>
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(what);
        window.setTimeout(() => setCopied((c) => (c === what ? "" : c)), 1600);
      })
      .catch(() => {});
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
    const bar = page.closest(".locus-reader")?.firstElementChild as HTMLElement | null; // (it stays at the top, over the page)
    const under = calm ? 64 : bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0;
    window.scrollTo({ top: window.scrollY + box.top + box.height * at.y - under - 24 });
  };
  const contents = (
    <ol className="border-b border-rule lg:mt-3">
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
  const uses = results.reduce((sum, r) => sum + r.uses.length, 0);
  // Its ★ figure, drawn at the size it's shown at (so its numbers stay readable).
  const figure = p.featuredGraph && (
    <DotFrame caption="figure ★">
      <GraphView graph={p.featuredGraph} color={fieldHex(p.field)} width={300} height={200} />
      {p.featuredGraph.title && (
        <p className="mt-2 text-[14px] leading-snug text-soft">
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

  if (calm) {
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
      <article data-page-key={`paper:${p.id}`} className="calm" style={{ "--field": color, "--tone": color } as CSSProperties}>
        <CalmPaper
          v={calm}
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
          buildBox={building !== null && (
            <div id="build" className="scroll-mt-24">
              <BuildOnBox paper={p} signedIn={me !== null} onPosted={onIdea} onClose={() => setBuilding(null)} />
            </div>
          )}
          pages={(tools) => <PaperPages quiet tools={tools} url={p.pdfUrl} title={texToPlain(p.title)} download={download} sections={sections} wide={false} onWide={setWide} onPages={setPages} onSectionPages={setPlaces} finds={resultNames} onFinds={setResultPages} margin={margin} cited={links.cited} />}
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

  const cards = allCards ? p.fragments : p.fragments.slice(0, CARDS);

  return (
    <article data-page-key={`paper:${p.id}`} style={{ "--field": color, "--tone": color } as CSSProperties}>
      {/* what it is, beside its map */}
      <header className="locus-wrap pt-8 lg:pt-12">
        <div className="locus-grid gap-y-10">
          <div className={`col-span-12 ${mapped ? "lg:col-span-7" : "lg:col-span-9"}`}>
            <div className="locus-bell-clear flex items-start justify-between gap-3">
              <p className="locus-meta" style={{ color }}>
                {"\\paper"}
                <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(p.field) }} />
                <Link href={`/f/${fieldSlug(p.field)}`} className="underline decoration-current/40 underline-offset-4 hover:decoration-current">
                  {p.field.toLowerCase()}
                </Link>,{" "}
               <When at={p.publishedAt} />
                {/* What comes after the page does (its number, its page count): on a phone, a line of its own that's
                    there from the start, so the title doesn't move down when they arrive and the line wraps. */}
                <span className="max-sm:block max-sm:min-h-[1lh] max-sm:[&>span:first-child>.sep]:hidden">
                  {number !== null && (
                    <span className="whitespace-nowrap">
                      <span className="sep">, </span>no. {number}
                    </span>
                  )}
                  {pages !== null && (
                    <span className="whitespace-nowrap">
                      <span className="sep">, </span>
                      {pages} {pages === 1 ? "page" : "pages"}
                    </span>
                  )}
                  {updated && (
                    <span className="whitespace-nowrap">
                      <span className="sep">, </span>
                      <a href="#history" className="underline decoration-current/40 underline-offset-4 hover:decoration-current">
                        updated <When at={p.updatedAt} />
                      </a>
                    </span>
                  )}
                </span>
              </p>
              {!mine && <PostMenu signedIn={me !== null} report={{ kind: "publication", targetId: p.id }} className="-mr-3 -mt-2.5 shrink-0 sm:-mr-2 sm:-mt-2" />}
            </div>
            <h1 className="locus-head mt-4 text-[clamp(34px,1.2rem+2.4vw,58px)]">
              <MathText inline text={p.title} />
            </h1>
            <div className="mt-4 flex items-center gap-2">
              <Link href={`/u/${p.authorId}`} style={{ color }} className="inline-flex min-h-10 items-center gap-2.5 text-[17px] underline decoration-current/40 underline-offset-4 transition-[text-decoration-color] hover:decoration-current">
                <Avatar url={avatar} name={p.authorName} size={26} color={color} seed={p.authorId} />
                {p.authorName}
              </Link>
              <FollowAuthor authorId={p.authorId} me={me} paperId={p.id} />
              {words !== undefined && (
                <span className="locus-meta ml-auto whitespace-nowrap text-muted" title={`${words.toLocaleString()} words`}>
                  {readingMinutes(words)} min read
                </span>
              )}
            </div>
            {/* where it came from, its license, the journals it's in, its reports */}
            {(origin || shownLicense || inJournals.length > 0 || reportCount > 0) && (
              <div className="locus-meta mt-2 flex flex-col gap-1 text-muted">
                {origin && (
                  <p>
                    % imported from{" "}
                    <a href={`https://arxiv.org/abs/${origin.arxiv}`} target="_blank" rel="noopener noreferrer" className="text-soft underline underline-offset-4 hover:text-paper">
                      arXiv:{origin.arxiv}
                    </a>,{" "}
                    under{" "}
                    {origin.licenseUrl ? (
                      <a href={origin.licenseUrl} target="_blank" rel="noopener noreferrer license" className="text-soft underline underline-offset-4 hover:text-paper">
                        {origin.license}
                      </a>
                    ) : (
                      <span className="text-soft">{origin.license}</span>
                    )}
                  </p>
                )}
                {shownLicense && (
                  <p>
                    %{" "}
                    {shownLicense.url ? (
                      <a href={shownLicense.url} target="_blank" rel="noopener noreferrer license" className="text-soft underline underline-offset-4 hover:text-paper">
                        {shownLicense.label}
                      </a>
                    ) : (
                      <span className="text-soft">
                        © {new Date(p.publishedAt).getUTCFullYear()} {p.authorName}, {shownLicense.label}
                      </span>
                    )}
                  </p>
                )}
                {inJournals.map(({ journal, issue, decidedAt }) => (
                  <p key={journal.id}>
                    % in{" "}
                    <Link href={`/j/${journal.slug}`} className="text-soft underline underline-offset-4 hover:text-paper">
                      {journal.name}
                    </Link>,{" "}
                    vol. {volumeOf(journal, decidedAt)}, no. {issue}
                  </p>
                ))}
                {reportCount > 0 && (
                  <p>
                    %{" "}
                    <a href="#referee" className="text-soft underline underline-offset-4 hover:text-paper">
                      {reportCount === 1 ? "1 referee report" : `${reportCount} referee reports`}
                    </a>
                  </p>
                )}
              </div>
            )}
            {/* its abstract; a paper without one opens with its own first lines (cut from its source: lib/publications/excerpts.ts) */}
            {abstract ? (
              <div className="mt-8">
                <p className="locus-eyebrow">abstract</p>
                <TexPreview text={abstract} className="locus-copy mt-3 block leading-[1.55] [&_.katex]:text-[1em]" />
              </div>
            ) : (
              p.excerpt && (
                <div className="mt-8">
                  <p className="locus-eyebrow">it opens</p>
                  {/* (an excerpt is cut by length: here it ends on a whole word) */}
                  <TexPreview text={p.excerpt.replace(/\s+\S*…$/, "…")} className="locus-copy mt-3 block leading-[1.55] [&_.katex]:text-[1em]" />
                </div>
              )
            )}
          </div>

          {mapped && (
            <div className="col-span-12 lg:col-span-5">
              <DotFrame caption={marked ? "the map: press a mark" : "the map"}>
                <DotGlyph large glyph={glyph} color={fieldMark(p.field)} label={`The map of ${texToPlain(p.title)}: ${mapSays}`} onPick={pick} where={where} />
                {/* (no page count in the key: the line above the title says it, and it comes late, so it would grow the frame) */}
                <GlyphKey glyph={{ ...glyph, pages: null }} color={fieldMark(p.field)} className="mt-4" />
              </DotFrame>
              <p role="status" className="locus-meta mt-3 min-h-[1.5em] text-muted">
                {went && `% went to ${went}.`}
              </p>
            </div>
          )}
        </div>

        {/* the same actions as on Discover; the pdf, and (for the author) a way back into the editor */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-rule py-1.5">
          <PostActions
            endorse={endorse}
            signedIn={me !== null}
            isMine={mine}
            onVote={onVote}
            discuss={{ count: comments, open: false, onToggle: toDiscussion }}
            buildOn={{ count: links.ideasCount, open: building === "top", onToggle: () => setBuilding(building === "top" ? null : "top") }}
            cite={number !== null ? { ...p, number } : p}
            later={{ kind: "paper", id: p.id }}
            field={p.field}
            citedBy={links.citedByCount}
          />
          <div className="flex items-center gap-2">
            {mine && p.documentId && (
              <Link href={`/documents/${p.documentId}`} className="locus-control" title="Open it in the editor">
                {"\\edit"}
              </Link>
            )}
            <button type="button" onClick={() => copy("page", window.location.href.split(/[?#]/)[0])} className="locus-control" title="Copy a link to this paper">
              {copied === "page" ? "copied ✓" : "\\share"}
            </button>
            <a href={`/p/${p.slug}/source`} className="locus-control" title="Its LaTeX">
              .tex
            </a>
            <a href={download} className="locus-control locus-primary" title="Download the PDF">
              ↓ .pdf
            </a>
          </div>
        </div>
        {building === "top" && (
          <div id="build" className="max-w-2xl scroll-mt-24">
            <BuildOnBox paper={p} signedIn={me !== null} onPosted={onIdea} onClose={() => setBuilding(null)} />
          </div>
        )}

        {/* other ways in: watch it being written, give it as a talk, its family, the lists it's on */}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1">
          <span className="flex items-center gap-2">
            <button type="button" onClick={() => setReplaying(true)} title="Watch this paper write itself" className="locus-control gap-3">
              <span aria-hidden="true" className="text-[12px]">
                ▶
              </span>
              {"\\replay"}
            </button>
            <button
              type="button"
              onClick={() => {
                document.documentElement.requestFullscreen?.().catch(() => {}); // asked for here, while it's still your click
                setPresenting(true);
              }}
              title="Give this paper as a talk: full screen, arrow keys, a clock and a laser"
              className="locus-control"
            >
              {"\\present"}
            </button>
          </span>
          <PaperExtras paper={p} />
          <button type="button" className={QUIET} onClick={() => copy("replay", `${window.location.origin}/p/${p.slug}?replay`)}>
            {copied === "replay" ? "copied ✓" : "copy the replay's link"}
          </button>
          <button
            type="button"
            title="Copy a snippet that shows this paper on another site"
            className={QUIET}
            onClick={() => copy("embed", `<iframe src="${window.location.origin}/embed/p/${p.slug}" width="560" height="250" style="border:0;max-width:100%" loading="lazy" title="${texToPlain(p.title).replace(/"/g, "&quot;")}"></iframe>`)}
          >
            {copied === "embed" ? "copied ✓" : "copy an embed"}
          </button>
        </div>
        {FEATURES.seminars && <SeminarBar paper={{ id: p.id, slug: p.slug, title: texToPlain(p.title), pdfUrl: p.pdfUrl }} stops={stops} me={me} className="mt-4" />}
        {/* the statements inside it, each with a card (a link and a picture) of its own */}
        {p.fragments.length > 0 && (
          <p className="locus-meta mt-2 flex flex-wrap items-center gap-x-5 gap-y-0 text-muted">
            <span>{"\\cards"}</span>
            {cards.map((f, i) => (
              <Link key={i} href={`/p/${p.slug}/card/${i + 1}`} title="This statement by itself, with a link and a picture of its own" className={QUIET}>
                {f.kind === "theorem" ? `${f.env.toLowerCase()}${f.title ? `: ${texToPlain(f.title).slice(0, 28)}` : ""}` : `equation ${i + 1}`}
              </Link>
            ))}
            {p.fragments.length > CARDS && (
              <button type="button" onClick={() => setAllCards(!allCards)} aria-expanded={allCards} className={QUIET}>
                {allCards ? "fewer" : `and ${p.fragments.length - CARDS} more`}
              </button>
            )}
          </p>
        )}
        {replaying && <PaperReplay slug={p.slug} title={texToPlain(p.title)} pdfUrl={p.pdfUrl} onClose={() => setReplaying(false)} />}
        {presenting && <PaperPresent title={texToPlain(p.title)} pdfUrl={p.pdfUrl} stops={stops} onClose={() => setPresenting(false)} />}
        <ReadingNow paperId={p.id} me={me} className="mt-3" />
        {/* the proof map: its results, and which lean on which */}
        {showMap && (
          <details className="group/fold mt-4 border-y border-rule py-1">
            <summary className="locus-meta flex min-h-10 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 text-muted [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="inline-block text-paper transition-transform group-open/fold:rotate-90 motion-reduce:transition-none">
                ›
              </span>
              <span className="text-paper">{"\\proofmap"}</span>
              <span>
                % {results.length} {results.length === 1 ? "result" : "results"}, {uses} {uses === 1 ? "dependency" : "dependencies"}
              </span>
            </summary>
            <div className="-mx-1.5 overflow-x-auto px-1.5 pb-3 pt-2">
              <ProofMap nodes={results} pages={resultPages} onPick={(i) => resultPages[i] && jump(resultPages[i])} />
            </div>
          </details>
        )}
      </header>

      {/* the paper itself, part of the page; its contents and ★ figure keep you company beside it */}
      <div id="paper" className={`locus-wrap mt-8 grid scroll-mt-20 gap-x-10 gap-y-6 [--reader-top:var(--bar-h)] ${wide ? "" : "lg:grid-cols-[minmax(0,1fr)_250px]"}`}>
        {/* Its contents come first for the keyboard and on a phone; on a wide screen they stand to the right. */}
        <aside aria-label="Contents and figure" className={`flex flex-col gap-9 lg:sticky lg:top-20 lg:order-last lg:self-start ${wide ? "lg:hidden" : ""} ${sections.length === 0 ? "max-lg:hidden" : ""}`}>
          {sections.length > 0 && (
            <>
              <nav aria-label="Contents" className="max-lg:hidden">
                <p className="locus-eyebrow">contents</p>
                {contents}
              </nav>
              {/* on a phone the map above already names the sections: the list folds away under one line */}
              <details className="group/fold lg:hidden">
                <summary className="locus-meta flex min-h-11 cursor-pointer list-none items-center gap-3 border-y border-rule text-paper group-open/fold:border-b-0 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="inline-block transition-transform group-open/fold:rotate-90 motion-reduce:transition-none">
                    ›
                  </span>
                  contents
                  <span className="text-muted">
                    % {sections.length} {sections.length === 1 ? "section" : "sections"}
                  </span>
                </summary>
                <nav aria-label="Contents">{contents}</nav>
              </details>
            </>
          )}
          {p.featuredGraph && <div className="max-lg:hidden">{figure}</div>}
        </aside>

        <section aria-label="The paper" className="min-w-0">
          <PaperPages url={p.pdfUrl} title={texToPlain(p.title)} download={download} sections={sections} wide={wide} onWide={setWide} onPages={setPages} onSectionPages={setPlaces} finds={resultNames} onFinds={setResultPages} margin={margin} cited={links.cited} />
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-4">
            <span id="paper-end" className="locus-meta mr-2 text-muted">
              % the end{pages !== null && `, ${pages} ${pages === 1 ? "page" : "pages"}`}
            </span>
            <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: smooth() })} className="locus-control">
              ↑ top
            </button>
            <button type="button" onClick={toDiscussion} className="locus-control">
              {"\\discussion"} ↓
            </button>
            <span className="sm:ml-auto">
              <ReadLater kind="paper" id={p.id} />
            </span>
          </div>
          {/* what a reader does next */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-rule pt-6">
            <p className="locus-title">% {mine ? "what comes next?" : "what would you add?"}</p>
            <button type="button" onClick={openBuild} aria-expanded={building === "end"} className="locus-control locus-primary">
              {"\\buildon"}
            </button>
          </div>
          {building === "end" && (
            <div id="build" className="max-w-2xl scroll-mt-24">
              <BuildOnBox paper={p} signedIn={me !== null} onPosted={onIdea} onClose={() => setBuilding(null)} />
            </div>
          )}
          {!sample && <Related paperId={p.id} />}
          {/* (on a phone its ★ figure follows the paper rather than standing in front of it) */}
          {p.featuredGraph && <div className="mt-10 lg:hidden">{figure}</div>}
        </section>
      </div>

      <CiteBox paper={number !== null ? { ...p, number } : p} citedBy={links.citedByCount} />

      {/* what it cites, what cites it, what was built on it */}
      <LinksHere paper={p} links={links} sample={sample} onBuild={openBuild} />

      {/* every version it's had */}
      <PaperHistory paperId={p.id} updatedAt={p.updatedAt} color={fieldMark(p.field)} sample={versions} className="locus-wrap pb-[72px] lg:pb-[136px]" />

      <div className="locus-wrap">
        {/* the referees' reports */}
        <RefereeReports paperId={p.id} paperAuthorId={p.authorId} me={me} onCount={setReportCount} />

        {/* the discussion, always open here */}
        <section id="discussion" aria-labelledby="discussion-head" className="locus-hair scroll-mt-8 pt-10">
          <div className="max-w-3xl">
            <h2 id="discussion-head" className="locus-title locus-command mt-3">
              {"\\discussion"}
            </h2>
            <p className="locus-meta mt-3 text-muted">% {comments === 0 ? "no comments yet" : comments === 1 ? "1 comment" : `${comments.toLocaleString()} comments`}</p>
            <div className="mt-2">
              <Discussion kind="paper" targetId={p.id} me={me} postAuthorId={p.authorId} onCount={onComments} />
            </div>
          </div>
        </section>
      </div>

      {/* where to go from here */}
      <Onward p={p} next={next} sample={sample} />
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

// The papers closest to this one by topic (app/api/related), three of them.
function Related({ paperId }: { paperId: string }) {
  const [papers, setPapers] = useState<Hit[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/related?paper=${paperId}`)
      .then((r) => (r.ok ? r.json() : { papers: [] }))
      .then((read: { papers: Hit[] }) => !cancelled && setPapers(read.papers))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paperId]);
  if (papers.length === 0) return null;
  return (
    <nav aria-label="Papers close to this one" className="mt-10">
      <p className="locus-meta text-muted">% close to this one</p>
      <ul className="mt-3 border-b border-rule">
        {papers.map((x) => (
          <li key={x.id} className="border-t border-rule">
            <Link href={`/p/${x.slug}`} className="locus-link-row flex items-center gap-4 py-3.5">
              <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: fieldMark(x.field) }} />
              <span className="min-w-0">
                <span className="block truncate text-[17px] font-bold tracking-[-0.02em] text-paper">
                  <MathText inline text={x.title} />
                </span>
                <span className="locus-meta block truncate text-muted">
                  {x.authorName}, <When at={x.at} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// The page's last word: the next paper to read, large, then a few more by the same author.
// (What it's close to stands right under the paper: Related.)
function Onward({ p, next, sample }: { p: PaperPage; next: PaperNext; sample: boolean }) {
  if (!next.next && next.byAuthor.length === 0 && next.inField.length === 0) return <div className="pb-24" />;
  // (a made-up paper has no page of its own to open)
  const go = (href: string, className: string, children: ReactNode) =>
    sample ? (
      <div className={className}>{children}</div>
    ) : (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  // (own: the author's list. Its rows say their field, not a name: a paper keeps the name it was signed with.)
  const lists: { label: string; all: string; href: string; papers: PublicationSummary[]; own: boolean }[] = [
    { label: `more by ${p.authorName.toLowerCase()}`, all: "all of their papers", href: `/u/${p.authorId}`, papers: next.byAuthor, own: true },
    ...(next.byAuthor.length ? [] : [{ label: `more in ${p.field.toLowerCase()}`, all: `all of ${p.field.toLowerCase()}`, href: `/f/${fieldSlug(p.field)}`, papers: next.inField, own: false }]),
  ].filter((list) => list.papers.length > 0);
  return (
    <section aria-label="What to read next" className="locus-wrap locus-section">
      <div className="locus-hair pt-10">
        <h2 className="locus-eyebrow">next{sample && " (sample)"}</h2>
        {next.next &&
          go(
            `/p/${next.next.slug}`,
            "locus-link-row mt-5 flex min-w-0 items-end justify-between gap-6 text-paper",
            <>
              <span className="min-w-0">
                <span className="locus-meta block" style={{ color: fieldColor(next.next.field) }}>
                  {"\\paper"}
                  <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(next.next.field) }} />
                  {next.next.field.toLowerCase()}, {next.next.authorName}, <When at={next.next.publishedAt} />
                </span>
                <span className="locus-head mt-3 block max-w-[18ch]">
                  <MathText inline text={next.next.title || "Untitled"} />
                </span>
              </span>
            </>,
          )}
        {lists.length > 0 && (
          <div className={`mt-16 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-12 ${lists.length > 1 ? "md:grid-cols-2" : ""}`}>
            {lists.map((list) => (
              <nav key={list.label} aria-label={list.label} className="min-w-0">
                <p className="locus-eyebrow">{list.label}</p>
                <ul className="mt-4 border-b border-rule">
                  {list.papers.map((x) => (
                    <li key={x.id} className="border-t border-rule">
                      {go(
                        `/p/${x.slug}`,
                        "locus-link-row flex items-baseline justify-between gap-4 py-3.5",
                        <>
                          <span className="min-w-0">
                            <span className="block truncate text-[17px] font-bold tracking-[-0.02em] text-paper">
                              <MathText inline text={x.title || "Untitled"} />
                            </span>
                            <span className="locus-meta block text-muted">
                              {list.own ? x.field.toLowerCase() : x.authorName}, <When at={x.publishedAt} />
                            </span>
                          </span>
                        </>,
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-2">
                  <Link href={list.href} className="locus-link locus-meta">
                    {list.all}
                  </Link>
                </p>
              </nav>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
