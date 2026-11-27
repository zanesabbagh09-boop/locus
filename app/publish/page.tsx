"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import { createClient } from "@/lib/supabase/client";
import { postIdea, IDEA_MAX_LENGTH } from "@/lib/ideas";
import { FIELDS } from "@/lib/fields";

const PRIMARY =
  "border border-paper bg-paper px-5 py-3 text-xs font-semibold text-ink transition-colors hover:bg-transparent hover:text-paper disabled:opacity-50";
const TEXT_LINK = "text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60";

export default function PublishPage() {
  const [showIdeaForm, setShowIdeaForm] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [body, setBody] = useState("");
  const [field, setField] = useState("");
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState("");
  const [posted, setPosted] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setSignedIn(!!data.session));
  }, []);

  async function share() {
    setPosting(true);
    setMessage("");
    try {
      await postIdea(body, field);
      setBody("");
      setPosted(true);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not share your idea.");
    } finally {
      setPosting(false);
    }
  }

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />

      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 text-xs font-medium tracking-[0.25em] text-paper/65">LOCUS / PUBLISH</p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
          What are you sharing?
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-paper/80 md:text-lg">
          Contribute to the exchange of ideas. Share a thought or publish a complete article.
        </p>

        {/* The two choices (your original cards) */}
        <div className="mt-16 grid gap-6 md:grid-cols-2">
          <button
            onClick={() => setShowIdeaForm(!showIdeaForm)}
            className="border border-paper/50 p-10 text-left transition-colors hover:bg-paper hover:text-ink"
          >
            <p className="mb-12 text-xs tracking-[0.2em] opacity-60">01 / IDEA</p>
            <h2 className="mb-4 text-3xl">Share an idea</h2>
            <p className="text-sm leading-6 opacity-70">
              Share a question, observation, or developing thought with the community.
            </p>
            <p className="mt-10 text-sm">{showIdeaForm ? "Close ↑" : "Continue →"}</p>
          </button>

          <Link
            href="/create"
            className="border border-paper/50 p-10 transition-colors hover:bg-paper hover:text-ink"
          >
            <p className="mb-12 text-xs tracking-[0.2em] opacity-60">02 / ARTICLE</p>
            <h2 className="mb-4 text-3xl">Write an article</h2>
            <p className="text-sm leading-6 opacity-70">
              Publish a complete piece of writing, research, or theoretical work.
            </p>
            <p className="mt-10 text-sm">Continue →</p>
          </Link>
        </div>

        {/* The idea form */}
        {showIdeaForm && (
          <div className="mt-12 border-t border-paper/40 pt-10">
            <p className="mb-8 text-xs font-medium tracking-[0.25em] text-paper/65">SHARE AN IDEA</p>

            {signedIn === false ? (
              <div>
                <p className="text-base leading-8 text-paper/80">Sharing an idea needs an account.</p>
                <Link href="/sign-in" className={`mt-4 inline-block ${TEXT_LINK}`}>
                  Sign in to share →
                </Link>
              </div>
            ) : posted ? (
              <div>
                <p className="text-base leading-8 text-paper/80">Shared. It&apos;s now on Discover.</p>
                <div className="mt-4 flex gap-6">
                  <Link href="/" className={TEXT_LINK}>
                    See it on Discover →
                  </Link>
                  <button onClick={() => setPosted(false)} className={TEXT_LINK}>
                    Share another
                  </button>
                </div>
              </div>
            ) : (
              <>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={IDEA_MAX_LENGTH}
                  placeholder="What's on your mind?"
                  rows={6}
                  className="w-full resize-none border-b border-paper/40 bg-transparent py-4 text-base leading-8 outline-none placeholder:text-paper/40"
                />

                <div className="mt-3 flex flex-wrap justify-between gap-4 text-xs text-paper/55">
                  <span>Use $…$ for inline math and $$…$$ for display math.</span>
                  <span>
                    {body.length} / {IDEA_MAX_LENGTH}
                  </span>
                </div>

                {body.trim() && (
                  <div className="mt-8 border-l border-paper/40 pl-6">
                    <p className="mb-3 text-xs tracking-[0.2em] text-paper/55">PREVIEW</p>
                    <MathText text={body} className="text-lg leading-8" />
                  </div>
                )}

                <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
                  <select
                    value={field}
                    onChange={(e) => setField(e.target.value)}
                    className="border border-paper/40 bg-ink px-4 py-3 text-sm text-paper"
                  >
                    <option value="">Choose a field</option>
                    {FIELDS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>

                  <button onClick={share} disabled={posting} className={PRIMARY}>
                    {posting ? "SHARING…" : "SHARE IDEA →"}
                  </button>
                </div>

                {message && <p className="mt-6 text-sm text-paper/80">{message}</p>}
              </>
            )}
          </div>
        )}
      </section>

      <SiteFooter />
    </main>
  );
}