"use client";

import { useEffect, useState } from "react";
import { Icon, IconButton } from "@/components/PostActions";
import { followCounts, isFollowing, setFollowing } from "@/lib/social/follow";
import { whatWentWrong } from "@/lib/wrong";
import { say } from "@/lib/say";

// "12 followers · 4 following" and a follow square. No square on your own profile.
// `bare`: the square alone, for a page that shows the counts itself; `onCount` hears the count move (+1, −1).
export default function FollowBar({ userId, me, bare = false, onCount }: { userId: string; me: string | null; bare?: boolean; onCount?: (by: number) => void }) {
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [following, setFollowingState] = useState(false);

  useEffect(() => {
    if (!bare) followCounts(userId).then(setCounts).catch(() => {});
    if (me && me !== userId) isFollowing(me, userId).then(setFollowingState).catch(() => {});
  }, [userId, me, bare]);

  // The square and the count change at once; if saving fails, both change back.
  async function toggle() {
    if (!me) return;
    const on = !following;
    setFollowingState(on);
    setCounts((c) => ({ ...c, followers: c.followers + (on ? 1 : -1) }));
    onCount?.(on ? 1 : -1);
    try {
      await setFollowing(me, userId, on);
    } catch (e) {
      say(whatWentWrong(e, "that didn't go through", "you can't follow them"), undefined, true);
      setFollowingState(!on);
      setCounts((c) => ({ ...c, followers: c.followers + (on ? -1 : 1) }));
      onCount?.(on ? -1 : 1);
    }
  }

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const square =
    me === userId ? null : me ? (
      <IconButton label={following ? "Unfollow" : "Follow"} pressed={following} onClick={toggle}>
        {following ? <Icon.userCheck /> : <Icon.userPlus />}
      </IconButton>
    ) : (
      <IconButton label="Sign in to follow" href="/sign-in">
        <Icon.userPlus />
      </IconButton>
    );
  if (bare) return square;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <span className="font-mono text-[12.5px] text-muted">
        {plural(counts.followers, "follower")}, {counts.following} following
      </span>
      {square}
    </div>
  );
}
