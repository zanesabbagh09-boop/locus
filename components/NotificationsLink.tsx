"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { unreadCount } from "@/lib/social/notifications";

// \notifications in the nav, with how many things are new. Only there when you're signed in.
export default function NotificationsLink({ active, className }: { active?: boolean; className: string }) {
  const [count, setCount] = useState<number | null>(null); // null = signed out, or not known yet

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      unreadCount()
        .then((n) => !cancelled && setCount(n))
        .catch(() => {});
    };
    load();
    const onReturn = () => document.visibilityState === "visible" && load(); // back to this tab: anything new?
    window.addEventListener("locus:notifications", load); // the notifications page says they've been read
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      cancelled = true;
      window.removeEventListener("locus:notifications", load);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  if (count === null) return null;
  return (
    <Link
      href="/notifications"
      aria-current={active ? "page" : undefined}
      aria-label={count > 0 ? `Notifications, ${count} new` : "Notifications"}
      className={`${className} ${active ? "text-paper" : "text-muted hover:text-paper"}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full bg-paper ${active ? "" : "invisible"}`} />
      {"\\notifications"}
      {count > 0 && <span className="ml-0.5 text-base text-accent">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}
