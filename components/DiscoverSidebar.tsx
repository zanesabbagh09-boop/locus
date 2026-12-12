"use client";

import { useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { Icon, IconButton } from "@/components/PostActions";
import { fieldColor } from "@/lib/fields";
import { postKey, type EndorseState, type PostKind } from "@/lib/social/endorse";
import { setFollowing } from "@/lib/social/follow";

export type SidebarPost = { kind: PostKind; id: string; authorId: string; authorName: string; field: string; date: number; title: string };

const BOX = "flex flex-col gap-4 border border-rule p-5";
const HEADING = "text-sm lowercase text-accent";
const WEEK = 7 * 24 * 60 * 60 * 1000;

function Dot({ field }: { field: string }) {
  return <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: fieldColor(field) }} />;
}

export default function DiscoverSidebar({
  posts,
  endorsements,
  comments,
  avatars,
  me,
  followees,
  onFollowees,
}: {
  posts: SidebarPost[];
  endorsements: Record<string, EndorseState>;
  comments: Record<string, number>;
  avatars: Record<string, string>;
  me: string | null;
  followees: Set<string>;
  onFollowees: (next: Set<string>) => void;
}) {
  const [now] = useState(Date.now); // (when the page opened: "this week" needn't move while you read)
  const score = (p: SidebarPost) => endorsements[postKey(p.kind, p.id)]?.count ?? 0;
  const up = (p: SidebarPost) => endorsements[postKey(p.kind, p.id)]?.up ?? 0; // shown: upvotes alone (score only orders)
  const talk = (p: SidebarPost) => comments[postKey(p.kind, p.id)] ?? 0;

  // Trending: this week's posts by upvotes, then comments. A quiet week shows the newest.
  const recent = posts.filter((p) => now - p.date < WEEK);
  const trending = (recent.some((p) => score(p) + talk(p) > 0) ? [...recent].sort((a, b) => score(b) - score(a) || talk(b) - talk(a)) : [...posts]).slice(0, 5);

  // Authors to follow: people you don't follow yet, by upvotes their work has received.
  const byAuthor = new Map<string, { id: string; name: string; field: string; endorsed: number; up: number }>();
  for (const p of posts) {
    if (p.authorId === me || followees.has(p.authorId)) continue;
    const a = byAuthor.get(p.authorId) ?? { id: p.authorId, name: p.authorName, field: p.field, endorsed: 0, up: 0 };
    a.endorsed += score(p);
    a.up += up(p);
    byAuthor.set(p.authorId, a);
  }
  const suggested = [...byAuthor.values()].sort((a, b) => b.endorsed - a.endorsed).slice(0, 4);

  // Open questions: the newest ideas that end with "?".
  const questions = posts.filter((p) => p.kind === "idea" && p.title.trim().endsWith("?")).slice(0, 4);

  async function follow(id: string) {
    if (!me) return;
    onFollowees(new Set(followees).add(id)); // shows at once
    try {
      await setFollowing(me, id, true);
    } catch {
      const undo = new Set(followees);
      undo.delete(id);
      onFollowees(undo);
    }
  }

  const postLink = (p: SidebarPost, meta: string) => (
    <a key={p.id} href={`#post-${p.id}`} className="flex gap-3 transition-opacity hover:opacity-75">
      <Dot field={p.field} />
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm leading-5 text-paper">{p.title}</span>
        <span className="mt-1 block text-[11px] text-paper">{meta}</span>
      </span>
    </a>
  );

  return (
    <aside className="hidden w-[300px] shrink-0 xl:block">
      <div className="sticky top-6 flex flex-col gap-6 pt-6">
        {trending.length > 0 && (
          <div className={BOX}>
            <h2 className={HEADING}>Trending this week</h2>
            {trending.map((p) => postLink(p, `${p.authorName}, ▲ ${up(p)}, 💬 ${talk(p)}`))}
          </div>
        )}

        {suggested.length > 0 && (
          <div className={BOX}>
            <h2 className={HEADING}>Authors to follow</h2>
            {suggested.map((a) => (
              <div key={a.id} className="flex items-center gap-3">
                <Link href={`/u/${a.id}`} className="flex min-w-0 flex-1 items-center gap-3 transition-opacity hover:opacity-75">
                  <Avatar url={avatars[a.id]} name={a.name} size={32} color={fieldColor(a.field)} seed={a.id} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-paper">{a.name}</span>
                    <span className="block text-[11px] lowercase" style={{ color: fieldColor(a.field) }}>
                      {a.field}, ▲ {a.up}
                    </span>
                  </span>
                </Link>
                {me ? (
                  <IconButton small label="Follow" onClick={() => follow(a.id)}>
                    <Icon.userPlus />
                  </IconButton>
                ) : (
                  <IconButton small label="Sign in to follow" href="/sign-in">
                    <Icon.userPlus />
                  </IconButton>
                )}
              </div>
            ))}
          </div>
        )}

        {questions.length > 0 && (
          <div className={BOX}>
            <h2 className={HEADING}>Open questions</h2>
            {questions.map((p) => postLink(p, p.authorName))}
          </div>
        )}
      </div>
    </aside>
  );
}
