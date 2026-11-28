"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import { Icon, IconButton } from "@/components/PostActions";
import ReportLink from "@/components/ReportLink";
import { getMyName, profilesFor, type PublicProfile } from "@/lib/profile/avatar";
import { MAX_COMMENT, addComment, deleteComment, listComments, type Comment } from "@/lib/social/comments";
import type { PostKind } from "@/lib/social/endorse";

// "NOW", "5M AGO", "3H AGO", "2D AGO", then a date.
function ago(ms: number) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return "NOW";
  if (s < 3600) return `${Math.floor(s / 60)}M AGO`;
  if (s < 86400) return `${Math.floor(s / 3600)}H AGO`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}D AGO`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
}

export default function Discussion({ kind, targetId, me, postAuthorId, onCount }: { kind: PostKind; targetId: string; me: string | null; postAuthorId: string; onCount: (n: number) => void }) {
  const [comments, setComments] = useState<Comment[] | null>(null); // null = loading
  const [people, setPeople] = useState<Record<string, PublicProfile>>({});
  const [myName, setMyName] = useState<string | null | undefined>(undefined); // undefined = checking, null = not set
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    listComments(kind, targetId)
      .then(async (list) => {
        if (cancelled) return;
        setComments(list);
        const ids = list.map((c) => c.authorId);
        if (me) ids.push(me);
        setPeople(await profilesFor(ids)); // every name and photo in the thread, one query
      })
      .catch(() => !cancelled && setComments([]));
    if (me) getMyName().then((n) => !cancelled && setMyName(n)).catch(() => setMyName(null));
    else setMyName(null);
    return () => {
      cancelled = true;
    };
  }, [kind, targetId, me]);

  const nameOf = (id: string) => people[id]?.name || "Someone";
  const update = (next: Comment[]) => {
    setComments(next);
    onCount(next.length);
  };

  async function post() {
    if (!body.trim() || busy || !comments) return;
    setBusy(true);
    setError("");
    try {
      const c = await addComment(kind, targetId, body, replyTo?.id ?? null);
      update([...comments, c]);
      setBody("");
      setReplyTo(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post that");
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: Comment) {
    if (!comments) return;
    try {
      await deleteComment(c.id);
      update(comments.filter((x) => x.id !== c.id && x.replyTo !== c.id)); // its replies go too
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete that");
    }
    setConfirming(null);
  }

  // One comment: photo, name, time, words, and its actions. `parent` = the thread it belongs to.
  const row = (c: Comment, parent: Comment) => (
    <div key={c.id} className="flex gap-3">
      <Link href={`/u/${c.authorId}`} className="shrink-0">
        <Avatar url={people[c.authorId]?.avatarUrl} name={nameOf(c.authorId)} size={28} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-xs">
          <Link href={`/u/${c.authorId}`} className="uppercase text-paper/85 underline-offset-4 hover:underline">
            {nameOf(c.authorId)}
          </Link>{" "}
          <span className="text-paper/40">· {ago(c.createdAt)}</span>
        </p>
        <MathText text={c.body} className="mt-1 text-sm leading-6 text-paper/85" />
        <div className="mt-2 flex gap-2">
          {me && myName && (
            <IconButton small label="Reply" onClick={() => setReplyTo(parent)}>
              <Icon.comment />
            </IconButton>
          )}
          {(me === c.authorId || me === postAuthorId) &&
            (confirming === c.id ? (
              <>
                <IconButton small danger label="Delete permanently" onClick={() => remove(c)}>
                  <Icon.trash />
                </IconButton>
                <IconButton small label="Keep it" onClick={() => setConfirming(null)}>
                  <Icon.close />
                </IconButton>
              </>
            ) : (
              <IconButton small label={me === c.authorId ? "Delete" : "Remove from your post"} onClick={() => setConfirming(c.id)}>
                <Icon.trash />
              </IconButton>
            ))}
          {me && me !== c.authorId && <ReportLink kind="comment" targetId={c.id} small />}
        </div>
      </div>
    </div>
  );

  const threads = (comments ?? []).filter((c) => c.replyTo === null);
  return (
    <div className="mt-5 flex flex-col gap-5 border-l border-accent/30 pl-5">
      {comments === null && <p className="text-xs uppercase text-paper/40">Loading…</p>}
      {comments?.length === 0 && <p className="text-xs uppercase text-paper/40">No discussion yet. Start it.</p>}
      {threads.map((t) => {
        const replies = (comments ?? []).filter((c) => c.replyTo === t.id);
        return (
          <div key={t.id} className="flex flex-col gap-4">
            {row(t, t)}
            {replies.length > 0 && <div className="ml-10 flex flex-col gap-4 border-l border-paper/10 pl-4">{replies.map((r) => row(r, t))}</div>}
          </div>
        );
      })}

      {!me ? (
        <Link href="/sign-in" className="text-xs uppercase text-accent underline-offset-4 hover:underline">
          Sign in to join the discussion →
        </Link>
      ) : myName === null ? (
        <Link href="/settings" className="text-xs uppercase text-accent underline-offset-4 hover:underline">
          Set your public name in Settings first →
        </Link>
      ) : myName === undefined ? null : (
        <div className="flex flex-col gap-2">
          {replyTo && (
            <p className="flex items-center gap-2 text-[11px] uppercase text-paper/50">
              Replying to {nameOf(replyTo.authorId)}
              <button type="button" aria-label="Stop replying" onClick={() => setReplyTo(null)} className="text-paper/60 hover:text-paper">
                ✕
              </button>
            </p>
          )}
          <div className="flex items-end gap-3">
            <textarea
              rows={2}
              value={body}
              maxLength={MAX_COMMENT}
              placeholder="Add to the discussion… ($math$ works)"
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  post(); // ⌘↵ posts
                }
              }}
              className="min-h-10 flex-1 border border-accent/40 bg-transparent px-3 py-2 text-sm text-paper outline-none placeholder:text-paper/35 focus:border-accent"
            />
            <IconButton label={busy ? "Posting…" : "Post (⌘↵)"} disabled={busy || !body.trim()} onClick={post}>
              <Icon.send />
            </IconButton>
          </div>
          <p className="flex justify-between text-[10px] uppercase text-paper/35">
            <span>{error && <span className="text-[#F687B3]">{error}</span>}</span>
            <span className="font-mono">
              {body.length}/{MAX_COMMENT}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
