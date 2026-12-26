"use client";

import { withoutInvisible } from "@/lib/tex/plainText";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import MathText from "@/components/MathText";
import Meaning from "@/components/Meaning";
import Link from "next/link";
import { Icon, IconButton } from "@/components/PostActions";
import { IDEA_MAX_LENGTH, IDEA_ON_IDEA_MAX, postIdea, type Idea } from "@/lib/ideas";
import { NeedsName } from "@/lib/profile/name";
import NameFirst from "@/components/NameFirst";
import type { PublicationSummary } from "@/lib/publications";
import { startPaperOn } from "@/lib/documents/buildOn";
import { isQuestion } from "@/lib/ideas/sparks";
import Rose from "@/components/Rose";
import CharCount, { nearLimit } from "@/components/CharCount";
import { publicPrefs } from "@/lib/settings/people";
import { whatWentWrong } from "@/lib/wrong";
import { texToPlain } from "@/lib/tex/plain";

const shortened = (s: string) => (s.length > 80 ? `${s.slice(0, 79).trimEnd()}…` : s);

// What was being written on each post, kept while the site is open: closing the box, or \spark, doesn't lose it.
const unsent = new Map<string, string>();

// "Build on" a paper, or on somebody's idea: an idea in the same field, linked to it.
type On = { paper: PublicationSummary; idea?: undefined } | { idea: Idea; paper?: undefined };
export default function BuildOnBox({ paper, idea, signedIn, onPosted, onClose }: On & { signedIn: boolean; onPosted: (idea: Idea) => void; onClose?: () => void }) {
  const on = paper ?? idea;
  const max = idea ? IDEA_ON_IDEA_MAX : IDEA_MAX_LENGTH;
  const [body, setText] = useState(() => unsent.get(on.id) ?? "");
  const setBody = (text: string) => {
    setText(text);
    if (text) unsent.set(on.id, text);
    else unsent.delete(on.id);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [naming, setNaming] = useState(false);
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  // Whether the paper's author takes ideas built on it (\settings → \privacy; the database holds to it too).
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    let cancelled = false;
    publicPrefs(on.authorId).then((p) => !cancelled && setAllowed(p.allowBuildOn));
    return () => {
      cancelled = true;
    };
  }, [on.authorId]);

  // The longer way: a paper of your own, with this already in its references (lib/documents/buildOn.ts).
  async function write() {
    if (starting) return;
    setStarting(true);
    try {
      router.push(`/documents/${await startPaperOn(paper ? { paper } : { idea })}`);
    } catch {
      setError("Couldn't start a document. Try again in a moment.");
      setStarting(false);
    }
  }
  const writeIt = (
    <button type="button" onClick={write} disabled={starting} className="locus-control w-fit whitespace-normal py-2 text-left leading-snug">
      {starting ? <><Rose label={null} /> opening the editor</> : paper ? "or cite it in a new paper" : isQuestion(idea.body) ? "or answer it with a paper" : "or take it further in a paper"}
    </button>
  );

  async function post() {
    if (!withoutInvisible(body).trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const posted = await postIdea(body, on.field, paper ? { paper: paper.id } : { idea: idea.id });
      setBody("");
      onPosted(posted);
    } catch (e) {
      if (e instanceof NeedsName) return setNaming(true);
      setError(whatWentWrong(e, "Couldn't post that", "You can't build on this."));
    } finally {
      setBusy(false);
    }
  }

  if (!allowed) {
    return (
      <div className="mt-5 flex flex-col gap-2 border-l border-rule pl-5">
        <p className="font-mono text-[12px] text-muted">% its author doesn&apos;t take ideas built on it.{paper && " you can still cite it."}</p>
        {writeIt}
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="mt-5 flex flex-col gap-2">
        <Link href="/sign-in" className="block w-fit font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
          sign in to build on this with an idea
        </Link>
        {writeIt}
      </div>
    );
  }
  return (
    <div className="mt-5 flex flex-col gap-2 border-l border-rule pl-5">
      <p className="font-mono text-[12px] text-muted">% building on “{shortened(texToPlain(paper ? paper.title : idea.body))}” <Meaning of="buildon" className="ml-1" /></p>
      <div className="flex items-end gap-3">
        <textarea
          rows={3}
          aria-label={`${idea && isQuestion(idea.body) ? "Your answer to" : "Your idea, building on"} “${shortened(texToPlain(paper ? paper.title : idea.body))}”`}
          value={body}
          maxLength={max}
          autoFocus
          placeholder="what does this make you think of? ($math$ works)"
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              post(); // ⌘↵ posts
            }
            if (e.key === "Escape" && onClose && !e.nativeEvent.isComposing) onClose(); // (what's written stays)
          }}
          className="flex-1 border border-rule bg-transparent px-3 py-2 text-[15px] leading-6 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
        />
        <IconButton label={busy ? "Posting…" : "Post idea (⌘↵)"} disabled={busy || !withoutInvisible(body).trim()} onClick={post}>
          {busy ? <Rose label={null} /> : <Icon.send />}
        </IconButton>
      </div>
      {/\$[^$]+\$|\\\(.+\\\)|\\\[/.test(body) && <MathText text={body} className="max-w-[60ch] text-[16px] leading-[1.45] text-paper [overflow-wrap:anywhere]" />}
      {naming && <NameFirst onCancel={() => setNaming(false)} then={() => (setNaming(false), post())} />}
      {(error || nearLimit(body.length, max)) && (
        <p className="flex justify-between font-mono text-[12px] text-muted">
          <span>{error && <span className="text-error">{error}</span>}</span>
          <CharCount length={body.length} max={max} />
        </p>
      )}
      {writeIt}
    </div>
  );
}
