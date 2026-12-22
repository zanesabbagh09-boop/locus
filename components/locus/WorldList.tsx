import Link from "next/link";
import MathText from "@/components/MathText";
import { fieldMark } from "@/lib/fields";
import { dayOf } from "@/lib/locus/map/dates";
import type { World } from "@/lib/locus/map/world";

// Everything in a world, as plain links under it: each subject, then its papers, newest first. What a screen reader
// reads, and what's there when the browser can't draw.
export default function WorldList({ world, heading }: { world: World; heading: string }) {
  return (
    <section aria-labelledby="in-it" className="locus-wrap border-t border-rule py-12">
      <h2 id="in-it" className="font-mono text-[13px] text-soft">
        {heading}
      </h2>
      <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
        {world.subjects.map((s) => (
          <section key={s.key} aria-label={s.name}>
            <h3 className="flex items-baseline gap-2.5 border-b border-rule pb-1.5 font-mono text-[13px] text-paper">
              <span className="h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full" style={{ background: fieldMark(s.field) }} aria-hidden="true" />
              {s.name}
              <span className="ml-auto text-[11.5px] text-muted">{s.words.toLocaleString("en-US")} words</span>
            </h3>
            <ul>
              {s.things
                .map((t) => world.things[t])
                .sort((a, b) => b.date - a.date)
                .map((t) => {
                  const line = (
                    <>
                      <span className="min-w-0 truncate">{t.kind === "idea" ? <MathText inline text={t.title} /> : <MathText inline text={t.title || "Untitled"} />}</span>
                      <span className="ml-auto shrink-0 text-muted">{t.kind === "paper" ? dayOf(t.date) : t.kind === "draft" ? "draft, only yours" : "idea"}</span>
                    </>
                  );
                  const row = "flex min-h-9 items-center gap-3 border-b border-rule font-mono text-[12px] text-soft";
                  return (
                    <li key={t.id}>
                      {t.href ? (
                        <Link href={t.href} prefetch={false} className={`${row} transition-colors hover:text-paper`}>
                          {line}
                        </Link>
                      ) : (
                        <span className={row}>{line}</span>
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
