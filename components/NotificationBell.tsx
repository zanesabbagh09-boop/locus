"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { watchUnread } from "@/lib/social/notifications";

// In the top bar it is a solid square (.locus-square), beside the theme toggle.
// The bell: your notifications (upvotes, comments, replies, follows, ideas built on your papers). Fixed at the top
// right on big screens and in the top bar on phones, only while you're signed in. When something is new it carries
// a red circle with how many ("1" … "9+"); the number keeps itself up to date (lib/social/notifications.ts,
// watchUnread). Pressing it opens /notifications, which marks them read and clears the circle.
// Drawn like the post row's icons: a thin line, round caps and joins, currentColor.
// `floating`: the big-screen bell, pinned to the window's top right. It's drawn straight into <body>, so nothing it
// sits in (the sidebar is a containing block) can pin it anywhere else.
export default function NotificationBell({ active = false, floating = false, className = "" }: { active?: boolean; floating?: boolean; className?: string }) {
  const [count, setCount] = useState<number | null>(null); // null: signed out, or not known yet
  useEffect(() => watchUnread(setCount), []);
  if (count === null) return null;
  const label = count === 0 ? "Notifications, none unread" : `${count} unread notification${count === 1 ? "" : "s"}`;
  const bell = (
    <Link
      href="/notifications"
      aria-label={label}
      data-bell={floating ? "" : undefined}
      title={label}
      aria-current={active ? "page" : undefined}
      className={floating ? `fixed right-5 top-5 z-50 hidden h-10 w-10 shrink-0 items-center justify-center border bg-ink transition-colors lg:flex ${active ? "border-accent text-paper" : "border-rule-strong text-soft hover:border-accent hover:text-paper"} ${className}` : `locus-square ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 8.2a5 5 0 0 1 10 0c0 5.3 2.2 6.8 2.2 6.8H2.8S5 13.5 5 8.2Z" />
        <path d="M8.4 17.6a1.8 1.8 0 0 0 3.2 0" />
      </svg>
      {count > 0 && (
        <span aria-hidden="true" className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-badge px-1 font-mono text-[11px] font-medium leading-none tabular-nums text-white">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
  return floating ? createPortal(bell, document.body) : bell;
}
