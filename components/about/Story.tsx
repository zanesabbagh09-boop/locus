"use client";

import { useCallback, useState } from "react";
import DotFilm, { type Scene } from "@/components/about/DotFilm";
import Prompt, { type Made } from "@/components/about/Prompt";
import Wall, { type Yours } from "@/components/about/Wall";

// /about, in one go. Dots become each thing locus draws, and land as the graph on a line you can type on (Prompt). What
// you make there goes up on the wall with the rest (Wall). Then a page comes apart into Discover's dots.
const DRAW: Scene[] = [
  { cmd: "", says: "", from: { tex: String.raw`\displaystyle\sum\limits_{n=1}^{\infty}\frac{1}{n^2}=\frac{\pi^2}{6}` } },
  { cmd: "\\graphs", says: "type a formula, get its graph.", from: "graph" },
  { cmd: "\\chemistry", says: "molecules, drawn for you.", from: { ink: "/drawings/glycine.png" } },
  { cmd: "\\physics", says: "circuits and forces, by pressing buttons.", from: { ink: "/drawings/inverting-op-amp.png" } },
  { cmd: "\\templates", says: "a page that\u2019s already set up.", from: { ink: "/templates/problem-set.png", tall: 0.58 } },
  { cmd: "", says: "", from: "land" },
];
const PUBLISH: Scene[] = [
  { cmd: "\\publish", says: "when it\u2019s ready, put it out there.", from: { ink: "/templates/article.png", tall: 0.58 } },
  { cmd: "\\discover", says: "now it\u2019s one of these.", from: "cloud" },
];

export default function Story() {
  const [yours, setYours] = useState<Yours | null>(null);
  const keep = useCallback((made: Made, layout: number) => setYours({ made, layout }), []);
  return (
    <>
      <DotFilm scenes={DRAW} label="What locus draws">
        {(landed) => <Prompt go={landed} onMade={keep} />}
      </DotFilm>
      <Wall yours={yours} />
      <DotFilm scenes={PUBLISH} label="Publishing" />
    </>
  );
}
