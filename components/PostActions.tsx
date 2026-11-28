"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { apa, bibtex, type Citable } from "@/lib/social/cite";
import type { EndorseState } from "@/lib/social/endorse";

// Icons: 20px line drawings in the current color.
const svg = (d: ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
export const Icon = {
  endorse: () => svg(<><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16.5 9.5" /></>),
  cite: () => svg(<path d="M6 7h4v4c0 3-1.6 5-4 6M14 7h4v4c0 3-1.6 5-4 6" />),
  trash: () => svg(<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />),
  close: () => svg(<path d="M6 6l12 12M18 6L6 18" />),
  comment: () => svg(<path d="M4 5h16v11H9l-5 4z" />),
  buildOn: () => svg(<path d="M4 9h12l-3-3M20 15H8l3 3" />),
  flag: () => svg(<path d="M6 21V4M6 4h11l-2.5 4L17 12H6" />),
  userPlus: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M18 8v6M15 11h6" /></>),
  userCheck: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 11l2 2 3.5-3.5" /></>),
  send: () => svg(<path d="M4 12l16-8-6 16-2.5-6.5z" />),
  gear: () => svg(<><circle cx="12" cy="12" r="3.2" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></>),
};

// A big yellow square with an icon. The label shows on hover / keyboard focus, and is what screen readers hear.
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
  danger?: boolean; // pink: a step you can't undo
  disabled?: boolean;
  count?: number;
  small?: boolean; // 32px instead of 40px (inside threads)
  children: ReactNode;
}) {
  const color = danger ? "border-[#F687B3] text-[#F687B3] hover:bg-[#F687B3] hover:text-ink" : pressed ? "border-accent bg-accent text-ink" : "border-accent/60 text-accent hover:bg-accent hover:text-ink";
  const square = `flex ${small ? "h-8 w-8" : "h-10 w-10"} items-center justify-center border transition-colors ${disabled ? "border-accent/25 text-accent/40" : color}`;
  return (
    <span className="group relative inline-flex items-center gap-2">
      {href ? (
        <Link href={href} aria-label={label} className={square}>
          {children}
        </Link>
      ) : (
        <button type="button" aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick} className={square}>
          {children}
        </button>
      )}
      {count !== undefined && count > 0 && <span className="font-mono text-xs text-accent">{count}</span>}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 mb-2 whitespace-nowrap border border-paper/20 bg-ink px-2 py-1 text-[10px] uppercase text-paper opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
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
  onToggle,
  cite,
  discuss,
  buildOn,
}: {
  endorse: EndorseState;
  signedIn: boolean;
  isMine: boolean; // you can't endorse your own work
  onToggle: () => void;
  cite?: Citable; // papers only
  discuss?: { count: number; open: boolean; onToggle: () => void };
  buildOn?: { count: number; open: boolean; onToggle: () => void }; // papers only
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
    <div className="flex flex-wrap items-center gap-3">
      {isMine ? (
        <IconButton label="Endorsements of your work" disabled count={endorse.count}>
          <Icon.endorse />
        </IconButton>
      ) : signedIn ? (
        <IconButton label={endorse.mine ? "Endorsed" : "Endorse"} pressed={endorse.mine} onClick={onToggle} count={endorse.count}>
          <Icon.endorse />
        </IconButton>
      ) : (
        <IconButton label="Sign in to endorse" href="/sign-in" count={endorse.count}>
          <Icon.endorse />
        </IconButton>
      )}
      {discuss && (
        <IconButton label={discuss.open ? "Hide discussion" : "Discuss"} pressed={discuss.open} onClick={discuss.onToggle} count={discuss.count}>
          <Icon.comment />
        </IconButton>
      )}
      {buildOn && (
        <IconButton label={buildOn.open ? "Close" : "Build on this"} pressed={buildOn.open} onClick={buildOn.onToggle} count={buildOn.count}>
          <Icon.buildOn />
        </IconButton>
      )}
      {cite && (
        <IconButton label="Cite" pressed={citing} onClick={() => setCiting((c) => !c)}>
          <Icon.cite />
        </IconButton>
      )}
      {cite && citing && (
        <>
          <IconButton label="Copy BibTeX" onClick={() => copy("BibTeX copied ✓", bibtex(cite, window.location.origin))}>
            <span className="font-mono text-[11px]">BIB</span>
          </IconButton>
          <IconButton label="Copy APA" onClick={() => copy("APA copied ✓", apa(cite, window.location.origin))}>
            <span className="font-mono text-[11px]">APA</span>
          </IconButton>
        </>
      )}
      {copied && <span className="text-[11px] uppercase text-accent">{copied}</span>}
    </div>
  );
}
