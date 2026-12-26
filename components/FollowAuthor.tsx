"use client";

import { useEffect, useState } from "react";
import { Icon, IconButton } from "@/components/PostActions";
import { isFollowing, setFollowing } from "@/lib/social/follow";
import { whatWentWrong } from "@/lib/wrong";
import { say } from "@/lib/say";

// Follow a paper's author from the paper itself. The follow remembers this paper (for its author's dashboard:
// "followers from this paper"); nothing more. Not shown to the author, or signed out.
export default function FollowAuthor({ authorId, me, paperId }: { authorId: string; me: string | null; paperId: string }) {
  const [on, setOn] = useState<boolean | null>(null); // null: still asking
  useEffect(() => {
    if (!me || me === authorId) return;
    let cancelled = false;
    isFollowing(me, authorId)
      .then((f) => !cancelled && setOn(f))
      .catch(() => !cancelled && setOn(false));
    return () => {
      cancelled = true;
    };
  }, [me, authorId]);
  if (!me || me === authorId || on === null) return null;
  return (
    <IconButton
      small
      label={on ? "following" : "follow"}
      pressed={on}
      onClick={async () => {
        const next = !on;
        setOn(next);
        try {
          await setFollowing(me, authorId, next, paperId);
        } catch (e) {
          say(whatWentWrong(e, "that didn't go through", "you can't follow them"), undefined, true);
          setOn(!next);
        }
      }}
    >
      {on ? <Icon.userCheck /> : <Icon.userPlus />}
    </IconButton>
  );
}
