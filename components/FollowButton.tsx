"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { isFollowing, setFollowing } from "@/lib/social/follow";
import { whatWentWrong } from "@/lib/wrong";
import { say } from "@/lib/say";

// Follow, in a word: filled while you don't, outlined once you do. Nothing on your own page. Signed out it leads to
// signing in, and back. `known`: whether you follow them already, when the page knows; `onChange` hears it change.
export default function FollowButton({ id, me, name, known, onChange, className = "" }: { id: string; me: string | null; name: string; known?: boolean; onChange?: (on: boolean) => void; className?: string }) {
  const [on, setOn] = useState(known ?? false);
  useEffect(() => {
    if (known !== undefined || !me || me === id) return;
    let cancelled = false;
    isFollowing(me, id)
      .then((f) => !cancelled && setOn(f))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [me, id, known]);
  if (me === id) return null;
  const look = `locus-control min-w-28 justify-center ${on ? "border-rule-strong! bg-transparent! text-paper!" : "locus-primary"} ${className}`;
  if (!me)
    return (
      <Link href="/sign-in" className={look} aria-label={`Sign in to follow ${name}`}>
        follow
      </Link>
    );
  // It changes at once; if saving fails, it changes back.
  async function toggle() {
    const next = !on;
    setOn(next);
    onChange?.(next);
    try {
      await setFollowing(me!, id, next);
    } catch (e) {
      say(whatWentWrong(e, "that didn't go through", "you can't follow them"), undefined, true);
      setOn(!next);
      onChange?.(!next);
    }
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={on} aria-label={`Follow ${name}`} className={look}>
      {on ? "following ✓" : "follow"}
    </button>
  );
}
