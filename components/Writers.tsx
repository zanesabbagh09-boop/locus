"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import FollowButton from "@/components/FollowButton";
import MathText from "@/components/MathText";
import Waiting from "@/components/Waiting";
import { fieldMark } from "@/lib/fields";
import { avatarsFor } from "@/lib/profile/avatar";
import { suggestWriters, type Writer } from "@/lib/social/suggest";

// People to follow (lib/social/suggest.ts), a row each: who they are, the fields they write in as dots, the last thing
// they published, and the button. In the welcome, and where \following would otherwise be empty.
export default function Writers({ me, fields, onFollow, className = "" }: { me: string | null; fields: string[]; onFollow?: (id: string, on: boolean) => void; className?: string }) {
  const [writers, setWriters] = useState<Writer[] | null>(null);
  const [faces, setFaces] = useState<Record<string, string>>({});
  const key = fields.join(",");
  useEffect(() => {
    let cancelled = false;
    suggestWriters(me, key ? key.split(",") : [])
      .then((list) => {
        if (cancelled) return;
        setWriters(list);
        avatarsFor(list.map((w) => w.id))
          .then((a) => !cancelled && setFaces(a))
          .catch(() => {});
      })
      .catch(() => !cancelled && setWriters([]));
    return () => {
      cancelled = true;
    };
  }, [me, key]);
  if (!writers) return <div className={className}><Waiting>% looking for people…</Waiting></div>;
  if (writers.length === 0) return <p className={`locus-meta text-muted ${className}`}>% nobody new to follow yet</p>;
  return (
    <ul className={`border-b border-rule ${className}`}>
      {writers.map((w) => (
        <li key={w.id} className="flex items-center gap-4 border-t border-rule py-4">
          <Avatar url={faces[w.id]} name={w.name} size={44} seed={w.id} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2">
              <Link href={`/u/${w.id}`} className="truncate text-[19px] font-bold tracking-[-0.02em] text-paper underline-offset-4 hover:underline">
                {w.name}
              </Link>
              {w.fields.map((f) => (
                <span key={f} role="img" aria-label={f} title={f.toLowerCase()} className="h-[7px] w-[7px] shrink-0 rounded-full max-sm:hidden" style={{ background: fieldMark(f) }} />
              ))}
            </p>
            <p className="mt-0.5 truncate text-[15px] text-soft">
              <MathText inline text={w.newest.title || "Untitled"} />
            </p>
          </div>
          <FollowButton id={w.id} me={me} name={w.name} known={false} onChange={(on) => onFollow?.(w.id, on)} />
        </li>
      ))}
    </ul>
  );
}
