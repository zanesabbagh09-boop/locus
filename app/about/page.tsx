"use client";

import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useState } from "react";

const features = [
  {
    title: "publish your work",
    description:
      "Write, upload, and share mathematical proofs, scientific papers, and original ideas.",
  },
  {
    title: "explore research",
    description:
      "Discover publications and ideas across mathematics, science, and other disciplines.",
  },
  {
    title: "engage with ideas",
    description:
      "Question existing work, exchange perspectives, and develop ideas with others.",
  },
];
const publications = [
  {
    category: "MATHEMATICS",
    type: "research article",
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
    type: "research article",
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
    type: "research article",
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
    title: "what is locus?",
    description:
      "locus is a platform for publishing, discovering, and discussing research and original ideas.",
  },
  {
    title: "who can publish on locus?",
    description:
      "Students, independent researchers, academics, and anyone interested in sharing meaningful work.",
  },
  {
    title: "what can i publish?",
    description:
      "Mathematical proofs, scientific papers, research articles, and other intellectual work.",
  },
  {
    title: "how does locus work?",
    description:
      "Authors share their work, readers explore publications, and the community engages with ideas.",
  },
];

const navigation = [
  { label: "\\discovery", href: "#discover" },
  { label: "\\publishing", href: "#publishing" },
  { label: "\\research", href: "#research" },
  { label: "\\questions", href: "#questions" },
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
    <main className="min-h-screen bg-ink text-paper">
      {/* Header */}
      <SiteHeader active="about" />

      {/* Section links: jump to parts of this page */}
      <div className="mx-auto max-w-[1500px] px-6 lg:px-12">
        <nav className="flex flex-wrap gap-2 border-b border-rule-strong py-5">
          {navigation.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="border border-rule-strong px-4 py-2.5 font-mono text-sm text-paper transition-colors duration-200 hover:bg-paper hover:text-ink"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      {/* Introduction */}
      <section
        id="discover"
        className="mx-auto max-w-[1500px] px-6 py-24 lg:px-12 lg:py-32"
      >
        <div className="max-w-[850px]">
  <p className="mb-6 font-mono text-sm text-muted">
    % an independent research platform
  </p>

  <h1 className="max-w-[850px] text-5xl font-normal leading-[1.05] md:text-7xl lg:text-8xl">
    ideas deserve a place to be developed, challenged, and shared.
  </h1>

  <p className="mt-9 max-w-xl text-base leading-8 text-soft md:text-lg">
    locus brings together people interested in mathematics,
    science, and intellectual discovery. publish your work,
    explore research, and participate in the exchange of ideas.
  </p>

  <div className="mt-10 flex flex-wrap gap-3">
    <a
      href="#publishing"
      className="border border-paper bg-paper px-6 py-3 text-sm text-ink transition-colors duration-200 hover:bg-ink hover:text-paper"
    >
      start publishing →
    </a>

    <a
      href="#research"
      className="border border-paper px-6 py-3 text-sm transition-colors duration-200 hover:bg-paper hover:text-ink"
    >
      explore research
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
            <article key={feature.title} className="border-t border-paper pt-5">
              <h2 className="text-2xl font-semibold">
                {feature.title}
              </h2>

              <p className="mt-5 max-w-sm text-base leading-7 text-soft">
                {feature.description}
              </p>

              <a
                href="#research"
                className="mt-12 inline-block border-b border-paper pb-1 text-sm font-medium transition-opacity duration-200 hover:opacity-60"
              >
                learn more →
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
  <div className="flex items-end justify-between border-b border-paper pb-6">
    <div>
      <p className="mb-5 font-mono text-sm text-muted">\discover</p>
      <h2 className="text-4xl font-semibold md:text-5xl">
        featured research
      </h2>
    </div>
<div className="flex flex-wrap gap-2 border-b border-rule-strong py-5">
  {categories.map((category) => (
    <button
      key={category}
      onClick={() => setActiveCategory(category)}
      className={`border px-4 py-2 text-xs transition-colors duration-200 ${
        activeCategory === category
          ? "border-paper bg-paper text-ink"
          : "border-rule-strong text-paper hover:bg-paper hover:text-ink"
      }`}
    >
      {category.toLowerCase()}
    </button>
  ))}
</div>
<div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule-strong py-5">
  <p className="text-xs text-muted">
    sort by
  </p>

  <div className="flex flex-wrap gap-2">
    {[
      { label: "latest", value: "LATEST" },
      { label: "most read", value: "MOST_READ" },
      { label: "most discussed", value: "MOST_DISCussed" },
    ].map((option) => (
      <button
        key={option.value}
        onClick={() => setSortBy(option.value)}
        className={`border px-4 py-2 text-xs transition-colors duration-200 ${
          sortBy === option.value
            ? "border-paper bg-paper text-ink"
            : "border-rule-strong text-paper hover:bg-paper hover:text-ink"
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
      explore all research →
    </a>
  </div>

  <div>
    {sortedPublications.map((publication) => (
      <article
        key={publication.title}
        className="grid gap-5 border-b border-rule-strong py-10 transition-colors duration-200 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
      >
     <div>
        <p className="text-xs font-medium text-muted">
    {publication.category.toLowerCase()}
       </p>
  
        <p className="mt-3 text-sm text-paper">
    {publication.type}
        </p>

        <p className="mt-2 text-sm text-muted">
    {publication.author}
        </p>

        <p className="mt-1 text-xs text-muted">
    {publication.date} · {publication.readTime}
        </p>
    </div>

        <div>
          <h3 className="max-w-3xl text-3xl font-semibold leading-tight md:text-4xl">
            {publication.title}
          </h3>

          <p className="mt-4 max-w-2xl text-base leading-8 text-soft">
            {publication.description}
          </p>

          <a
            href="#research"
            className="mt-5 inline-block text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60"
          >
            read publication →
          </a>
          <p className="mt-5 text-xs text-muted">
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
  <div className="border-b border-paper pb-6">
    <p className="mb-5 font-mono text-sm text-muted">\faq</p>
    <h2 className="text-4xl font-semibold md:text-5xl">
      questions
    </h2>
  </div>

  <div className="grid gap-x-16 md:grid-cols-2">
    {questions.map((question) => (
      <article
        key={question.title}
        className="border-b border-rule-strong py-8"
      >
        <h3 className="text-xl font-semibold">
          {question.title}
        </h3>
        <p className="mt-4 max-w-lg text-base leading-7 text-soft">
          {question.description}
        </p>
      </article>
    ))}
  </div>
</section>
      {/* Footer */}
      <SiteFooter />
    </main>
  );
}
