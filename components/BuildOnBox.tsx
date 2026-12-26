"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Icon, IconButton } from "@/components/PostActions";
import { IDEA_MAX_LENGTH, postIdea, type Idea } from "@/lib/ideas";
import { NeedsName } from "@/lib/profile/name";
import NameFirst from "@/components/NameFirst";
import type { PublicationSummary } from "@/lib/publications";
import { documentStore, newDocument } from "@/lib/documents";
import { bibtex, citeKey } from "@/lib/social/cite";
import { SITE_URL } from "@/lib/site";
import { texToPlain } from "@/lib/tex/plain";
import Rose from "@/components/Rose";
import CharCount, { nearLimit } from "@/components/CharCount";
import { publicPrefs } from "@/lib/settings/people";

// "Build on" a paper: an idea in the paper's field, linked to it (shown on Discover as a quote card).
export default function BuildOnBox({ paper, signedIn, onPosted }: { paper: PublicationSummary; signedIn: boolean; onPosted: (idea: Idea) => void }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [naming, setNaming] = useState(false);
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  // Whether the paper's author takes ideas built on it (\settings → \privacy; the database holds to it too).
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    let cancelled = false;
    publicPrefs(paper.authorId).then((p) => !cancelled && setAllowed(p.allowBuildOn));
    return () => {
      cancelled = true;
    };
  }, [paper.authorId]);

  // The longer way to build on a paper: write one. A new document opens in the editor with this paper
  // already in its references and cited in its first line.
  async function write() {
    if (starting) return;
    setStarting(true);
    try {
      const cited = { title: texToPlain(paper.title) || "Untitled", authorName: paper.authorName, publishedAt: paper.publishedAt, slug: paper.slug };
      const doc = newDocument();
      doc.metadata.field = paper.field;
      // (the title goes in as its author wrote it, LaTeX and all: "On $\\mathbb{R}^n$-actions" typesets; its plain-text form wouldn't)
      doc.metadata.references = bibtex(cited, SITE_URL).replace(/^  title = \{.*\},$/m, () => `  title = {{${paper.title.trim() || "Untitled"}}},`);
      doc.source = doc.source.replace("Begin writing your article here.", `This builds on \\cite{${citeKey(cited)}}.\n\nBegin writing your article here.`);
      await documentStore.save(doc);
      router.push(`/documents/${doc.id}`);
    } catch {
      setError("Couldn't start a document. Try again in a moment.");
      setStarting(false);
    }
  }
  const writeIt = (
    <button type="button" onClick={write} disabled={starting} className="locus-control w-fit whitespace-normal py-2 text-left leading-snug">
      {starting ? <><Rose label={null} /> opening the editor</> : "or cite it in a new paper"}
    </button>
  );

  async function post() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      onPosted(await postIdea(body, paper.field, paper.id));
      setBody("");
    } catch (e) {
      if (e instanceof NeedsName) return setNaming(true);
      const message = e instanceof Error ? e.message : "Couldn't post that";
      setError(/row-level security|violates/i.test(message) ? "You can't build on this paper." : message);
    } finally {
      setBusy(false);
    }
  }

  if (!allowed) {
    return (
      <div className="mt-5 flex flex-col gap-2 border-l border-rule pl-5">
        <p className="font-mono text-[12px] text-muted">% its author doesn&apos;t take ideas built on it. you can still cite it.</p>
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
      <p className="font-mono text-[12px] text-muted">% building on “{paper.title}”</p>
      <div className="flex items-end gap-3">
        <textarea
          rows={3}
          value={body}
          maxLength={IDEA_MAX_LENGTH}
          autoFocus
          placeholder="what does this make you think of? ($math$ works)"
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              post(); // ⌘↵ posts
            }
          }}
          className="flex-1 border border-rule bg-transparent px-3 py-2 text-[15px] leading-6 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
        />
        <IconButton label={busy ? "Posting…" : "Post idea (⌘↵)"} disabled={busy || !body.trim()} onClick={post}>
          {busy ? <Rose label={null} /> : <Icon.send />}
        </IconButton>
      </div>
      {naming && <NameFirst onCancel={() => setNaming(false)} then={() => (setNaming(false), post())} />}
      {(error || nearLimit(body.length, IDEA_MAX_LENGTH)) && (
        <p className="flex justify-between font-mono text-[11px] text-muted">
          <span>{error && <span className="text-error">{error}</span>}</span>
          <CharCount length={body.length} max={IDEA_MAX_LENGTH} />
        </p>
      )}
      {writeIt}
    </div>
  );
}
