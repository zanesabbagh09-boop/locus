"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import When from "@/components/When";
import { SmallPicture } from "@/components/calm/CalmRow";
import { FIELDS, fieldColor } from "@/lib/fields";
import { Icon } from "@/components/PostActions";
import { isSaved, toggleSaved, useSaves } from "@/lib/social/saves";
import type { PublicationSummary } from "@/lib/publications";

// One post in any list that isn't the feed: search, a profile, a field, read later. The same order as the feed's rows
// (who and when, the title, a line of summary, small grey facts), a size smaller, and space instead of lines.
export default function ListRow({
  kind,
  id,
  href,
  title,
  by,
  at,
  saved,
  field,
  note,
  line,
  picture,
  read,
  shown,
  onOpen,
  onHot,
  children,
}: {
  kind: "paper" | "idea";
  id: string;
  href?: string; // none: made-up data, nothing to open
  title: string;
  by?: { id: string; name: string }; // (left out on their own page)
  at: number;
  saved?: boolean; // `at` is when it was kept, not posted
  field?: string; // (left out on the field's own page)
  note?: ReactNode;
  line?: ReactNode;
  picture?: PublicationSummary;
  read?: boolean;
  shown?: string; // its author, where being seen here counts for their dashboard
  onOpen?: () => void;
  onHot?: (on: boolean) => void;
  children?: ReactNode; // the grey row under it
}) {
  const words = <MathText inline text={title || "Untitled"} />;
  const look = `${kind === "paper" ? "calm-row-title" : "line-clamp-4 text-[19px] leading-[1.45] [overflow-wrap:anywhere]"} ${read ? "text-muted!" : kind === "idea" ? "text-paper" : ""}`;
  return (
    <li
      data-post-key={`${kind}:${id}`}
      data-read={read || undefined}
      data-shown-paper={shown && kind === "paper" ? id : undefined}
      data-shown-author={shown}
      tabIndex={-1}
      className="flex items-start justify-between gap-6 py-5 sm:gap-8"
      onPointerEnter={onHot && (() => onHot(true))}
      onPointerLeave={onHot && (() => onHot(false))}
    >
      <div className="min-w-0 flex-1">
        <p className="calm-small flex flex-wrap items-center gap-x-3">
          {by &&
            (href ? (
              <Link href={`/u/${by.id}`} className="text-soft underline-offset-4 hover:text-paper hover:underline">
                {by.name}
              </Link>
            ) : (
              <span className="text-soft">{by.name}</span>
            ))}
          <span>
            {saved && "saved "}
            <When at={at} />
          </span>
          {field && <span style={{ color: read ? undefined : fieldColor(field) }}>{field.toLowerCase()}</span>}
          {note && <span>{note}</span>}
        </p>
        {href ? (
          <Link data-open href={href} onClick={onOpen} onFocus={onHot && (() => onHot(true))} onBlur={onHot && (() => onHot(false))} className={`mt-1 block w-fit max-w-full decoration-1 underline-offset-[5px] hover:underline ${look}`}>
            {words}
          </Link>
        ) : (
          <span className={`mt-1 block ${look}`}>{words}</span>
        )}
        {line && <div className="calm-sum mt-1 line-clamp-2 text-[17px]">{line}</div>}
        {children && <div className="calm-acts mt-0.5">{children}</div>}
      </div>
      {picture && (
        <div className="mt-6 shrink-0 max-sm:hidden" aria-hidden="true">
          <SmallPicture p={picture} width={112} height={76} />
        </div>
      )}
    </li>
  );
}

// The one line of filters over a list: words on the left, drop-downs on the right.
export function ListBar({ label, tabs, chosen, onPick, role = "group", children }: { label: string; tabs: { key: string; name: string; count?: string | number | null }[]; chosen: string; onPick: (key: string) => void; role?: "group" | "tablist"; children?: ReactNode }) {
  return (
    <div className="calm-bar sticky top-[var(--bar-h)] z-20 flex flex-wrap items-center justify-between gap-x-6 border-b border-rule bg-ink">
      <div role={role} aria-label={label} className="flex flex-wrap gap-x-5">
        {tabs.map((t) => (
          <button key={t.key} type="button" role={role === "tablist" ? "tab" : undefined} aria-selected={role === "tablist" ? chosen === t.key : undefined} aria-pressed={role === "tablist" ? undefined : chosen === t.key} onClick={() => onPick(t.key)} className="calm-tab">
            {t.name}
            {t.count !== undefined && <span className="ml-1.5 inline-block min-w-[1ch] font-normal tabular-nums text-muted">{t.count}</span>}
          </button>
        ))}
      </div>
      {children && <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-5">{children}</div>}
    </div>
  );
}

export function Pick({ label, value, onPick, options }: { label: string; value: string; onPick: (value: string) => void; options: readonly (readonly [value: string, name: string])[] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)} className="calm-pick">
      {options.map(([v, name]) => (
        <option key={v} value={v}>
          {name}
        </option>
      ))}
    </select>
  );
}

// The fields, for a Pick: each with how many the list has, when that's known.
export const fieldOptions = (count?: (field: string) => number | null, all = "all fields"): [string, string][] => [["", all], ...FIELDS.filter((f) => !count || count(f) !== 0).map((f): [string, string] => [f, `${f.toLowerCase()}${count?.(f) ? ` (${count(f)})` : ""}`])];

// The bookmark, as grey and as flush as the rest of its row (the same one the feed's rows have).
export function Save({ kind, id }: { kind: "paper" | "idea"; id: string }) {
  const on = isSaved(useSaves(), kind, id);
  return (
    <button type="button" className="calm-act" aria-label="read later" title={on ? "saved, in \\later" : "save for later"} aria-pressed={on} onClick={() => void toggleSaved(kind, id)}>
      <Icon.readLater on={on} />
    </button>
  );
}

// A plain grey fact beside it.
export const Fact = ({ children }: { children: ReactNode }) => <span className="inline-flex min-h-10 items-center text-[15px] tabular-nums text-muted">{children}</span>;
