"use client";

import { useState } from "react";
import Link from "next/link";
import { Rubik_Glitch } from "next/font/google";

const rubikGlitch = Rubik_Glitch({
  weight: "400",
  subsets: ["latin"],
});

export default function PublishPage() {
  const [showIdeaForm, setShowIdeaForm] = useState(false);

  return (
    <main className="min-h-screen bg-[#111184] text-white">
      <header className="flex items-center justify-between border-b border-white/30 px-10 py-6">
        <Link href="/" className={`${rubikGlitch.className} text-3xl`}>
          theorem
        </Link>

        <nav className="flex items-center gap-2">
          <Link href="/" className="border border-white bg-white px-5 py-3 text-xs text-[#111184]">
            DISCOVER
          </Link>
          <Link href="/about" className="border border-white px-5 py-3 text-xs text-white">
            ABOUT
          </Link>
          <Link href="/publish" className="border border-white bg-white px-5 py-3 text-xs font-semibold text-[#111184]">
            PUBLISH →
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-5xl px-8 py-24">
        <p className="mb-5 text-xs tracking-[0.3em] text-white/60">
          PUBLISH
        </p>

        <h1 className="mb-5 text-5xl font-medium tracking-tight">
          What are you sharing?
        </h1>

        <p className="mb-16 max-w-xl text-base leading-7 text-white/65">
          Contribute to the exchange of ideas. Share a thought or publish a
          complete article.
        </p>

        <div className="grid gap-6 md:grid-cols-2">
          <button
            onClick={() => setShowIdeaForm(!showIdeaForm)}
            className="border border-white/50 p-10 text-left transition-colors hover:bg-white hover:text-[#111184]"
          >
            <p className="mb-12 text-xs tracking-[0.2em] opacity-60">
              01 / IDEA
            </p>
            <h2 className="mb-4 text-3xl">Share an idea</h2>
            <p className="text-sm leading-6 opacity-70">
              Share a question, observation, or developing thought with the
              community.
            </p>
            <p className="mt-10 text-sm">Continue →</p>
          </button>

          <Link
            href="/publish/article"
            className="border border-white/50 p-10 transition-colors hover:bg-white hover:text-[#111184]"
          >
            <p className="mb-12 text-xs tracking-[0.2em] opacity-60">
              02 / ARTICLE
            </p>
            <h2 className="mb-4 text-3xl">Write an article</h2>
            <p className="text-sm leading-6 opacity-70">
              Publish a complete piece of writing, research, or theoretical
              work.
            </p>
            <p className="mt-10 text-sm">Continue →</p>
          </Link>
        </div>

        {showIdeaForm && (
          <div className="mt-12 border-t border-white/30 pt-10">
            <h2 className="mb-8 text-2xl">Share your idea</h2>

            <input
              type="text"
              placeholder="Give your idea a title..."
              className="mb-5 w-full border-b border-white/40 bg-transparent py-4 text-lg outline-none placeholder:text-white/40"
            />

            <textarea
              placeholder="What's on your mind?"
              rows={6}
              className="w-full resize-none border-b border-white/40 bg-transparent py-4 text-sm leading-7 outline-none placeholder:text-white/40"
            />

            <select className="mt-6 border border-white/40 bg-[#111184] px-4 py-3 text-sm text-white">
              <option value="">Discipline (optional)</option>
              <option>Mathematics</option>
              <option>Physics</option>
              <option>Biology</option>
              <option>Computer Science</option>
              <option>Philosophy</option>
              <option>Economics</option>
              <option>Other</option>
            </select>

            <p className="mt-8 text-xs text-white/50">
              Idea publishing is currently a prototype.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
