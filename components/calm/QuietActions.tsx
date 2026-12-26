"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import PostMenu from "@/components/PostMenu";
import { Icon } from "@/components/PostActions";
import { shortCount } from "@/lib/count";
import { say } from "@/lib/say";
import { apa, bibtex, plainCitation, type Citable } from "@/lib/social/cite";
import type { EndorseState, PostKind, Vote } from "@/lib/social/endorse";
import { isSaved, toggleSaved, useSaves } from "@/lib/social/saves";
import type { ReportKind } from "@/lib/reports";

export const MENU_ITEM = "flex min-h-11 w-full items-center justify-between gap-6 px-4 py-2 text-left text-[15px] text-soft transition-colors hover:bg-panel hover:text-paper focus-visible:bg-panel focus-visible:text-paper";

export async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    say(`${what} copied`);
  } catch {
    say("your browser wouldn't copy it", undefined, true);
  }
}

// What you can do with a post, in one grey row: upvote, comment, save. Everything rarer is under "more", in plain
// words: downvote (with its own count, never a net score), build on it, cite it, copy its link, report, edit, delete.
// `words`: each action says its name; otherwise it's an icon and a count.
export default function QuietActions({
  endorse,
  signedIn,
  isMine,
  onVote,
  cite,
  discuss,
  buildOn,
  later,
  link,
  report,
  onEdit,
  onDelete,
  words = false,
  extra,
  menuClass,
}: {
  endorse: EndorseState;
  signedIn: boolean;
  isMine: boolean;
  onVote: (vote: Vote) => void;
  cite?: Citable;
  discuss: { count: number; open: boolean; onToggle: () => void };
  buildOn: { count: number; open: boolean; onToggle: () => void };
  later: { kind: PostKind; id: string };
  link?: string; // its address
  report?: { kind: ReportKind; targetId: string };
  onEdit?: () => void;
  onDelete?: () => Promise<void> | void;
  words?: boolean;
  extra?: (close: () => void) => ReactNode; // more of them, first in the menu (the paper page's)
  menuClass?: string;
}) {
  const saved = isSaved(useSaves(), later.kind, later.id);
  const says = (word: string) => (words ? <span>{word}</span> : null);
  const up = (
    <>
      <Icon.upvote on={endorse.vote === 1} />
      {says(endorse.vote === 1 ? "upvoted" : "upvote")}
      {endorse.up > 0 && shortCount(endorse.up)}
    </>
  );
  return (
    <div className="calm-acts">
      {signedIn ? (
        <button type="button" data-up="" className="calm-act" aria-label={`upvote, ${endorse.up}`} title={isMine ? "not on your own work" : "upvote"} aria-pressed={endorse.vote === 1} disabled={isMine} onClick={() => onVote(1)}>
          {up}
        </button>
      ) : (
        <Link href="/sign-in" className="calm-act" aria-label={`upvote, ${endorse.up}. sign in to upvote`} title="sign in to upvote">
          {up}
        </Link>
      )}
      <button type="button" className="calm-act" aria-label={`comments, ${discuss.count}`} title="comments" aria-expanded={discuss.open} onClick={discuss.onToggle}>
        <Icon.comment />
        {says(discuss.count === 1 ? "comment" : "comments")}
        {discuss.count > 0 && shortCount(discuss.count)}
      </button>
      <button type="button" className="calm-act" aria-label="save for later" title={saved ? "saved, in \\later" : "save for later"} aria-pressed={saved} onClick={() => void toggleSaved(later.kind, later.id)}>
        <Icon.readLater on={saved} />
        {says(saved ? "saved" : "save")}
      </button>
      <PostMenu
        calm
        className={menuClass}
        signedIn={signedIn}
        report={report}
        onEdit={onEdit}
        onDelete={onDelete}
        extra={(close) => (
          <>
            {extra?.(close)}
            <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), buildOn.onToggle())}>
              build on it {buildOn.count > 0 && <span className="text-muted">{buildOn.count}</span>}
            </button>
            {cite && (
              <>
                <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), void copyText(plainCitation(cite, window.location.origin), "citation"))}>
                  copy citation
                </button>
                <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), void copyText(bibtex(cite, window.location.origin), "bibtex"))}>
                  copy bibtex
                </button>
                <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), void copyText(apa(cite, window.location.origin), "apa citation"))}>
                  copy apa
                </button>
              </>
            )}
            {link && (
              <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), void copyText(new URL(link, window.location.origin).href, "link"))}>
                copy link
              </button>
            )}
            {!isMine &&
              (signedIn ? (
                <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), onVote(-1))}>
                  {endorse.vote === -1 ? "take back your downvote" : "downvote"} {endorse.down > 0 && <span className="text-muted">{endorse.down}</span>}
                </button>
              ) : (
                <Link role="menuitem" href="/sign-in" className={MENU_ITEM}>
                  sign in to downvote {endorse.down > 0 && <span className="text-muted">{endorse.down}</span>}
                </Link>
              ))}
          </>
        )}
      />
    </div>
  );
}
