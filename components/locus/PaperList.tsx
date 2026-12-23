import Link from "next/link";
import MathText from "@/components/MathText";
import { monthName, monthOf } from "@/lib/locus/months";
import type { Source } from "@/lib/locus/sources";

// Everything in someone's rings as plain links, a month at a time, the newest first.
export default function PaperList({ sources }: { sources: Source[] }) {
  const months = new Map<number, Source[]>();
  for (const s of [...sources].sort((a, b) => b.date - a.date || (a.id < b.id ? -1 : 1))) months.set(monthOf(s.date), [...(months.get(monthOf(s.date)) ?? []), s]);
  return [...months].map(([month, list]) => (
    <section key={month} aria-label={monthName(month)}>
      <h2>{monthName(month)}</h2>
      <ul>
        {list.map((s) => {
          const line = (
            <>
              <MathText inline text={s.title || "Untitled"} />, {s.kind === "paper" ? "" : s.kind === "idea" ? "an idea, " : "a draft, only yours, "}
              {(s.field ?? "Other").toLowerCase()}
            </>
          );
          return <li key={s.id}>{s.href ? <Link href={s.href} prefetch={false}>{line}</Link> : line}</li>;
        })}
      </ul>
    </section>
  ));
}
