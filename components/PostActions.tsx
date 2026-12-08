"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { apa, bibtex, type Citable } from "@/lib/social/cite";
import type { EndorseState, Vote } from "@/lib/social/endorse";

// The other icons: line drawings in the current color.
const svg = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
// The action icons are small plants, in keeping with the flower. They move when you point at their button and
// stay that way while it's on (the moving parts are classes: see "The action icons" in globals.css).
const plant = (d: ReactNode) => (
  <svg className="locus-ico" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
const PETAL = "M12 11.2Q9.3 8 12 3Q14.7 8 12 11.2Z";
const LEAF = "M5.2 8.4C7.6 5.6 11.6 6.6 11 10.6C10.5 13.8 8.6 16.2 5.6 17.4C7.3 15.2 7.9 13.6 7.7 12.2C5.6 12.2 4.6 10.2 5.2 8.4Z";
// A stem, two leaves, and a bud of three petals lying on top of each other: two of them fan out when it blooms.
// Filled in, like the cite leaves and the report sign (comment and build on stay as line drawings).
const flower = (last?: string) => (
  <>
    <path d="M12 21V11.2" />
    <path fill="currentColor" d="M12 16.6Q8.2 16 7.2 12.6Q10.9 13 12 16.6ZM12 16.6Q15.8 16 16.8 12.6Q13.1 13 12 16.6Z" />
    <path className="fan-l" fill="currentColor" d={PETAL} />
    <path className="fan-r" fill="currentColor" d={PETAL} />
    <path className={last} fill="currentColor" d={PETAL} />
  </>
);
export const Icon = {
  endorse: () => plant(flower()), // upvote: a bud that blooms
  downvote: () => plant(<g transform="translate(0 24) scale(1 -1)">{flower("drop")}</g>), // downvote: the same flower hanging down; it drops a petal
  // cite: two leaves, set like quotation marks; they lean apart
  cite: () =>
    plant(
      <>
        <path className="sway-l" fill="currentColor" d={LEAF} />
        <g transform="translate(8 0)">
          <path className="sway-r" fill="currentColor" d={LEAF} />
        </g>
      </>,
    ),
  // save: a ribbon, like a bookmark, with a bud pressed into it; the bud opens
  save: () =>
    plant(
      <>
        <path fill="currentColor" d="M7 3.6h10a.6.6 0 0 1 .6.6v16.2L12 16.2l-5.6 4.2V4.2a.6.6 0 0 1 .6-.6Z" />
        <g fill="var(--color-ink)" stroke="var(--color-ink)" strokeWidth="0.5" transform="translate(12 12.6) scale(0.66) translate(-12 -11.2)">
          <path className="fan-l" d={PETAL} />
          <path className="fan-r" d={PETAL} />
          <path d={PETAL} />
        </g>
      </>,
    ),
  trash: () => svg(<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />),
  close: () => svg(<path d="M6 6l12 12M18 6L6 18" />),
  // comment: a stem that branches, the way a discussion does; two more branches grow
  comment: () =>
    plant(
      <>
        <path d="M12 21V8.6" />
        <circle className="fill" cx="12" cy="6.4" r="2.1" />
        <path d="M12 15.4Q8.6 15 7.6 12.2" />
        <circle cx="7.2" cy="10.6" r="1.5" />
        <path d="M12 13Q15.4 12.6 16.4 9.8" />
        <circle cx="16.8" cy="8.2" r="1.5" />
        <path className="grow" pathLength={1} d="M12 19Q7.4 19 5.4 16.6" />
        <circle className="pop" cx="4.6" cy="15.4" r="1.4" />
        <path className="grow" pathLength={1} d="M12 17.4Q16.8 17.4 18.8 14.8" />
        <circle className="pop" cx="19.5" cy="13.6" r="1.4" />
      </>,
    ),
  // build on: an offshoot from the paper's stem; its bud opens
  buildOn: () =>
    plant(
      <>
        <path d="M8.5 21V7" />
        <circle className="fill" cx="8.5" cy="4.9" r="2" />
        <path d="M8.5 16.5Q15 16 16 10.6" />
        <circle cx="16.2" cy="8.8" r="1.7" />
        <path className="pop" d="M16.2 5.4V3.6M13.4 6.6L12 5.4M19 6.6L20.4 5.4" />
      </>,
    ),
  flag: () => svg(<><path fill="currentColor" d="M12 4l9 16H3z" /><path stroke="var(--color-ink)" d="M12 10v4M12 17v.3" /></>), // warning triangle, filled, with its ! cut out
  userPlus: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M18 8v6M15 11h6" /></>),
  userCheck: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 11l2 2 3.5-3.5" /></>),
  send: () => svg(<path d="M4 12l16-8-6 16-2.5-6.5z" />),
  gear: () => svg(<path fill="currentColor" fillRule="evenodd" strokeWidth="1.2" d="M19.29 10.25L21.81 10.68L21.81 13.32L19.29 13.75L18.39 15.92L19.87 18.01L18.01 19.87L15.92 18.39L13.75 19.29L13.32 21.81L10.68 21.81L10.25 19.29L8.08 18.39L5.99 19.87L4.13 18.01L5.61 15.92L4.71 13.75L2.19 13.32L2.19 10.68L4.71 10.25L5.61 8.08L4.13 5.99L5.99 4.13L8.08 5.61L10.25 4.71L10.68 2.19L13.32 2.19L13.75 4.71L15.92 5.61L18.01 4.13L19.87 5.99L18.39 8.08ZM15.2 12a3.2 3.2 0 1 0-6.4 0a3.2 3.2 0 1 0 6.4 0Z" />), // a cog: eight teeth around a hub, filled like the other icons
};

// A bare icon: gray at rest, the field color when hovered or on. The label shows on hover / keyboard focus, and is what screen readers hear.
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
  small?: boolean; // 32px instead of 40px (inside threads)
  children: ReactNode;
}) {
  const color = danger ? "text-[#dc322f] hover:opacity-70" : pressed ? "text-[var(--tone,var(--color-accent))]" : "text-muted hover:text-[var(--tone,var(--color-accent))]";
  const square = `flex ${small ? "h-8 w-8" : "h-10 w-10"} items-center justify-center transition-colors ${disabled ? "text-faint opacity-60" : color}`;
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
      {count !== undefined && count > 0 && <span className="-ml-1 pr-1 font-mono text-sm tabular-nums text-muted">{count}</span>}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 whitespace-nowrap bg-paper px-2 py-1 font-mono text-xs lowercase text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

// The row under every post: endorse (and, for papers, cite).
export default function PostActions({
  endorse,
  signedIn,
  isMine,
  onVote,
  cite,
  discuss,
  buildOn,
  save,
  small,
}: {
  endorse: EndorseState;
  signedIn: boolean;
  isMine: boolean; // you can't endorse your own work
  onVote: (vote: Vote) => void; // same arrow again = take it back (the page works that out)
  cite?: Citable; // papers only
  discuss?: { count: number; open: boolean; onToggle: () => void };
  buildOn?: { count: number; open: boolean; onToggle: () => void }; // papers only
  save?: { on: boolean; onToggle: () => void }; // keep it in your library (private)
  small?: boolean; // 32px icons (the Discover grid)
}) {
  const [citing, setCiting] = useState(false);
  const [copied, setCopied] = useState("");
  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("Couldn't copy");
    }
  };

  return (
    <div className="-ml-2 flex flex-wrap items-center gap-1">
      {/* ⇑ score ⇓ */}
      <span className="flex items-center">
        {isMine ? (
          <IconButton small={small} label="Score of your work" disabled><Icon.endorse /></IconButton>
        ) : signedIn ? (
          <IconButton small={small} label={endorse.vote === 1 ? "Upvoted" : "Upvote"} pressed={endorse.vote === 1} onClick={() => onVote(1)}><Icon.endorse /></IconButton>
        ) : (
          <IconButton small={small} label="Sign in to vote" href="/sign-in"><Icon.endorse /></IconButton>
        )}
        <span className="min-w-[1.25rem] text-center font-mono text-sm tabular-nums text-muted">{endorse.count}</span>
        {isMine ? (
          <IconButton small={small} label="Score of your work" disabled><Icon.downvote /></IconButton>
        ) : signedIn ? (
          <IconButton small={small} label={endorse.vote === -1 ? "Downvoted" : "Downvote"} pressed={endorse.vote === -1} onClick={() => onVote(-1)}><Icon.downvote /></IconButton>
        ) : (
          <IconButton small={small} label="Sign in to vote" href="/sign-in"><Icon.downvote /></IconButton>
        )}
      </span>
      {discuss && (
        <IconButton small={small} label={discuss.open ? "Hide comments" : "Comment"} pressed={discuss.open} onClick={discuss.onToggle} count={discuss.count}>
          <Icon.comment />
        </IconButton>
      )}
      {buildOn && (
        <IconButton small={small} label={buildOn.open ? "Close" : "Build on this"} pressed={buildOn.open} onClick={buildOn.onToggle} count={buildOn.count}>
          <Icon.buildOn />
        </IconButton>
      )}
      {cite && (
        <IconButton small={small} label="Cite" pressed={citing} onClick={() => setCiting((c) => !c)}>
          <Icon.cite />
        </IconButton>
      )}
      {cite && citing && (
        <>
          <IconButton small={small} label="Copy BibTeX" onClick={() => copy("BibTeX copied ✓", bibtex(cite, window.location.origin))}>
            <span className="text-xs">bib</span>
          </IconButton>
          <IconButton small={small} label="Copy APA" onClick={() => copy("APA copied ✓", apa(cite, window.location.origin))}>
            <span className="text-xs">apa</span>
          </IconButton>
        </>
      )}
      {save &&
        (signedIn ? (
          <IconButton small={small} label={save.on ? "Saved: in your library" : "Save"} pressed={save.on} onClick={save.onToggle}>
            <Icon.save />
          </IconButton>
        ) : (
          <IconButton small={small} label="Sign in to save" href="/sign-in">
            <Icon.save />
          </IconButton>
        ))}
      {copied && <span className="text-xs lowercase text-accent">{copied}</span>}
    </div>
  );
}
