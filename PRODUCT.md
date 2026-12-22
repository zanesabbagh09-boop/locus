# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

locus has no single primary user. The user confirmed all four of these groups (Dec 2026):

- **Students writing math:** high school and college students writing up proofs, notes and first papers.
- **Researchers:** grad students and researchers publishing papers and results.
- **Independent thinkers:** anyone with an idea or a problem worth writing up, with or without a school or institution.
- **Readers:** people who come to read papers and explore the map.

## Product Purpose

locus (formerly "theorem") is a place to write, publish and discover mathematical and academic work. The site describes itself as: "Write, publish, and discover mathematical and academic work."

You write LaTeX that typesets as you go, then publish it to a page of its own. From there it reaches a shared feed and map, where people find it, discuss it and build on it.

Success measures are not decided yet.

## Positioning

The user confirmed all four of these as what locus does that Overleaf, arXiv or Substack can't:

- **Real LaTeX, zero setup:** pdfLaTeX from TeX Live, compiled to WebAssembly, runs in the browser tab. It typesets the page a moment after you stop typing. Nothing to install, and no account needed to start.
- **One shared map:** everything published (papers, theorems, ideas, problems, people) becomes a point on the locus map, linked to what it builds on.
- **Design without code:** a design panel restyles a paper (fonts, sizes, spacing, margins, paper, colors, page numbers) without touching its LaTeX. For anything the panel controls, the panel's settings win over the source.
- **Ideas build on papers:** short ideas, replies, upvotes and referee reports grow around each paper.

## Operating Context

- Writers work in the in-browser editor at /create and /documents/[id]: LaTeX source beside a live PDF, plus tabs for graphs, images and design.
- Without an account, drafts are kept in the browser and imported on sign-up. Sign-in is by Google or an emailed code.
- Readers arrive through:
  - Discover: the feed plus a field of dots, one for each paper;
  - paper pages (/p/[slug]);
  - field, journal, list and profile pages;
  - the weekly gazette;
  - the Atom feed.
- A published paper gets its own page and a PDF link that search engines and Google Scholar can read.

## Capabilities and Constraints

- **Permanent constraint (confirmed):** locus is free forever, with no paid plans.
- **Current behavior, not a permanent rule:** the user did not mark these as binding (Dec 2026):
  - writing needs no account;
  - the voice is all lowercase, with LaTeX-command names such as \discover and \write;
  - output is always real pdfLaTeX.
- **Features in the code:**
  - the live-compiling editor;
  - the design panel;
  - a graphs tool, 2D and 3D, exported to the paper as pgfplots;
  - publishing of papers and short ideas;
  - Discover, and \locus: everything you write, each subject a curve in dots, every paper one more line of it.
- **Rooms in the code:**
  - \thebook: upvoted theorems by field;
  - \problems: numbered open problems;
  - journals, lists, seminars and the gazette;
  - the library and templates;
  - profiles, notifications, embeddable paper and theorem cards, and settings with themes.
- **Technical:**
  - Next.js 16 App Router, React 19, Tailwind 4 and TypeScript, with Monaco, Supabase and pdf.js;
  - hosted on Vercel at locus.pub;
  - TeX runs on the reader's computer; the first compile downloads about 17 MB.

## Brand Commitments

- Name: locus, written in lowercase. Domain: locus.pub.
- Mark: the rose curve r = cos 5θ, five petals drawn as one closed stroke, around a filled centre dot.
- Line in use: "every idea starts as a point."

## Evidence on Hand

- The live product demos on /about, in components/about/: compile, design panel and graphs; and a still of a sample \locus.
- Sample paper used across demos: "On the Basel problem".
- The design-count figure on /about, about 5.0 × 10^28 page designs, is computed from the design panel's options.
- No testimonials, user numbers, press or benchmarks exist yet. Do not invent them.

## Product Principles

1. Writing starts instantly: no install, no setup, and the page typesets itself.
2. Everything published is a point on one map, connected to what it builds on.
3. Work grows by building on work: ideas, replies, upvotes and reports attach to papers.
4. A paper's look is a choice, not a LaTeX skill.
5. locus is free for everyone.
