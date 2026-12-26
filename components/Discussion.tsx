"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import MathText from "@/components/MathText";
import { Icon, IconButton } from "@/components/PostActions";
import ReportLink from "@/components/ReportLink";
import { getMyName, profilesFor, type PublicProfile } from "@/lib/profile/avatar";
import { MAX_COMMENT, addComment, commentsCanBeEdited, deleteComment, editComment, listComments, type Comment } from "@/lib/social/comments";
import EditBox from "@/components/EditBox";
import type { PostKind } from "@/lib/social/endorse";
import Waiting from "@/components/Waiting";
import Rose from "@/components/Rose";
import { say } from "@/lib/say";
import NameFirst from "@/components/NameFirst";
import CharCount, { nearLimit } from "@/components/CharCount";
import { publicPrefs } from "@/lib/settings/people";
import { useHidden } from "@/lib/settings/useMuted";
import { isFollowing } from "@/lib/social/follow";
import { ago } from "@/lib/date";
import { isOffline, whatWentWrong } from "@/lib/wrong";

export default function Discussion({ kind, targetId, me, postAuthorId, onCount, opened = false }: { kind: PostKind; targetId: string; me: string | null; postAuthorId: string; onCount: (n: number) => void; opened?: boolean }) {
  // opened: it was just opened by pressing comment, so the cursor goes in its box (else what you type next is taken for
  // the site's shortcuts). Not on a touch screen, where that would bring the keyboard up over what you came to read.
  const box = useRef<HTMLTextAreaElement>(null);
  const toBox = useRef(opened);
  const [comments, setComments] = useState<Comment[] | null>(null); // null = loading
  const [people, setPeople] = useState<Record<string, PublicProfile>>({});
  const [fetchedName, setMyName] = useState<string | null | undefined>(undefined); // undefined = checking, null = not set
  const [missing, setMissing] = useState(""); // why the comments aren't here
  const [tries, setTries] = useState(0);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [naming, setNaming] = useState(false); // pressed post without a public name: asked for one

  // Who the post's author lets comment (\settings → \privacy; the database holds to it too). null: still asking.
  const [open, setOpen] = useState<"yes" | "following" | "nobody" | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!me || me === postAuthorId) return "yes" as const;
      const prefs = await publicPrefs(postAuthorId);
      if (prefs.whoCanComment === "everyone") return "yes" as const;
      if (prefs.whoCanComment === "nobody") return "nobody" as const;
      return (await isFollowing(postAuthorId, me).catch(() => false)) ? ("yes" as const) : ("following" as const);
    })()
      .then((o) => !cancelled && setOpen(o))
      .catch(() => !cancelled && setOpen("yes"));
    return () => {
      cancelled = true;
    };
  }, [me, postAuthorId]);
  useEffect(() => {
    if (!toBox.current || open === null || comments === null) return;
    toBox.current = false;
    if (!window.matchMedia("(pointer: coarse)").matches) box.current?.focus({ preventScroll: true });
  }, [open, comments]);
  // People you muted or blocked: their comments (and the replies under them) aren't shown to you.
  const hidden = useHidden();
  // …nor counted for you.
  const tell = useRef(onCount);
  useEffect(() => {
    tell.current = onCount;
  });
  // (a reply can answer a reply: `root` is the comment its thread began with, and a thread goes with whoever began it)
  const byId = new Map((comments ?? []).map((c) => [c.id, c]));
  const root = (c: Comment): Comment => {
    let at = c;
    for (let i = 0; i < 100 && at.replyTo && byId.has(at.replyTo); i++) at = byId.get(at.replyTo)!;
    return at;
  };
  const visible = (c: Comment) => !hidden.person(c.authorId) && !hidden.person(root(c).authorId);
  const seen = comments?.filter(visible).length ?? null;
  useEffect(() => {
    if (seen !== null) tell.current(seen);
  }, [seen]);

  useEffect(() => {
    let cancelled = false;
    (isOffline() ? Promise.reject(new Error("offline")) : listComments(kind, targetId)) // (known already: it would be tried for seconds)
      .then(async (list) => {
        if (cancelled) return;
        setComments(list);
        const ids = list.map((c) => c.authorId);
        if (me) ids.push(me);
        setPeople(await profilesFor(ids)); // every name and photo in the thread, one query
      })
      .catch((e) => !cancelled && setMissing(whatWentWrong(e, "The discussion couldn't be loaded.")));
    if (me) getMyName().then((n) => !cancelled && setMyName(n)).catch(() => {}); // (not known: the comment still goes)
    return () => {
      cancelled = true;
    };
  }, [kind, targetId, me, tries]);

  const myName = me ? fetchedName : null; // signed out: no name to post under
  const nameOf = (id: string) => people[id]?.name || "Someone";

  async function post(named?: string) {
    if (!body.trim() || busy || !comments) return;
    setBusy(true);
    setError("");
    try {
      // (a comment shows its writer's profile name, so there has to be one; if it can't be asked for, it still goes)
      if (!named && !myName && !(await getMyName().catch(() => "?"))) return setNaming(true);
      const c = await addComment(kind, targetId, body, replyTo?.id ?? null);
      setComments([...comments, c]);
      setBody("");
      setReplyTo(null);
      say("posted");
      box.current?.focus({ preventScroll: true }); // (its button is about to go dead under the cursor)
    } catch (e) {
      setError(whatWentWrong(e, "Couldn't post that", "You can't comment on this post."));
    } finally {
      setBusy(false);
    }
  }

  // Everything said under a comment, however deep: deleting it takes them along (the database does the same).
  const answers = (c: Comment): Comment[] => (comments ?? []).filter((x) => x.replyTo === c.id).flatMap((x) => [x, ...answers(x)]);
  async function remove(c: Comment) {
    if (!comments) return;
    try {
      await deleteComment(c.id);
      setComments(comments.filter((x) => x.id !== c.id && !answers(c).includes(x))); // its replies go too
      say("deleted");
    } catch (e) {
      setError(whatWentWrong(e, "Couldn't delete that"));
    }
    setConfirming(null);
  }

  // One comment: photo, name, time, words, and its actions.
  const row = (c: Comment) => {
    const under = answers(c).length;
    const to = c.replyTo ? byId.get(c.replyTo) : undefined;
    return (
      <div key={c.id} className="flex gap-3">
        <Link href={`/u/${c.authorId}`} tabIndex={-1} aria-hidden="true" className="shrink-0">
          <Avatar url={people[c.authorId]?.avatarUrl} name={nameOf(c.authorId)} size={28} seed={c.authorId} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
            <Link href={`/u/${c.authorId}`} className="text-paper underline-offset-4 hover:underline">
              {nameOf(c.authorId)}
            </Link>
            {to?.replyTo && !hidden.person(to.authorId) && <span className="font-mono text-[12px] text-muted">to {nameOf(to.authorId)}</span>}
            <span className="font-mono text-[12px] text-muted">
                {ago(c.createdAt, undefined, "ago")}
                {c.editedAt && ", edited"}
              </span>
          </p>
          {editing === c.id ? (
            <EditBox
              text={c.body}
              max={MAX_COMMENT}
              label="Your comment"
              onSave={async (text) => {
                const next = await editComment(c.id, text);
                setComments((all) => all?.map((x) => (x.id === c.id ? next : x)) ?? null);
              }}
              onClose={() => setEditing(null)}
            />
          ) : (
            <MathText links text={c.body} className="mt-1 text-[15.5px] leading-7 text-soft" />
          )}
          <div className={`mt-2 flex gap-2 ${editing === c.id ? "hidden" : ""}`}>
            {me && (
              <IconButton small label="reply" onClick={() => {
                setReplyTo(c);
                box.current?.focus();
              }}>
                <Icon.comment />
              </IconButton>
            )}
            {me === c.authorId && commentsCanBeEdited() && (
              <IconButton small label="Edit" onClick={() => setEditing(c.id)}>
                <Icon.edit />
              </IconButton>
            )}
            {(me === c.authorId || me === postAuthorId) &&
              (confirming === c.id ? (
                <>
                  {/* (keep it first, and edit still before it: it's where the bin was, so a double click on the bin deletes nothing) */}
                  <IconButton small label="Keep it" onClick={() => setConfirming(null)}>
                    <Icon.close />
                  </IconButton>
                  <IconButton small danger label={under ? `Delete it and ${under === 1 ? "the reply" : `the ${under} replies`} under it` : "Delete permanently"} onClick={() => remove(c)}>
                    <Icon.trash />
                  </IconButton>
                  {under > 0 && <span className="self-center font-mono text-[12px] text-soft">% {under === 1 ? "its reply goes" : `its ${under} replies go`} too</span>}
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
  };

  const shown = (comments ?? []).filter(visible);
  const threads = shown.filter((c) => root(c) === c);
  return (
    <div className="mt-5 flex flex-col gap-5 border-l border-rule pl-5">
      {comments === null && !missing && <Waiting>% loading the discussion…</Waiting>}
      {comments === null && missing && (
        <p className="locus-meta flex flex-wrap items-center gap-x-4 text-muted">
          <span role="alert">% {missing.toLowerCase()}</span>
          <button type="button" onClick={() => (setMissing(""), setTries(tries + 1))} className="locus-link min-h-10 text-soft hover:text-paper">
            try again
          </button>
        </p>
      )}
      {threads.map((t) => {
        const replies = shown.filter((c) => c !== t && root(c) === t);
        return (
          <div key={t.id} className="flex flex-col gap-4">
            {row(t)}
            {replies.length > 0 && <div className="ml-10 flex flex-col gap-4 border-l border-rule pl-4">{replies.map(row)}</div>}
          </div>
        );
      })}

      {!me ? (
        <Link href="/sign-in" data-comment-box="" className="locus-link locus-meta w-fit">
          sign in to join the discussion
        </Link>
      ) : open === null || comments === null ? null : open === "nobody" ? (
        <p className="font-mono text-[12.5px] text-muted">% comments are off on this post.</p>
      ) : open === "following" ? (
        <p className="font-mono text-[12.5px] text-muted">% only people the author follows can comment.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {replyTo && (
            <p className="flex items-center gap-2 font-mono text-[12px] text-muted">
              replying to {nameOf(replyTo.authorId)}
              <button type="button" aria-label="Stop replying" onClick={() => setReplyTo(null)} className="locus-control locus-icon">
                ✕
              </button>
            </p>
          )}
          <div className="flex items-end gap-3">
            <textarea
              ref={box}
              data-comment-box=""
              aria-label={replyTo ? `Reply to ${nameOf(replyTo.authorId)}` : "Your comment"}
              rows={2}
              value={body}
              maxLength={MAX_COMMENT}
              placeholder={comments?.length ? "say something, in public ($math$ works)" : "start the discussion, in public ($math$ works)"}
              onChange={(e) => (setBody(e.target.value), setError(""))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  post(); // ⌘↵ posts
                }
              }}
              className="min-h-10 flex-1 border border-rule bg-transparent px-3 py-2 text-[15px] leading-6 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
            />
            <IconButton label={busy ? "posting…" : "post (⌘↵)"} disabled={busy || !body.trim()} onClick={() => post()}>
              {busy ? <Rose label={null} /> : <Icon.send />}
            </IconButton>
          </div>
          {naming && (
            <NameFirst
              onCancel={() => setNaming(false)}
              then={(name) => {
                setNaming(false);
                setMyName(name);
                if (me) setPeople((all) => ({ ...all, [me]: { avatarUrl: all[me]?.avatarUrl ?? null, name } }));
                post(name);
              }}
            />
          )}
          {(error || nearLimit(body.length, MAX_COMMENT)) && (
            <p className="flex justify-between font-mono text-[12px] text-muted">
              <span>{error && <span className="text-error">{error}</span>}</span>
              <CharCount length={body.length} max={MAX_COMMENT} />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
