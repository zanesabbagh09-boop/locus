"use client";

import { useState } from "react";
import ArcList, { type ArcEntry } from "@/components/dots/ArcList";
import DotFrame from "@/components/dots/DotFrame";

// \buildon, to try: post an idea on a sample paper and it's joined to it by an arc. Nothing typed here goes anywhere.
const FIRST = ["is the same true for 1/n⁴?", "a shorter proof, by the sine product.", "what about the odd powers?"];
const MOST = 5;

export default function BuildDemo({ color }: { color: string }) {
  const [text, setText] = useState(FIRST[0]);
  const [ideas, setIdeas] = useState<string[]>([]);
  const full = ideas.length >= MOST;
  const [said, setSaid] = useState(""); // for whoever can't see it join
  function add(e: React.FormEvent) {
    e.preventDefault();
    if (full) return setIdeas([]);
    if (!text.trim()) return;
    setIdeas([...ideas, text.trim()]);
    setSaid(`“${text.trim()}” now builds on the paper`);
    setText(FIRST[ideas.length + 1] ?? "");
  }
  const entries: ArcEntry[] = [
    { id: "a", date: "feb 2026", title: "A note on harmonic sums", note: "it cites" },
    { id: "b", date: "jul 2026", title: "Partial fractions for the cotangent", note: "it cites" },
    { id: "it", date: "dec 2026", title: "On the Basel problem", note: "the paper", color },
    ...ideas.map((idea, i) => ({ id: `idea${i}`, date: "now", title: idea, note: "your idea" })),
  ];
  return (
    <DotFrame caption="what links here (sample)">
      <ArcList className="mt-7" label="What a sample paper cites, and what you built on it" entries={entries} arcs={entries.filter((e) => e.id !== "it").map((e) => ({ from: e.id, to: "it" }))} />
      <p role="status" className="sr-only">
        {said}
      </p>
      <form onSubmit={add} className="mt-5 flex items-center gap-3">
        <input value={text} onChange={(e) => setText(e.target.value)} disabled={full} maxLength={80} aria-label="An idea to build on it" placeholder="your idea" className="h-11 min-w-0 flex-1 border-b border-rule-strong bg-transparent text-[18px] text-paper outline-none placeholder:text-muted focus-visible:border-paper" />
        <button type="submit" className="locus-control locus-primary shrink-0">
          {full ? "\\again" : "\\buildon"}
        </button>
      </form>
    </DotFrame>
  );
}
