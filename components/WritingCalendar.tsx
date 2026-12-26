"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { contributions, dayKey, loadActivity, type Activity, type Day } from "@/lib/profile/activity";
import Rose from "@/components/Rose";

// The calendar on a profile: one square per day for the last year, a column per week (sunday at the top), shaded in
// the text color by how much they did that day. What counts: papers published, ideas, comments; on your own profile
// also the days you spent drafting, which only you see (lib/profile/activity.ts). Point at (or move onto) a square to
// read it. On a phone it scrolls sideways, starting at this week.

const WEEKS = 53;
const SHADES = ["bg-paper/[0.09]", "bg-paper/30", "bg-paper/50", "bg-paper/75", "bg-paper"]; // none, then less to more
const level = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);
const ROW_NAME = ["", "mon", "", "wed", "", "fri", ""];
const DAY_NAME = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
function dateWords(d: Date, today: Date) {
  const words = d.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
  return d.getFullYear() === today.getFullYear() ? words : `${words}, ${d.getFullYear()}`;
}
// "3 papers on mar 14", "1 idea and 2 comments on mar 14", "drafting on mar 14", "no activity on mar 14"
function says(day: Day | undefined, own: boolean, when: string) {
  const parts = [
    day?.papers ? plural(day.papers, "paper", "papers") : "",
    day?.ideas ? plural(day.ideas, "idea", "ideas") : "",
    day?.comments ? plural(day.comments, "comment", "comments") : "",
    own && day?.drafting ? "drafting" : "",
  ].filter(Boolean);
  if (parts.length === 0) return `no activity on ${when}`;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `${list} on ${when}`;
}

export default function WritingCalendar({ userId, own, className = "" }: { userId: string; own: boolean; className?: string }) {
  const [activity, setActivity] = useState<Activity | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadActivity(userId, own).then(
      (a) => !cancelled && setActivity(a),
      () => !cancelled && setActivity({ days: new Map(), since: 0 }),
    );
    return () => {
      cancelled = true;
    };
  }, [userId, own]);

  // The squares: WEEKS columns of seven days, the last column this week (its days to come are left out).
  const grid = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() - (WEEKS - 1) * 7);
    const weeks = Array.from({ length: WEEKS }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + w * 7 + d);
        return date > today ? null : date;
      }),
    );
    // a month's name over the first week that starts in it (not too close to the one before)
    const months: (string | null)[] = [];
    let last = -3;
    weeks.forEach((week, w) => {
      const start = week[0]!;
      const fresh = w === 0 ? start.getDate() <= 7 : start.getMonth() !== weeks[w - 1][0]!.getMonth();
      if (fresh && w - last >= 3) {
        months.push(start.toLocaleDateString("en-US", { month: "short" }).toLowerCase());
        last = w;
      } else months.push(null);
    });
    return { today, weeks, months, since: first.getTime() };
  }, []);

  const day = (date: Date | null) => (date && activity ? activity.days.get(dayKey(date.getTime())) : undefined);
  const count = (date: Date | null) => {
    const d = day(date);
    return contributions(d) + (own && d?.drafting ? 1 : 0);
  };
  const totals = useMemo(() => {
    let made = 0;
    let drafting = 0;
    for (const week of grid.weeks)
      for (const date of week) {
        const d = date && activity ? activity.days.get(dayKey(date.getTime())) : undefined;
        made += contributions(d);
        if (own && d?.drafting) drafting++;
      }
    return { made, drafting };
  }, [grid, activity, own]);

  // On a phone the calendar is wider than the screen: start at this week.
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (frame.current) frame.current.scrollLeft = frame.current.scrollWidth;
  }, []);

  // The square being read, and where its words go. Moving onto a square (pointer or arrow keys) shows them.
  const body = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ text: string; x: number; y: number; side: "left" | "middle" | "right" } | null>(null);
  const [focus, setFocus] = useState<[number, number]>(() => [WEEKS - 1, new Date().getDay()]);
  const read = (cell: HTMLElement, text: string) => {
    const box = body.current?.getBoundingClientRect();
    const at = cell.getBoundingClientRect();
    if (!box) return;
    const x = at.left - box.left + at.width / 2;
    // (near either end the words run inward from the square, so they stay on the page)
    setTip({ text, x, y: at.top - box.top, side: x < 120 ? "left" : x > box.width - 120 ? "right" : "middle" });
  };
  const move = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const by = step[e.key];
    if (!by) return;
    e.preventDefault();
    const [w, d] = [focus[0] + by[0], focus[1] + by[1]];
    if (w < 0 || w >= WEEKS || d < 0 || d > 6 || !grid.weeks[w][d]) return;
    setFocus([w, d]);
    body.current?.querySelector<HTMLElement>(`[data-cell="${w}-${d}"]`)?.focus();
  };

  return (
    <section aria-label="Activity in the last year" className={className}>
      <div ref={frame} className="-mt-7 overflow-x-auto overscroll-x-contain pb-1 pt-7">
        <div ref={body} className="relative w-max" onMouseLeave={() => setTip(null)}>
          <table role="grid" aria-label={`Activity calendar: ${plural(totals.made, "contribution", "contributions")} in the last year`} onKeyDown={move} className="border-separate border-spacing-[3px] font-mono text-[12px] text-muted">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-[1] bg-ink">
                  <span className="sr-only">day</span>
                </th>
                {grid.months.map((m, w) => (
                  <th key={w} scope="col" className="h-4 p-0 text-left align-bottom font-normal">
                    {m ? <span className="block w-0 overflow-visible whitespace-nowrap leading-4">{m}</span> : <span className="sr-only">week {w + 1}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROW_NAME.map((name, d) => (
                <tr key={d}>
                  <th scope="row" className="sticky left-0 z-[1] bg-ink p-0 pr-1.5 text-left align-middle font-normal leading-[11px] sm:leading-[13px]">
                    <span aria-hidden="true">{name}</span>
                    <span className="sr-only">{DAY_NAME[d]}</span>
                  </th>
                  {grid.weeks.map((week, w) => {
                    const date = week[d];
                    if (!date) return <td key={w} className="h-[11px] w-[11px] p-0 sm:h-[13px] sm:w-[13px]" />;
                    const text = says(day(date), own, dateWords(date, grid.today));
                    const here = focus[0] === w && focus[1] === d;
                    return (
                      <td
                        key={w}
                        data-cell={`${w}-${d}`}
                        role="gridcell"
                        tabIndex={here ? 0 : -1}
                        aria-label={text}
                        onMouseEnter={(e) => read(e.currentTarget, text)}
                        onFocus={(e) => {
                          setFocus([w, d]);
                          read(e.currentTarget, text);
                        }}
                        onBlur={() => setTip(null)}
                        className={`h-[11px] w-[11px] p-0 sm:h-[13px] sm:w-[13px] outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-accent ${activity ? SHADES[level(count(date))] : SHADES[0]}`}
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {tip && (
            <span
              role="tooltip"
              className={`pointer-events-none absolute z-20 -translate-y-full whitespace-nowrap ${tip.side === "middle" ? "-translate-x-1/2" : tip.side === "right" ? "-translate-x-full" : ""} bg-paper px-1.5 py-0.5 font-mono text-[12px] leading-4 text-ink`}
              style={{ left: tip.side === "left" ? tip.x - 6 : tip.side === "right" ? tip.x + 6 : tip.x, top: tip.y - 4 }}
            >
              {tip.text}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 font-mono text-[12px] text-muted">
        <p>
          {activity ? plural(totals.made, "contribution", "contributions") : <Rose />} in the last year
          {own && totals.drafting > 0 && <>, {plural(totals.drafting, "day", "days")} drafting</>}
        </p>
        <p className="flex items-center gap-1.5 text-[12px]" aria-hidden="true">
          less
          {SHADES.map((s) => (
            <span key={s} className={`inline-block h-[11px] w-[11px] sm:h-[13px] sm:w-[13px] ${s}`} />
          ))}
          more
        </p>
      </div>
    </section>
  );
}
