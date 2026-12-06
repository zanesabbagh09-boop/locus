"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { IdeaPost } from "@/components/FeedCards";
import { BUTTON, ERROR, HINT, INPUT, LABEL, PRIMARY, SMALL, chip } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { postIdea, IDEA_MAX_LENGTH } from "@/lib/ideas";
import { FIELDS, fieldColor } from "@/lib/fields";

// The two ways to publish, as two panels: an idea (written right here) or a paper (written in the editor).
const CHOICE = (on: boolean) =>
  `flex flex-col border bg-panel p-6 text-left transition-colors md:p-7 ${on ? "border-accent" : "border-rule hover:border-accent"}`;

export default function PublishPage() {
  const [showIdeaForm, setShowIdeaForm] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [me, setMe] = useState<{ id: string; name: string } | null>(null); // for the preview's byline
  const [body, setBody] = useState("");
  const [field, setField] = useState("");
  const [posting, setPosting] = useState(false);
  const [message, setMessage] = useState("");
  const [posted, setPosted] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user;
        setSignedIn(!!user);
        // the same byline postIdea writes: the account's name, or the part of the email before the @
        if (user) setMe({ id: user.id, name: (user.user_metadata?.full_name as string | undefined)?.trim() || user.email?.split("@")[0] || "Anonymous" });
      });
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

  const next = !body.trim() ? "write your idea" : !field ? "choose its field" : null; // what's still missing
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />

      <section className="mx-auto max-w-[980px] px-6 pb-24 pt-16 lg:px-12 lg:pt-24">
        <p className="font-mono text-[13px] text-muted">\publish</p>
        <h1 className="mt-5 text-5xl leading-none md:text-7xl">what are you sharing?</h1>
        <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Contribute to the exchange of ideas: share a thought, or publish a whole paper.</p>

        <div className="mt-12 grid gap-3 md:grid-cols-2">
          <button type="button" aria-expanded={showIdeaForm} onClick={() => setShowIdeaForm(!showIdeaForm)} className={CHOICE(showIdeaForm)}>
            <span className="font-mono text-[13px] text-muted">\idea</span>
            <span className="mt-6 text-[30px] leading-tight text-paper">share an idea</span>
            <span className="mt-3 text-[15.5px] leading-7 text-soft">A question, an observation, or a thought still in progress. It goes on Discover as soon as you share it.</span>
            <span className="mt-8 font-mono text-[13px] text-accent">{showIdeaForm ? "close ↑" : "write it here ↓"}</span>
          </button>
          <Link href="/create" className={CHOICE(false)}>
            <span className="font-mono text-[13px] text-muted">\paper</span>
            <span className="mt-6 text-[30px] leading-tight text-paper">write a paper</span>
            <span className="mt-3 text-[15.5px] leading-7 text-soft">Research, an essay, or theoretical work, written in LaTeX. Publish it from the editor when it&apos;s ready.</span>
            <span className="mt-8 font-mono text-[13px] text-accent">open the editor →</span>
          </Link>
        </div>

        {/* The idea, written here, with how it will look on Discover beside it */}
        {showIdeaForm && (
          <div className="mt-10 border-t border-rule pt-8">
            {signedIn === false ? (
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-rule px-4 py-3">
                <p className="text-[15px] text-soft">Sharing an idea needs an account.</p>
                <Link href="/sign-in" className={PRIMARY}>
                  sign in to share →
                </Link>
              </div>
            ) : posted ? (
              <div className="border-l-2 border-[#859900] py-1 pl-5">
                <p className="text-[17px] text-paper">Shared. It&apos;s on Discover now.</p>
                <div className="mt-4 flex flex-wrap items-center gap-5">
                  <Link href="/" className={BUTTON}>
                    see it on discover →
                  </Link>
                  <button type="button" onClick={() => setPosted(false)} className={SMALL}>
                    share another
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="flex flex-col gap-5">
                  <label className="block">
                    <span className={`${LABEL} flex justify-between`}>
                      your idea
                      <span className="text-faint">
                        {body.length} / {IDEA_MAX_LENGTH}
                      </span>
                    </span>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !next && !posting) {
                          e.preventDefault();
                          share(); // ⌘↵ shares
                        }
                      }}
                      maxLength={IDEA_MAX_LENGTH}
                      placeholder="What's on your mind?"
                      autoFocus // opening the form means you're about to write (and on a phone, this scrolls to it)
                      rows={7}
                      className={`${INPUT} resize-y text-[16px] leading-7`}
                    />
                  </label>
                  <p className={HINT}>$…$ for inline math, $$…$$ for display. end with a ? and it&apos;s posted as a \question.</p>
                  <div>
                    <span className={LABEL}>field</span>
                    <div className="flex flex-wrap gap-1.5">
                      {FIELDS.map((f) => (
                        <button key={f} type="button" aria-pressed={field === f} onClick={() => setField(f)} className={chip(field === f)}>
                          <span className="h-2 w-2 rounded-full" style={{ background: fieldColor(f) }} />
                          {f.toLowerCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <button type="button" onClick={share} disabled={posting || next !== null} className={PRIMARY}>
                      {posting ? "sharing…" : "share idea →"}
                    </button>
                    {next ? <span className={HINT}>next: {next}</span> : <span className={`${HINT} max-md:hidden`}>⌘↵ shares it</span>}
                  </div>
                  {message && <p className={ERROR}>{message}</p>}
                </div>

                <div>
                  <span className={LABEL}>how it will look on discover</span>
                  {body.trim() ? (
                    <IdeaPost
                      idea={{ id: "preview", authorId: me?.id ?? "", authorName: me?.name ?? "you", field: field || "?", body, createdAt: 0, buildsOn: null }}
                      date="today"
                    />
                  ) : (
                    <div className="flex min-h-36 items-center justify-center border border-dashed border-rule px-5">
                      <p className={HINT}>% your idea shows here as you write it</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <SiteFooter />
    </main>
  );
}
