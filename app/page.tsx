
"use client";

import { useState } from "react";
import { Rubik_Glitch } from "next/font/google";

const rubikGlitch = Rubik_Glitch({
  weight: "400",
  subsets: ["latin"],
});

const publications = [
  {
    category: "MATHEMATICS",
    type: "RESEARCH ARTICLE",
    title: "The Mathematics of Human Behavior",
    author: "Alex Morgan",
    date: "November 18, 2026",
    readTime: "8 min read",
    description:
      "An exploration of how mathematical models can help us understand patterns in human decision-making.",
    views: 1240,
    comments: 18,
  },
  {
    category: "PHYSICS",
    type: "THEORETICAL PAPER",
    title: "Rethinking the Foundations of Classical Mechanics",
    author: "Jordan Lee",
    date: "November 15, 2026",
    readTime: "12 min read",
    description:
      "Examining the assumptions behind classical mechanics and their relationship to modern physical theory.",
    views: 860,
    comments: 24,
  },
  {
    category: "PSYCHOLOGY",
    type: "RESEARCH ESSAY",
    title: "The Zeigarnik Effect: A Mathematical Perspective",
    author: "Sam Rivera",
    date: "November 12, 2026",
    readTime: "6 min read",
    description:
      "Exploring unfinished tasks, memory, and mathematical models of cognition.",
    views: 1560,
    comments: 32,
  },
];

const categories = [
  "ALL",
  "MATHEMATICS",
  "PHYSICS",
  "PSYCHOLOGY",
];

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");

  const filteredPublications =
    activeCategory === "ALL"
      ? publications
      : publications.filter(
          (publication) => publication.category === activeCategory
        );

  const sortedPublications = [...filteredPublications].sort((a, b) => {
    if (sortBy === "MOST_READ") return b.views - a.views;
    if (sortBy === "MOST_DISCussed") return b.comments - a.comments;

    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  return (
    <main className="min-h-screen bg-[#111184] text-white">

      
{/* Header */}
<header className="border-b border-white">
  <div className="mx-auto flex max-w-[1500px] items-center justify-between px-6 py-5 lg:px-12">
    <a
      href="/"
      className={`${rubikGlitch.className} text-3xl font-normal tracking-wide`}
    >
      theorem
    </a>

    

<nav className="flex items-center gap-2">
  <a
    href="/"
    className="border border-white bg-white px-5 py-3 text-xs text-[#111184] transition-colors hover:bg-transparent hover:text-white"
  >
    DISCOVER
  </a>

  <a
    href="/about"
    className="border border-white px-5 py-3 text-xs text-white transition-colors hover:bg-white hover:text-[#111184]"
  >
    ABOUT
  </a>

  <a
    href="/publish"
    className="border border-white bg-white px-5 py-3 text-xs font-semibold text-[#111184] transition-colors hover:bg-transparent hover:text-white"
  >
    PUBLISH →
  </a>
</nav>


  </div>
</header>


      {/* Introduction */}
      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 text-xs font-medium tracking-[0.25em] text-white/65">
          THEOREM / DISCOVER
        </p>

        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
          Research without boundaries.
        </h1>

        <p className="mt-7 max-w-xl text-base leading-8 text-white/80 md:text-lg">
          Explore ideas, challenge existing work, and discover new
          perspectives across mathematics, science, and beyond.
        </p>
      </section>

      {/* Discovery Feed */}
      <section className="mx-auto max-w-[1500px] px-6 pb-24 lg:px-12">

        {/* Feed heading */}
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-white pb-6">
          <div>
            <p className="mb-4 text-xs font-medium tracking-[0.25em] text-white/65">
              THEOREM / PUBLICATIONS
            </p>

            <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">
              Discover
            </h2>
          </div>

          <p className="text-xs tracking-wide text-white/65">
            IDEAS · RESEARCH · DISCOVERY
          </p>
        </div>

        {/* Categories */}
        <div className="flex flex-wrap gap-2 border-b border-white/40 py-5">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`border px-4 py-2.5 text-xs transition-colors duration-200 ${
                activeCategory === category
                  ? "border-white bg-white text-[#111184]"
                  : "border-white/50 text-white hover:bg-white hover:text-[#111184]"
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Sorting */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/40 py-5">
          <p className="text-xs font-medium tracking-[0.15em] text-white/65">
            BROWSE PUBLICATIONS
          </p>

          <div className="flex flex-wrap gap-5 text-xs">
            {[
              { label: "Latest", value: "LATEST" },
              { label: "Most Read", value: "MOST_READ" },
              { label: "Most Discussed", value: "MOST_DISCussed" },
            ].map((option) => (
              <button
                key={option.value}
                onClick={() => setSortBy(option.value)}
                className={`transition-opacity ${
                  sortBy === option.value
                    ? "font-semibold text-white underline underline-offset-4"
                    : "text-white/60 hover:text-white"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Publications */}
        <div>
          {sortedPublications.map((publication) => (
            <article
              key={publication.title}
              className="grid gap-5 border-b border-white/40 py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.15em] text-white/75">
                  {publication.category}
                </p>

                <p className="mt-3 text-sm text-white">
                  {publication.type}
                </p>

                <p className="mt-5 text-sm text-white/75">
                  {publication.author}
                </p>

                <p className="mt-1 text-xs leading-6 text-white/55">
                  {publication.date}
                  <br />
                  {publication.readTime}
                </p>
              </div>

              <div>
                <h3 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
                  {publication.title}
                </h3>

                <p className="mt-4 max-w-2xl text-base leading-8 text-white/80">
                  {publication.description}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <a
                    href="#"
                    className="text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60"
                  >
                    Read publication →
                  </a>

                  <p className="text-xs text-white/60">
                    {publication.views.toLocaleString()} reads
                    {" · "}
                    {publication.comments} comments
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-6 py-7 lg:px-12">
          <span className={`${rubikGlitch.className} text-xl font-normal tracking-wide`}>
            theorem
          </span>

          <span className="text-sm text-white/75">
            Research. Ideas. Discovery.
          </span>

          <a
            href="/about"
            className="text-xs text-white/65 underline underline-offset-4 hover:text-white"
          >
            About Theorem
          </a>
        </div>
      </footer>
    </main>
  );
}
