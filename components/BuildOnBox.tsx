"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon, IconButton } from "@/components/PostActions";
import { IDEA_MAX_LENGTH, postIdea, type Idea } from "@/lib/ideas";
import type { PublicationSummary } from "@/lib/publications";

// "Build on" a paper: an idea in the paper's field, linked to it (shown on Discover as a quote card).
export default function BuildOnBox({ paper, signedIn, onPosted }: { paper: PublicationSummary; signedIn: boolean; onPosted: (idea: Idea) => void }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function post() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      onPosted(await postIdea(body, paper.field, paper.id));
      setBody("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post that");
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <Link href="/sign-in" className="mt-5 block w-fit font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
        sign in to build on this →
      </Link>
    );
  }
  return (
    <div className="mt-5 flex flex-col gap-2 border-l border-rule pl-5">
      <p className="font-mono text-[12px] text-muted">% building on “{paper.title}”: your idea will link to it</p>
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
          className="flex-1 border border-rule bg-transparent px-3 py-2 text-[15px] leading-6 text-paper outline-none transition-colors placeholder:text-faint focus:border-accent"
        />
        <IconButton label={busy ? "Posting…" : "Post idea (⌘↵)"} disabled={busy || !body.trim()} onClick={post}>
          <Icon.send />
        </IconButton>
      </div>
      <p className="flex justify-between font-mono text-[11px] text-faint">
        <span>{error && <span className="text-[#dc322f]">{error}</span>}</span>
        <span className="font-mono">
          {body.length}/{IDEA_MAX_LENGTH}
        </span>
      </p>
    </div>
  );
}
