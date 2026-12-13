// \tour: a walk round the map of everything, from the roots to the petals, stopping at what stands out.
// `whose`: on one person's own locus, whose it is ("you", or their name): the first and last stops say so, and the
// stop for whoever has made the most is left out.
import { texToPlain } from "@/lib/tex/plain";
import { PLACES, type LocusModel, type V3 } from "./build";

export type TourStop = {
  caption: string;
  sub: string;
  pose: { entity?: number; target?: V3; dist?: number; pitch?: number };
  pick?: number; // the thing this stop is about (it's lit, the rest dims)
};

const plain = (s: string, most = 70) => {
  const t = texToPlain(s).replace(/\s+/g, " ").trim();
  return t.length > most ? `${t.slice(0, most - 1)}…` : t;
};
const when = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export function tourOf(model: LocusModel, whose: string | null = null): TourStop[] {
  const of = (kind: string) => model.entities.filter((e) => e.kind === kind);
  const most = <T>(list: T[], score: (item: T) => number): T | undefined => list.slice().sort((a, b) => score(b) - score(a))[0];
  const [papers, ideas, problems, theorems, journals, people] = [of("paper"), of("idea"), of("problem"), of("theorem"), of("journal"), of("person")];
  const things = model.entities.length - people.length;
  const whole = { target: [0, -0.05, 0] as V3, dist: 8.7, pitch: 0.16 };
  const stops: TourStop[] = [
    whose
      ? { caption: `This is everything ${whose === "you" ? "you've" : `${whose} has`} made on locus: ${things.toLocaleString()} ${things === 1 ? "thing" : "things"}.`, sub: `one plant. every point of light is something ${whose === "you" ? "you" : "they"} made here.`, pose: whole }
      : { caption: `This is everything on locus: ${things.toLocaleString()} ${things === 1 ? "thing" : "things"}, by ${people.length} ${people.length === 1 ? "person" : "people"}.`, sub: "one plant. every point of light is something someone made here.", pose: whole },
    {
      caption: ideas.length ? `It starts underground. Every idea is a root: ${ideas.length} so far.` : "It starts underground. Every idea shared here becomes a root.",
      sub: "a question's root turns up at its tip.",
      pose: { target: [0, PLACES.soil - 0.95, 0], dist: 4.8, pitch: -0.04 },
    },
  ];
  const open = most(
    problems.filter((p) => p.sub.includes("open")),
    (p) => p.links.length * 1000 - p.date / 1e9,
  );
  const settled = problems.find((p) => !p.sub.includes("open"));
  if (open) stops.push({ caption: `Still open: ${plain(open.title)}`, sub: `${open.sub.split(", ")[0]}. an open problem is the bulb at a root's tip.`, pose: { entity: open.i, dist: 2.7 }, pick: open.i });
  if (settled) stops.push({ caption: `Settled: ${plain(settled.title)}`, sub: "when a problem is settled, its bulb opens into a flower of its own.", pose: { entity: settled.i, dist: 2.4 }, pick: settled.i });
  stops.push({
    caption: `Time runs up the stem: ${when(model.span[0])} at the soil, today at the top.`,
    sub: `${model.counts.sitting} ${model.counts.sitting === 1 ? "ring" : "rings"} (sittings by candlelight), ${model.counts.report} ${model.counts.report === 1 ? "thorn" : "thorns"} (referee reports), ${model.counts.journal} ${model.counts.journal === 1 ? "leaf" : "leaves"} (journals).`,
    pose: { target: PLACES.stem((PLACES.soil + PLACES.top) / 2), dist: 4.4, pitch: 0.1 },
  });
  const journal = most(journals, (j) => j.links.length);
  if (journal) stops.push({ caption: `${plain(journal.title, 50)}: a journal, a leaf on the stem.`, sub: `${journal.sub.replace("a journal, ", "")}. a thread runs to each paper it has accepted.`, pose: { entity: journal.i, dist: 3 }, pick: journal.i });
  const leaned = most(theorems, (t) => (model.entities[t.links[0]]?.links.length ?? 0) + (t.title.includes("'s ") ? 50 : 0));
  stops.push(
    leaned
      ? { caption: `The heart: ${theorems.length} ${theorems.length === 1 ? "theorem" : "theorems"}. The most leaned-on: ${plain(leaned.title, 60)}`, sub: "every stated result is a stamen at the heart of the flower.", pose: { entity: leaned.i, dist: 2.6, pitch: 0.32 }, pick: leaned.i }
      : { caption: "The heart of the flower is where theorems go.", sub: "every stated result becomes a stamen here.", pose: { target: PLACES.heart, dist: 3, pitch: 0.32 } },
  );
  const newest = most(papers, (p) => p.date);
  if (newest) stops.push({ caption: `The newest paper: ${plain(newest.title, 60)}`, sub: `${newest.sub}, ${when(newest.date)}. papers are lights on the petal of their field.`, pose: { entity: newest.i, dist: 2.8, pitch: 0.3 }, pick: newest.i });
  const joined = most(
    papers.filter((p) => p !== newest),
    (p) => p.links.length,
  );
  if (joined && joined.links.length > 1) stops.push({ caption: `The most joined-up: ${plain(joined.title, 60)}`, sub: `${joined.links.length} threads lead to it or from it.`, pose: { entity: joined.i, dist: 2.8, pitch: 0.3 }, pick: joined.i });
  const busiest = most(people, (p) => p.links.length);
  if (busiest && !whose) stops.push({ caption: `${busiest.title} has made ${busiest.links.length} ${busiest.links.length === 1 ? "thing" : "things"} here.`, sub: "everyone circles the plant as a lantern, with as many ribs as their crest has petals.", pose: { entity: busiest.i, dist: 3.2, pitch: 0.2 }, pick: busiest.i });
  stops.push({ caption: whose === "you" ? "That's your locus." : whose ? `That's ${whose}'s locus.` : "That's the locus of everything.", sub: "drag to turn it. press any light to see what it is and what it's joined to.", pose: { ...whole, pitch: 0.42, dist: 9.4 } });
  return stops;
}
