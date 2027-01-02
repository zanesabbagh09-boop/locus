import Link from "next/link";
import ArcList, { type ArcEntry } from "@/components/dots/ArcList";
import DotCount from "@/components/dots/DotCount";
import MathText from "@/components/MathText";
import { fieldMark } from "@/lib/fields";

import { isQuestion } from "@/lib/ideas/sparks";

const COUNTED = 30; // a count this small is drawn as dots; a larger one is a number
import type { PaperLinks } from "@/lib/publications/links";
import When from "@/components/When";
import { useHidden } from "@/lib/settings/useMuted";

// What links here: the papers this one cites above it, the papers that cite it and the ideas built on it below, in
// order of time, each joined to it by an arc. Like the page of the same name on an encyclopedia, drawn. It shows the
// first few of each and says how many there are; all of them are on the paper's family tree.

export default function LinksHere({
  paper,
  links: all,
  sample,
  onBuild,
}: {
  paper: { id: string; slug: string; title: string; field: string; publishedAt: number };
  links: PaperLinks;
  sample: boolean; // made-up links (?demo, in development)
  onBuild: () => void;
}) {
  const hidden = useHidden(); // (nothing here by people you muted or blocked)
  const [ideas, citedBy, onIdeas] = [all.ideas.filter((i) => !hidden.person(i.authorId)), all.citedBy.filter((p) => !hidden.person(p.authorId)), all.onIdeas.filter((i) => !hidden.person(i.authorId))];
  const links = { ...all, ideas, citedBy, onIdeas, ideasCount: all.ideasCount - (all.ideas.length - ideas.length), citedByCount: all.citedByCount - (all.citedBy.length - citedBy.length) };
  const total = links.citesCount + links.citedByCount + links.ideasCount + links.onIdeas.length;
  const title = (text: string) => <MathText inline text={text} />;
  // One list, oldest first: what it cites, the paper, then what came after it.
  const after = [
    ...links.citedBy.map((c) => ({ at: c.publishedAt, entry: { id: `by:${c.id}`, date: <When at={c.publishedAt} />, title: title(c.title || "Untitled"), href: sample ? undefined : `/p/${c.slug}`, note: `cites it, ${c.authorName}` } as ArcEntry })),
    ...links.ideas.map((i) => ({ at: i.createdAt, entry: { id: `idea:${i.id}`, date: <When at={i.createdAt} />, title: title(i.body), href: sample ? undefined : `/discover#post-${i.id}`, note: `builds on it, ${i.authorName}`, ring: true } as ArcEntry })),
  ].sort((a, b) => a.at - b.at);
  const entries: ArcEntry[] = [
    ...links.cites.map((c) => ({ id: `cites:${c.id}`, date: <When at={c.publishedAt} />, title: title(c.title || "Untitled"), href: sample ? undefined : `/p/${c.slug}`, note: `it cites, ${c.authorName}` })),
    ...links.onIdeas.map((i) => ({ id: `on:${i.id}`, date: <When at={i.createdAt} />, title: title(i.body), href: sample ? undefined : `/discover#post-${i.id}`, note: `${isQuestion(i.body) ? "a question it answers" : "it builds on"}, ${i.authorName}`, ring: true })),
    { id: "this", date: <When at={paper.publishedAt} />, title: title(paper.title), note: "this paper", color: fieldMark(paper.field) },
    ...after.map((a) => a.entry),
  ];
  const arcs = entries.filter((e) => e.id !== "this").map((e) => ({ from: e.id, to: "this" }));
  const more = total - (entries.length - 1);

  // Nothing links here yet: one line and one way to change that, not a section of its own.
  if (total === 0)
    return (
      <section id="links" aria-labelledby="links-head" className="locus-wrap scroll-mt-8 pb-10 pt-[72px] lg:pt-[104px]">
        <div className="locus-hair flex flex-wrap items-center gap-x-8 gap-y-1 pt-5">
          <h2 id="links-head" className="calm-h2">
            what links here{sample && " (sample)"}
          </h2>
          <p className="locus-meta text-muted">% nothing links here yet</p>
          <button type="button" onClick={onBuild} className="locus-link locus-meta sm:ml-auto">
            build on it
          </button>
        </div>
      </section>
    );

  return (
    <section id="links" aria-labelledby="links-head" className="locus-wrap locus-section scroll-mt-8">
      <div className="locus-hair pt-10">
        <h2 id="links-head" className="calm-h2">
          what links here{sample && " (sample)"}
        </h2>
        <>
          <>
            <p className="locus-head mt-4 max-w-[16ch]">what it stands on, what grew from it.</p>
            {/* each count as dots, with its number beside its name; past thirty, the number alone */}
            <dl className="mt-10 grid grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-6">
              {[
                { n: links.citesCount, label: "reference", words: links.citesCount === 1 ? "paper it cites" : "papers it cites" },
                { n: links.citedByCount, label: "citation", words: links.citedByCount === 1 ? "paper cites it" : "papers cite it" },
                { n: links.ideasCount, label: "idea", words: links.ideasCount === 1 ? "idea builds on it" : "ideas build on it" },
              ].map((c) => (
                <div key={c.label} className="flex flex-col-reverse justify-end gap-3">
                  <dt className="locus-eyebrow">
                    {c.n <= COUNTED && <span className="text-paper">{c.n} </span>}
                    {c.words}
                  </dt>
                  <dd className="flex h-12 items-end">
                    <DotCount n={c.n} label={c.label} max={COUNTED} dot={6} gap={4} />
                  </dd>
                </div>
              ))}
            </dl>
            <ArcList className="mt-12" label="What this paper cites, what cites it and what builds on it, oldest first" entries={entries} arcs={arcs} />
            <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-6 text-muted">
              {more > 0 && (
                <span>
                  % {entries.length - 1} of {total.toLocaleString()}: the newest of each
                </span>
              )}
              {sample ? (
                <span className="text-soft">
                  {more > 0 ? "all of them in " : ""}
                  {"\\tree"}
                </span>
              ) : (
                <Link href={`/p/${paper.slug}/tree`} className="locus-link">
                  {more > 0 ? "all of them in " : ""}
                  {"\\tree"}
                </Link>
              )}
            </p>
          </>
        </>
      </div>
    </section>
  );
}
