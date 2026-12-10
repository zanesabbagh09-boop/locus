"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import CrestMark from "@/components/Crest";
import { createClient } from "@/lib/supabase/client";

// Who else has this paper open right now: their crests, and a count of readers who aren't signed in.
// Everyone reading joins a room for the paper (Supabase presence: nothing is stored, and you leave when you go).
// It says nothing while you're the only one here.

type Reader = { user?: string | null };

export default function ReadingNow({ paperId, me, className = "" }: { paperId: string; me: string | null; className?: string }) {
  const [readers, setReaders] = useState<{ ids: string[]; guests: number }>({ ids: [], guests: 0 });
  const room = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const latestMe = useRef(me);
  useEffect(() => {
    latestMe.current = me;
  });

  useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return;
    }
    const mine = crypto.randomUUID();
    const channel = supabase.channel(`reading:${paperId}`, { config: { presence: { key: mine } } });
    room.current = channel;
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState() as Record<string, Reader[]>;
      const ids = new Set<string>();
      let guests = 0;
      for (const [key, metas] of Object.entries(state)) {
        if (key === mine) continue;
        const user = metas[0]?.user;
        if (user && user !== latestMe.current) ids.add(user);
        else if (!user) guests++;
      }
      setReaders({ ids: [...ids].slice(0, 8), guests });
    });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") channel.track({ user: latestMe.current }).catch(() => {});
    });
    return () => {
      room.current = null;
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [paperId]);
  // Signing in (or the session arriving) after the room was joined: say who you are.
  useEffect(() => {
    room.current?.track({ user: me }).catch(() => {});
  }, [me]);

  const others = readers.ids.length + readers.guests;
  if (others === 0) return null;
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12.5px] text-muted ${className}`} title="People with this paper open right now">
      <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
      <span>
        {others} {others === 1 ? "other is" : "others are"} reading this now
      </span>
      {readers.ids.map((id) => (
        <Link key={id} href={`/u/${id}`} aria-label="A reader's profile" className="transition-transform hover:scale-110">
          <CrestMark seed={id} size={20} />
        </Link>
      ))}
    </p>
  );
}
