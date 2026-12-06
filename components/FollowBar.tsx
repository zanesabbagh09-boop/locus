"use client";

import { useEffect, useState } from "react";
import { Icon, IconButton } from "@/components/PostActions";
import { followCounts, isFollowing, setFollowing } from "@/lib/social/follow";

// "12 followers · 4 following" and a follow square. No square on your own profile.
export default function FollowBar({ userId, me }: { userId: string; me: string | null }) {
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [following, setFollowingState] = useState(false);

  useEffect(() => {
    followCounts(userId).then(setCounts).catch(() => {});
    if (me && me !== userId) isFollowing(me, userId).then(setFollowingState).catch(() => {});
  }, [userId, me]);

  // The square and the count change at once; if saving fails, both change back.
  async function toggle() {
    if (!me) return;
    const on = !following;
    setFollowingState(on);
    setCounts((c) => ({ ...c, followers: c.followers + (on ? 1 : -1) }));
    try {
      await setFollowing(me, userId, on);
    } catch {
      setFollowingState(!on);
      setCounts((c) => ({ ...c, followers: c.followers + (on ? -1 : 1) }));
    }
  }

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <span className="font-mono text-[12.5px] text-muted">
        {plural(counts.followers, "follower")} · {counts.following} following
      </span>
      {me !== userId &&
        (me ? (
          <IconButton label={following ? "Unfollow" : "Follow"} pressed={following} onClick={toggle}>
            {following ? <Icon.userCheck /> : <Icon.userPlus />}
          </IconButton>
        ) : (
          <IconButton label="Sign in to follow" href="/sign-in">
            <Icon.userPlus />
          </IconButton>
        ))}
    </div>
  );
}
