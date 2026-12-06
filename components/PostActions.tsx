"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { apa, bibtex, type Citable } from "@/lib/social/cite";
import type { EndorseState, Vote } from "@/lib/social/endorse";

// Icons: 20px line drawings in the current color.
const svg = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
export const Icon = {
  endorse: () => svg(<path d="M7 9Q11 6.5 12 3Q13 6.5 17 9M10 6.5V21M14 6.5V21" />), // ⇑ upvote, curved tip
  downvote: () => svg(<path d="M17 15Q13 17.5 12 21Q11 17.5 7 15M14 17.5V3M10 17.5V3" />), // ⇓ the same arrow, turned 180°
  cite: () => svg(<path d="M6 7h4v4c0 3-1.6 5-4 6M14 7h4v4c0 3-1.6 5-4 6" />),
  trash: () => svg(<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />),
  close: () => svg(<path d="M6 6l12 12M18 6L6 18" />),
  comment: () => svg(<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12.5h5" />),
  buildOn: () => svg(<><circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="7" r="2" /><path d="M6 7v10M18 9c0 5-6 4-11 8" /></>), // branch
  flag: () => svg(<path d="M12 4l9 16H3zM12 10v4M12 17v.3" />), // warning triangle
  userPlus: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M18 8v6M15 11h6" /></>),
  userCheck: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 11l2 2 3.5-3.5" /></>),
  send: () => svg(<path d="M4 12l16-8-6 16-2.5-6.5z" />),
  gear: () => svg(<><circle cx="12" cy="12" r="3.2" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></>),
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
  small,
}: {
  endorse: EndorseState;
  signedIn: boolean;
  isMine: boolean; // you can't endorse your own work
  onVote: (vote: Vote) => void; // same arrow again = take it back (the page works that out)
  cite?: Citable; // papers only
  discuss?: { count: number; open: boolean; onToggle: () => void };
  buildOn?: { count: number; open: boolean; onToggle: () => void }; // papers only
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
      {copied && <span className="text-xs lowercase text-accent">{copied}</span>}
    </div>
  );
}
