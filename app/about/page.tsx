"use client";

import { Rubik_Glitch } from "next/font/google";
import { useState } from "react";

const rubikGlitch = Rubik_Glitch({
  weight: "400",
  subsets: ["latin"],
});
const features = [
  {
    title: "Publish your work",
    description:
      "Write, upload, and share mathematical proofs, scientific papers, and original ideas.",
  },
  {
    title: "Explore research",
    description:
      "Discover publications and ideas across mathematics, science, and other disciplines.",
  },
  {
    title: "Engage with ideas",
    description:
      "Question existing work, exchange perspectives, and develop ideas with others.",
  },
];
const publications = [
  {
    category: "MATHEMATICS",
    type: "Research Article",
    readTime: "8 min read",
    title: "The Mathematics of Human Behavior",
    author: "Alex Morgan",
    date: "November 18, 2026",
    description:
      "An exploration of how mathematical models can help us understand patterns in human decision-making.",
    views: 1240,
    comments: 18,
  },
  {
    category: "PHYSICS",
    type: "Research Article",
    readTime: "10 min read",
    title: "Rethinking the Foundations of Classical Mechanics",
    author: "Jordan Lee",
    date: "November 15, 2026",
    description:
      "Examining the assumptions behind classical mechanics and their relationship to modern physical theory.",
    views: 890,
    comments: 12,
  },
  {
    category: "PSYCHOLOGY",
    type: "Research Article",
    readTime: "6 min read",
    title: "The Zeigarnik Effect: A Mathematical Perspective",
    author: "Sam Rivera",
    date: "November 12, 2026",
    description:
      "Exploring the relationship between unfinished tasks, memory, and mathematical models of cognition.",
    views: 650,
    comments: 9,
  },
];
const questions = [
  {
    title: "What is Theorem?",
    description:
      "Theorem is a platform for publishing, discovering, and discussing research and original ideas.",
  },
  {
    title: "Who can publish on Theorem?",
    description:
      "Students, independent researchers, academics, and anyone interested in sharing meaningful work.",
  },
  {
    title: "What can I publish?",
    description:
      "Mathematical proofs, scientific papers, research articles, and other intellectual work.",
  },
  {
    title: "How does Theorem work?",
    description:
      "Authors share their work, readers explore publications, and the community engages with ideas.",
  },
];

const navigation = [
  { label: "Discover", href: "#discover" },
  { label: "Publishing", href: "#publishing" },
  { label: "Research", href: "#research" },
  { label: "Questions", href: "#questions" },
];

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [sortBy, setSortBy] = useState("LATEST");

  const categories = ["ALL", "MATHEMATICS", "PHYSICS", "PSYCHOLOGY"];

  const filteredPublications =
  activeCategory === "ALL"
    ? publications
    : publications.filter(
        (publication) => publication.category === activeCategory
      );

const sortedPublications = [...filteredPublications].sort((a, b) => {
  if (sortBy === "MOST_READ") {
    return b.views - a.views;
  }

  if (sortBy === "MOST_DISCussed") {
    return b.comments - a.comments;
  }

  return new Date(b.date).getTime() - new Date(a.date).getTime();
});
  return (
    <main className="min-h-screen bg-[#111184] text-white">
      {/* Header */}
      <header className="border-b border-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-5 px-6 py-5 lg:px-12">
          <a
            href="#"
            className={`${rubikGlitch.className} text-3xl font-normal tracking-wide`}
          >
            theorem
          </a>

          <nav className="flex flex-wrap items-center gap-2">
            {navigation.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="border border-white px-4 py-2.5 text-xs transition-colors duration-200 hover:bg-white hover:text-black"
              >
                {item.label}
              </a>
            ))}

            <a
              href="#publishing"
              className="border border-white bg-white px-5 py-2.5 text-xs text-black transition-colors duration-200 hover:bg-[#111184] hover:text-white"
            >
              Join
            </a>
          </nav>
        </div>
      </header>

      {/* Introduction */}
      <section
        id="discover"
        className="mx-auto max-w-[1500px] px-6 py-24 lg:px-12 lg:py-32"
      >
        <div className="max-w-[850px]">
  <p className="mb-6 text-xs font-medium tracking-[0.2em] text-white/70">
    AN INDEPENDENT RESEARCH PLATFORM
  </p>

  <h1 className="max-w-[850px] text-5xl font-semibold leading-[1.05] tracking-[-0.05em] md:text-7xl lg:text-8xl">
    Ideas deserve a place to be developed, challenged, and shared.
  </h1>

  <p className="mt-9 max-w-xl text-base leading-8 text-white/80 md:text-lg">
    Theorem brings together people interested in mathematics,
    science, and intellectual discovery. Publish your work,
    explore research, and participate in the exchange of ideas.
  </p>

  <div className="mt-10 flex flex-wrap gap-3">
    <a
      href="#publishing"
      className="border border-white bg-white px-6 py-3 text-sm text-black transition-colors duration-200 hover:bg-[#111184] hover:text-white"
    >
      Start publishing →
    </a>

    <a
      href="#research"
      className="border border-white px-6 py-3 text-sm transition-colors duration-200 hover:bg-white hover:text-black"
    >
      Explore research
    </a>
  </div>
</div>
      </section>

      {/* Three-column section */}
      <section
        id="publishing"
        className="mx-auto max-w-[1500px] px-6 pb-16 lg:px-12 lg:pb-24"
      >
        <div className="grid gap-8 md:grid-cols-3 md:gap-6">
          {features.map((feature) => (
            <article key={feature.title} className="border-t border-white pt-5">
              <h2 className="text-2xl font-semibold tracking-tight">
                {feature.title}
              </h2>

              <p className="mt-5 max-w-sm text-base leading-7 text-white/85">
                {feature.description}
              </p>

              <a
                href="#research"
                className="mt-12 inline-block border-b border-white pb-1 text-sm font-medium transition-opacity duration-200 hover:opacity-60"
              >
                Learn more →
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* Discover Research */}
<section
  id="research"
  className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-24"
>
  <div className="flex items-end justify-between border-b border-white pb-6">
    <div>
      <p className="mb-5 text-xs font-medium tracking-[0.25em] text-white/70">
        THEOREM / DISCOVER
      </p>
      <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">
        Featured research
      </h2>
    </div>
<div className="flex flex-wrap gap-2 border-b border-white/40 py-5">
  {categories.map((category) => (
    <button
      key={category}
      onClick={() => setActiveCategory(category)}
      className={`border px-4 py-2 text-xs transition-colors duration-200 ${
        activeCategory === category
          ? "border-white bg-white text-[#111184]"
          : "border-white/40 text-white hover:bg-white hover:text-[#111184]"
      }`}
    >
      {category}
    </button>
  ))}
</div>
<div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/40 py-5">
  <p className="text-xs tracking-[0.15em] text-white/70">
    SORT BY
  </p>

  <div className="flex flex-wrap gap-2">
    {[
      { label: "Latest", value: "LATEST" },
      { label: "Most Read", value: "MOST_READ" },
      { label: "Most Discussed", value: "MOST_DISCussed" },
    ].map((option) => (
      <button
        key={option.value}
        onClick={() => setSortBy(option.value)}
        className={`border px-4 py-2 text-xs transition-colors duration-200 ${
          sortBy === option.value
            ? "border-white bg-white text-[#111184]"
            : "border-white/40 text-white hover:bg-white hover:text-[#111184]"
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
</div>
    <a
      href="#research"
      className="hidden text-sm underline underline-offset-4 transition-opacity hover:opacity-60 md:inline-block"
    >
      Explore all research →
    </a>
  </div>

  <div>
    {sortedPublications.map((publication) => (
      <article
        key={publication.title}
        className="grid gap-5 border-b border-white/40 py-10 transition-colors duration-200 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
      >
     <div>
        <p className="text-xs font-medium tracking-[0.15em] text-white/70">
    {publication.category}
       </p>
  
        <p className="mt-3 text-sm text-white">
    {publication.type}
        </p>

        <p className="mt-2 text-sm text-white/70">
    {publication.author}
        </p>

        <p className="mt-1 text-xs text-white/60">
    {publication.date} · {publication.readTime}
        </p>
    </div>

        <div>
          <h3 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
            {publication.title}
          </h3>

          <p className="mt-4 max-w-2xl text-base leading-8 text-white/80">
            {publication.description}
          </p>

          <a
            href="#research"
            className="mt-5 inline-block text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60"
          >
            Read publication →
          </a>
          <p className="mt-5 text-xs text-white/60">
  {publication.views.toLocaleString()} reads · {publication.comments} comments
</p>
        </div>
      </article>
    ))}
  </div>
</section>
{/* Questions */}
<section
  id="questions"
  className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-24"
>
  <div className="border-b border-white pb-6">
    <p className="mb-5 text-xs font-medium tracking-[0.25em] text-white/70">
      THEOREM / FAQ
    </p>
    <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">
      Questions
    </h2>
  </div>

  <div className="grid gap-x-16 md:grid-cols-2">
    {questions.map((question) => (
      <article
        key={question.title}
        className="border-b border-white/40 py-8"
      >
        <h3 className="text-xl font-semibold tracking-tight">
          {question.title}
        </h3>
        <p className="mt-4 max-w-lg text-base leading-7 text-white/80">
          {question.description}
        </p>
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
          <span className="text-xs tracking-wide text-white/60">
            © 2026 Theorem
          </span>
        </div>
      </footer>
    </main>
  );
}
