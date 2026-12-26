"use client";

import { useRef, useState, type ReactNode } from "react";
import Meaning from "@/components/Meaning";
import Link from "next/link";
import { apa, bibtex, plainCitation, type Citable } from "@/lib/social/cite";
import { shortCount } from "@/lib/count";
import type { EndorseState, PostKind, Vote } from "@/lib/social/endorse";
import { useMenu } from "@/lib/keyboard";
import ReadLater from "@/components/ReadLater";

// Line drawings in the current color (24 box: the icons outside the post row).
const svg = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
// The post row's icons: one weight of thin line drawings, 18px, a 1.6px stroke with round caps and joins.
// The ones that hold a state (upvote, downvote, read later) fill solid while they're on.
const line = (d: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    {d}
  </svg>
);
const solid = (on?: boolean) => (on ? "currentColor" : "none");
export const Icon = {
  upvote: ({ on }: { on?: boolean } = {}) => line(<path fill={solid(on)} d="M9 3.2L15.3 14H2.7Z" />), // a triangle pointing up
  downvote: ({ on }: { on?: boolean } = {}) => line(<path fill={solid(on)} d="M9 14.8L2.7 4H15.3Z" />), // …and down
  comment: () => line(<path d="M3.4 3.6h11.2a1.2 1.2 0 0 1 1.2 1.2v6.6a1.2 1.2 0 0 1-1.2 1.2H8.2L5 15.2v-2.6H3.4a1.2 1.2 0 0 1-1.2-1.2V4.8a1.2 1.2 0 0 1 1.2-1.2Z" />), // a speech bubble
  cite: () => line(<><path d="M4.2 2.4h6.4l3.2 3.2v10H4.2Z" /><path d="M10.6 2.4v3.2h3.2M6.6 9h4.8M6.6 12h3" /></>), // a page with a folded corner and lines: a reference (quotation marks read as "55" in the mono face)
  readLater: ({ on }: { on?: boolean } = {}) => line(<path fill={solid(on)} d="M4.6 2.6h8.8a.6.6 0 0 1 .6.6v12.2L9 12.2l-5 3.2V3.2a.6.6 0 0 1 .6-.6Z" />), // a bookmark
  buildOn: () => line(<><circle cx="4.8" cy="3.8" r="1.6" /><circle cx="13.2" cy="3.8" r="1.6" /><circle cx="9" cy="14.2" r="1.6" /><path d="M4.8 5.4v1.2c0 1.7 1.1 2.8 2.8 2.8h2.8c1.7 0 2.8-1.1 2.8-2.8V5.4M9 9.4v3.2" /></>), // a fork: two branches joining
  edit: () => svg(<path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5" />), // a pencil
  trash: () => svg(<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />),
  close: () => svg(<path d="M6 6l12 12M18 6L6 18" />),
  flag: () => svg(<><path fill="currentColor" d="M12 4l9 16H3z" /><path stroke="var(--color-ink)" d="M12 10v4M12 17v.3" /></>), // warning triangle, filled, with its ! cut out
  userPlus: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M18 8v6M15 11h6" /></>),
  userCheck: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 11l2 2 3.5-3.5" /></>),
  send: () => svg(<path d="M4 12l16-8-6 16-2.5-6.5z" />),
  gear: () => svg(<path fill="currentColor" fillRule="evenodd" strokeWidth="1.2" d="M19.29 10.25L21.81 10.68L21.81 13.32L19.29 13.75L18.39 15.92L19.87 18.01L18.01 19.87L15.92 18.39L13.75 19.29L13.32 21.81L10.68 21.81L10.25 19.29L8.08 18.39L5.99 19.87L4.13 18.01L5.61 15.92L4.71 13.75L2.19 13.32L2.19 10.68L4.71 10.25L5.61 8.08L4.13 5.99L5.99 4.13L8.08 5.61L10.25 4.71L10.68 2.19L13.32 2.19L13.75 4.71L15.92 5.61L18.01 4.13L19.87 5.99L18.39 8.08ZM15.2 12a3.2 3.2 0 1 0-6.4 0a3.2 3.2 0 1 0 6.4 0Z" />), // a cog: eight teeth around a hub, filled like the other icons
};

// A bare icon: gray at rest, brighter when pointed at or focused, its tone (the field's color) while it's on.
// Its name shows above it on hover and keyboard focus, and is what screen readers hear. 44px square on phones.
export function IconButton({
  label,
  onClick,
  href,
  pressed,
  danger,
  disabled,
  count,
  small,
  children,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  pressed?: boolean;
  danger?: boolean; // red: a step you can't undo
  disabled?: boolean;
  count?: number;
  small?: boolean; // 32px instead of 40px on bigger screens (inside threads, the post row)
  children: ReactNode;
}) {
  const color = danger ? "text-error hover:opacity-70" : pressed ? "text-[var(--tone,var(--color-paper))]" : "text-muted hover:text-paper focus-visible:text-paper";
  const square = `flex h-11 w-11 items-center justify-center transition-colors ${small ? "sm:h-8 sm:w-8" : "sm:h-10 sm:w-10"} ${disabled ? "text-muted opacity-50" : color}`;
  return (
    <span className="group relative inline-flex items-center">
      {href ? (
        <Link href={href} aria-label={label} className={square}>
          {children}
        </Link>
      ) : (
        <button type="button" aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick} className={square}>
          {children}
        </button>
      )}
      {count !== undefined && count > 0 && <span className="-ml-2.5 pr-1.5 font-mono text-[13px] tabular-nums text-muted sm:-ml-1">{shortCount(count)}</span>}
      <Tip below={small}>{label}</Tip>
    </span>
  );
}

// Votes where they can't be cast (a profile's cards): ▲ and its count in green, ▼ and its count in red. Never a net score.
export function VoteTally({ up, down }: { up: number; down: number }) {
  return (
    <span className="inline-flex items-center gap-3 font-mono text-[13px] leading-none tabular-nums">
      <span className="inline-flex items-center gap-1 text-[var(--vote-up)]">
        <Icon.upvote />
        {up}
        <span className="sr-only">{up === 1 ? " upvote" : " upvotes"}</span>
      </span>
      <span className="inline-flex items-center gap-1 text-[var(--vote-down)]">
        <Icon.downvote />
        {down}
        <span className="sr-only">{down === 1 ? " downvote" : " downvotes"}</span>
      </span>
    </span>
  );
}

// The name of an action, above it, while it's pointed at or focused from the keyboard (see .locus-tip in globals.css).
// Centered over it; the first action in a row starts it at its own left edge instead, or on a phone it hung off the
// screen's ("sign in to upvote", "sign in to follow").
// `below`: under it, where above it are the words it acts on (a comment's own row).
const Tip = ({ below = false, children }: { below?: boolean; children: ReactNode }) => (
  <span role="tooltip" className={`locus-tip pointer-events-none absolute left-1/2 z-20 ${below ? "top-full mt-1" : "bottom-full mb-2"} -translate-x-1/2 whitespace-nowrap [.flex-wrap>.group:first-child>&]:left-0 [.flex-wrap>.group:first-child>&]:translate-x-0 bg-paper px-1.5 py-0.5 font-mono text-[12px] lowercase leading-4 text-ink`}>
    {children}
  </span>
);

// One action in the post row: a bordered icon button (.locus-control in globals.css), its count inside it beside the
// icon. The votes are always in their own color (.locus-vote: --vote-up green, --vote-down red), their triangle
// filled once you've voted; every other action fills (inverted) while it's open.
export function Action({
  name,
  tip,
  label,
  on,
  vote,
  disabled,
  href,
  onClick,
  count,
  bare,
  fills,
  opens,
  children,
}: {
  opens?: boolean; // it opens something (a list, a box) rather than being on or off
  fills?: boolean; // on, its icon fills (read later), rather than the whole button inverting
  bare?: boolean; // no edge (Discover's rows): a faint fill on hover instead
  name: string;
  tip?: string; // what shows over it, if not its name ("\readlater")
  label?: string; // what a screen reader hears, if more than the name ("upvote, 12")
  on?: boolean;
  vote?: "up" | "down";
  disabled?: boolean; // your own post: the counts show, the buttons don't press
  href?: string;
  onClick?: () => void;
  count?: number | null; // null: none shown
  children: ReactNode;
}) {
  const cls = `locus-control locus-icon${bare ? " locus-bare" : ""}${fills ? " locus-fills" : ""}${vote ? ` locus-vote locus-vote-${vote}` : ""}`;
  const inside = (
    <>
      {children}
      {count !== undefined && count !== null && <span className="font-mono text-[13px] leading-none tabular-nums">{shortCount(count)}</span>}
    </>
  );
  return (
    <span className="group relative inline-flex">
      {href ? (
        <Link href={href} aria-label={count != null ? `${name}, ${count}. sign in to ${name}` : `sign in to ${name}`} className={cls}>
          {inside}
        </Link>
      ) : (
        <button type="button" data-action={name} aria-label={label ?? (count != null ? `${name}, ${count}` : name)} aria-pressed={opens ? undefined : on} aria-expanded={opens ? !!on : undefined} disabled={disabled} onClick={onClick} className={cls}>
          {inside}
        </button>
      )}
      <Tip>{disabled && vote ? "not on your own work" : href ? `sign in to ${name}` : (tip ?? name)}</Tip>
    </span>
  );
}

// The row under every post, left to right: upvote and how many, downvote and how many (never a net score), comment,
// cite (papers), read later, build on (papers). Comment, cite and build show a count once there is one; read later
// none. Icons only: each one's name is in its tooltip and its aria-label.
// Report and delete aren't here: they're in the post's ⋯ menu (components/PostMenu.tsx).
export default function PostActions({
  endorse,
  signedIn,
  isMine,
  onVote,
  cite,
  discuss,
  buildOn,
  later,
  citedBy,
  bare,
}: {
  bare?: boolean; // Discover's rows: the icons without their boxes (the paper page keeps them)
  endorse: EndorseState;
  signedIn: boolean;
  isMine: boolean; // you can't vote on your own work
  onVote: (vote: Vote) => void; // same arrow again = take it back (the page works that out)
  cite?: Citable; // papers only
  discuss?: { count: number; open: boolean; onToggle: () => void };
  buildOn?: { count: number; open: boolean; onToggle: () => void }; // papers only
  later: { kind: PostKind; id: string }; // which post this is, for its read-later button
  field?: string; // the post's field (kept for callers; the votes have their own colors now)
  citedBy?: number; // papers here that cite it, where the page knows
}) {
  const [citing, setCiting] = useState(false);
  const [copied, setCopied] = useState("");
  const citeBox = useRef<HTMLSpanElement>(null);
  useMenu(citeBox, citing, () => setCiting(false));
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(`${what} copied ✓`);
    } catch {
      setCopied("couldn't copy");
    }
    setTimeout(() => (setCopied(""), setCiting(false)), 1400);
  };
  const vote = (v: Vote, on: boolean) => (isMine ? { disabled: true } : signedIn ? { on, onClick: () => onVote(v) } : { href: "/sign-in" });

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Action bare={bare} name="upvote" label={`upvote, ${endorse.up}`} vote="up" count={endorse.up} {...vote(1, endorse.vote === 1)}>
        <Icon.upvote on={endorse.vote === 1} />
      </Action>
      <Action bare={bare} name="downvote" label={`downvote, ${endorse.down}`} vote="down" count={endorse.down} {...vote(-1, endorse.vote === -1)}>
        <Icon.downvote on={endorse.vote === -1} />
      </Action>
      {discuss && (
        <Action bare={bare} name="comment" opens on={discuss.open} onClick={discuss.onToggle} count={discuss.count > 0 ? discuss.count : null}>
          <Icon.comment />
        </Action>
      )}
      {cite && (
        <span ref={citeBox} className="relative inline-flex">
          <Action bare={bare} name="cite" opens on={citing} onClick={() => setCiting((c) => !c)} count={citedBy ? citedBy : null}>
            <Icon.cite />
          </Action>
          {citing && (
            <span data-menu="" className="absolute left-0 top-full z-30 mt-1 flex min-w-[170px] flex-col border border-rule-strong bg-ink py-1 font-mono text-[12.5px]">
              {copied ? (
                <span role="status" className="flex min-h-10 items-center px-3 py-2 text-paper">
                  {copied}
                </span>
              ) : (
                <>
                  <button type="button" onClick={() => copy("bibtex", bibtex(cite, window.location.origin))} className="flex min-h-10 items-center px-3 py-2 text-left text-soft transition-colors hover:bg-panel hover:text-paper">
                    copy bibtex
                  </button>
                  <button type="button" onClick={() => copy("apa", apa(cite, window.location.origin))} className="flex min-h-10 items-center px-3 py-2 text-left text-soft transition-colors hover:bg-panel hover:text-paper">
                    copy apa
                  </button>
                  <button type="button" onClick={() => copy("citation", plainCitation(cite, window.location.origin))} className="flex min-h-10 items-center px-3 py-2 text-left text-soft transition-colors hover:bg-panel hover:text-paper">
                    copy in words
                  </button>
                  <span className="flex min-h-10 items-center gap-2 border-t border-rule px-3 text-muted">
                    citing
                    <Meaning of="cite" />
                  </span>
                  {citedBy ? (
                    <Link href="#links" onClick={() => setCiting(false)} className="flex min-h-10 items-center border-t border-rule px-3 py-2 text-soft transition-colors hover:bg-panel hover:text-paper">
                      cited by {citedBy}
                    </Link>
                  ) : null}
                </>
              )}
            </span>
          )}
        </span>
      )}
      <ReadLater bare={bare} kind={later.kind} id={later.id} />
      {buildOn && (
        <Action bare={bare} name="build on" opens on={buildOn.open} onClick={buildOn.onToggle} count={buildOn.count > 0 ? buildOn.count : null}>
          <Icon.buildOn />
        </Action>
      )}
    </div>
  );
}
