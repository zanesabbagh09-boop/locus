---
name: locus
description: Write, publish, and discover mathematical and academic work.
colors:
  ink: "#002b36"
  panel: "#073642"
  paper: "#eeb21f"
  accent: "#ffc53d"
  soft: "#93a1a1"
  muted: "#839496"
  faint: "#586e75"
  rule: "#0b4252"
  rule-strong: "#586e75"
  bright: "#fdf6e3"
  error: "#f26a62"
  field-mathematics: "#268bd2"
  field-physics: "#6c71c4"
  field-computer-science: "#2aa198"
  field-economics: "#cb4b16"
  field-biology: "#859900"
  field-psychology: "#d33682"
  field-philosophy: "#dc322f"
  field-other: "#b58900"
typography:
  display:
    fontFamily: "CMU Serif, Latin Modern Roman, Georgia, serif"
    fontSize: "4.5rem"
    fontWeight: 400
    lineHeight: 1.04
    letterSpacing: "0em"
  headline:
    fontFamily: "CMU Serif, Latin Modern Roman, Georgia, serif"
    fontSize: "3rem"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0em"
  title:
    fontFamily: "CMU Serif, Latin Modern Roman, Georgia, serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.4
  lead:
    fontFamily: "CMU Serif, Latin Modern Roman, Georgia, serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 2
  body:
    fontFamily: "CMU Serif, Latin Modern Roman, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "CMU Typewriter Text, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  hint:
    fontFamily: "CMU Typewriter Text, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: "0px"
  full: "9999px"
spacing:
  gutter: "24px"
  gutter-wide: "48px"
  section: "64px"
  section-wide: "96px"
  sidebar: "16rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 20px"
  button-primary-hover:
    backgroundColor: "transparent"
    textColor: "{colors.accent}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 20px"
  button-secondary-hover:
    textColor: "{colors.accent}"
  button-small:
    backgroundColor: "transparent"
    textColor: "{colors.soft}"
    typography: "{typography.hint}"
    rounded: "{rounded.none}"
    padding: "6px 12px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "10px 12px"
  blueprint-box:
    backgroundColor: "transparent"
    rounded: "{rounded.none}"
    padding: "24px"
  nav-command:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
  nav-command-active:
    textColor: "{colors.paper}"
---

# Design System: locus

## Overview

**Creative North Star: "Nocturne"**

locus is a LaTeX document read at night. The page is Solarized's deep teal, and the type is Knuth's Computer Modern set in gold, the same face the papers are typeset in, so the site and the work on it read as one document. Nothing is decorated to look academic. The site is built from what LaTeX already has: `\commands` for navigation, `%` comments for hints, `\tableofcontents`, numbered sections, description lists, rules.

The surface is quiet and drawn rather than filled. Boxes are hairline outlines with square corners. Where a box needs presence, it sits on dotted graph paper with corner marks in its field's color. Color carries meaning, never ornament. Gold means primary text and action, the gray steps rank everything else, and the eight Solarized hues mark the eight fields wherever a paper appears. Motion is botanical. Things on the map bloom, draw themselves in and open like petals, once, and hold still for anyone who prefers reduced motion. The flower itself is always three-dimensional, made of points of light.

locus rejects the generic vibe-coded SaaS look (gradients, rounded cards, emoji icons) and anything that feels extra or decorative instead of readable. If an element doesn't help someone read, write or find work, it goes.

There is a second theme, **night** (`data-theme="black"`): pure black, white type, gray steps. It swaps every color token and keeps every rule.

**Key Characteristics:**
- One typeface family everywhere: CMU Serif for words, CMU Typewriter for `\commands` and hints.
- Lowercase voice; commands as labels (`\create`, `\discover`).
- Square corners, 1px rules, no fills except the one primary action.
- Gold on deep teal; gray steps for hierarchy; field hues only for fields.
- Dotted graph paper and corner marks as the signature surface.

## Colors

Solarized dark with a gold voice: one warm accent on a cold, deep field, and a gray ladder doing the rest of the work.

### Primary
- **Lamplight Gold** (#eeb21f, `paper`): primary text — titles, headings, body where it must lead, the active nav item.
- **Struck Gold** (#ffc53d, `accent`): the action color — `\create`, links, filters, focus rings, hover states, the logo.

### Neutral
- **Nocturne Teal** (#002b36, `ink`): the page. Also the text color on a gold fill.
- **Deep Panel** (#073642, `panel`): the editor, raised panels, hover fills, selection tint.
- **Vellum Gray** (#93a1a1, `soft`): descriptions and longer copy.
- **Margin Gray** (#839496, `muted`): labels, meta, section numbers, `%` hints, placeholders and inactive nav. 4.75:1 on ink.
- **Pencil Gray** (#586e75, `faint`): decoration only — dividers' glyphs, the select arrow, graph axes. About 2.8:1 on ink: never for text, placeholders or nav.
- **Rule Teal** (#0b4252, `rule`): thin dividers and box outlines.
- **Strong Rule** (#586e75, `rule-strong`): outlines that must hold their own: secondary buttons, blueprint boxes.
- **Bright Vellum** (#fdf6e3, `bright`): graph highlights only — the lit line, notes on a plot.

### Status
- **Error Red** (#f26a62, `error`): something went wrong — the `\\error` word, an error box's border, a failed-compile dot. Solarized red lifted to 5:1 so error text reads, and kept apart from Philosophy's #dc322f. Errors say what went wrong and offer `\\retry`.
- **Saved Green** (#859900): the small "saved" / "in your paper" dot only.

### Field Hues
The eight Solarized accents, one per field (`lib/fields.ts`): Mathematics #268bd2, Physics #6c71c4, Computer Science #2aa198, Economics #cb4b16, Biology #859900, Psychology #d33682, Philosophy #dc322f, Other #b58900. They arrive as `--field` and color corner marks, map points, petals and dots.

### Named Rules
**The Gold Is Spoken Rule.** Gold is for what the reader should read first or press. Secondary copy steps down the gray ladder (soft, muted, faint); it never goes a dimmer gold.

**The Field Hue Rule.** A Solarized accent means a field. Never use one for status, decoration or emphasis outside field identity Status colors (above) and stamps (below) are the only exceptions; on a stamp the word carries the status and the hue only reinforces it. Kinds of things (on the map, in notifications, template groups) are told apart by steps of gold and gray, position and words, never by field hues. The editor's Solarized syntax colors stay inside code and LaTeX source too; they never become interface accents.

**The Work Brings the Color Rule.** The interface is gold and grays. Every other color on screen comes from the work: a field, a graph, the flower, a paper's own design.

**The Readable Hint Rule.** Any text a reader needs, even a `%` hint, a placeholder or an inactive nav link, is `muted` or brighter. `faint` is for decoration only.

## Typography

**Display / Body Font:** CMU Serif (Computer Modern), self-hosted, with Latin Modern Roman and Georgia behind it. It is the LaTeX face, so the site speaks in the same voice as the papers.

**Label / Command Font:** CMU Typewriter Text, the `\texttt` face, for `\commands`, `%` hints, code, counts and keyboard keys. It is never used for running prose.

Computer Modern's hairlines thin out on a dark page, so `body` carries `-webkit-text-stroke: 0.2px currentColor` and the base size is nudged to 1.0625rem.

### Hierarchy
- **Display** (400, 4.5rem at 2xl, 3.75rem md, 3rem mobile; line-height 1.04): one per page, the opening line.
- **Headline** (400, 3rem md / 2.5rem mobile; 1.08): section heads. A section number in `muted` sits inline before the title, as LaTeX sets `\section`.
- **Title** (400, 19px; 1.4): FAQ questions, list item titles.
- **Lead** (400, 18px; 2): the paragraph under a heading, in `soft`, held to ~40rem.
- **Body** (400, 1.0625rem; 1.75): running text; 16px/1.75 in lists and cards.
- **Label** (CMU Typewriter, 13–14px): commands, buttons, nav.
- **Hint** (CMU Typewriter, 11.5–12.5px): `%` comments, meta, counts.

### Named Rules
**The Lowercase Rule.** Headings, buttons, labels and copy are lowercase. Proper names (LaTeX, Google Scholar, TeX Live) keep their capitals. Spaced capitals in CMU Typewriter belong to two printed objects only: stamps and print mastheads.

**The One Family Rule.** No third typeface in the chrome. Other faces appear only inside a paper or a design demo, as the paper's own choice.

## Layout

A left sidebar (16rem, fixed) appears from 64rem up and pushes the page right; below that a top bar with `\menu`. Content is a centered column of 1080–1180px with 24px gutters (48px from lg). Sections are separated by a 1px `rule` and 64px of vertical space (96px from lg). Prose is held to 65ch (see the Measure Rule) even when the column is wider; demos and maps take the full column.

Breakpoints are Tailwind's: sm 640, md 768, lg 1024 (sidebar), xl 1280 (two-column hero), 2xl 1536.

### Named Rules
**The Measure Rule.** Running prose is held to `max-width: 65ch` (about 70 characters a line in Computer Modern), however wide the column. Computer Modern runs narrow: 46rem holds about 92 characters at 18px, so rem widths overshoot. Width goes to demos and maps, never to paragraphs.

## Elevation & Depth

Flat, layered by tone and rules: `ink` page, `panel` for raised work surfaces, `locus-desk` (ink darkened 22% with an 18px dot grid) for where PDF pages lie. Shadows exist only where a real object sits on a surface.

**Shadow Vocabulary:**
- **Page on desk** (`0 10px 40px rgba(0,0,0,0.45)`): PDF pages and paper previews.
- **Lifted sheet** (`0 12px 40px rgba(0,0,0,0.4)`, `0 10px 30px rgba(0,0,0,0.35)`): popovers and floating cards.
- **Overlay** (`0 30px 90px rgba(0,0,0,0.7)`): full-screen readers and dialogs.
- **Lamp glow** (`0 0 24px -6px var(--color-accent)`): the sidebar `\create` button only.

### Named Rules
**The Paper Casts, Chrome Doesn't Rule.** A shadow means a sheet of paper or a lifted sheet. Buttons, boxes, cards and nav never get one, apart from the single lamp glow on `\create`.

## Shapes

Square. Every box, button, input, chip and panel has 0 radius; `rounded-full` is used only for dots (status, nav markers, field swatches). Edges are 1px lines: `rule` for quiet division, `rule-strong` for outlines that hold, `accent` for focus and hover. Dashed outlines mean an open question. Grids of boxes share their borders (`gap-px` over a `rule` background) rather than floating apart.

### Named Rules
**The Rows, Not Boxes Rule.** List items (papers in a list, notifications, FAQ, rooms) are separated by a single rule. Only grids of tiles get boxes.

## Components

### Buttons
Typed, not pressed: commands in CMU Typewriter.
- **Primary** (`\create → start writing`): `accent` fill and border, `ink` text, 12px 20px. Hover empties the fill to `transparent` with `accent` text. One per view.
- **Secondary** (`\discover`): `rule-strong` 1px outline, `paper` text, same padding. Hover turns border and text `accent`.
- **Small** (toolbars, forms): `rule` outline, `soft` text, 12.5px, 6px 12px. Hover goes `accent`; disabled is 40% opacity and ignores hover.
- **Focus:** a 1px `accent` outline offset 4px on `:focus-visible`.

**The Small Controls Rule.** Buttons are type-sized: 13–14px command labels and at most 12px 20px of padding. Nothing grows into an oversized hero button.

### Inputs
A bare 1px `rule` box, transparent, `paper` text at 16px, `muted` placeholder, 10px 12px (12px 16px on sign-in). Focus turns the border `accent`; no glow, no fill. On phones, every field is at least 16px so iOS doesn't zoom.

### Navigation
A list of `\commands` in CMU Typewriter, `muted` until hovered or active; the active item turns `paper` and gets a small dot. The site also answers to a command line: press `\` anywhere.

### Blueprint Box (signature)
The Discover tile and any box drawn "the same way" (`.locus-box`, `.locus-feed .locus-card`): a 1px `rule-strong` outline over a 16px dot grid, with two 16px corner marks (3px, top-left and bottom-right) in the field's hue. Hover tints the border and a 7% wash in that hue. Dashed means an open problem.

### Contents and Lists
`\tableofcontents`: number, title, a dotted leader, the section's command. Lists of features are LaTeX description lists — command in the left column (11rem), text beside it, a `rule` between rows — never a grid of identical cards.

### Stamps
An ink stamp on a document: the problem status, the referee verdict, and the problem tag in the feed. Uppercase CMU Typewriter at 10.5–11px with wide letter-spacing (0.2–0.26em), a 1–2px border in the status color, rotated 1–2°. Status colors are Solarized's: green #859900 for proved or accept, yellow #b58900 for open or minor revision, orange #cb4b16 for major revision, red #dc322f for refuted or reject. The word always says the status, so the color never has to.

### Print Mastheads
Where a page is set as a printed journal (the gazette's section rules and dateline, a journal's masthead, a theorem card's header), labels are uppercase CMU Typewriter at 11–12px, letter-spaced 0.18–0.3em, in `muted` or `faint`, often between hairline rules.

### Disclosures
`details` toggles with a `›` that turns 90° when open; "read more" opens an indented column with a `rule` on its left edge.

### The Flower (signature)
The map's flower (`components/Flower.tsx`, `components/Bloom3D.tsx`): eight petals, one per field, drawn in three dimensions as points of light in the field hues. It turns when dragged and blooms in once. The small flowers across the site (`components/Petals.tsx`) are the same 3D flower, with petals standing for documents, fields or steps.

### Action Icons
Small line-drawn plants (`components/PostActions.tsx`): upvote is a bud that blooms, comment a stem that branches, cite two leaves. They spring on hover with `cubic-bezier(0.3, 1.5, 0.5, 1)` and hold while `aria-pressed`.

**The Character First Rule.** Where a character will do (`\`, `%`, `→`, `›`, `·`, a dotted leader), use it instead of an icon. Drawn SVG icons are kept for what no character can say, like the plant action icons.

## Do's and Don'ts

### Do:
- **Do** use the color tokens (`ink`, `paper`, `accent`, `soft`, `muted`, `faint`, `rule`) so the night theme follows for free.
- **Do** write labels as commands in CMU Typewriter (`\create`, `\discover`) and hints as `%` comments.
- **Do** keep corners square (0px) and edges at 1px.
- **Do** keep readable text at `muted` (#839496) or brighter; reserve `faint` (#586e75) for marks.
- **Do** give every link and toggle a visible `:focus-visible` outline in `accent`.
- **Do** respect `prefers-reduced-motion` for every animation, as every `locus-*` animation already does.
- **Do** set feature lists as description lists or `\tableofcontents`, in the LaTeX idiom.

### Don't:
- **Don't** round corners, except dots.
- **Don't** shadow chrome: shadows are for paper on a desk and lifted sheets.
- **Don't** put a small label or kicker above a heading; number the heading inline, LaTeX-style.
- **Don't** use a field hue for anything but its field.
- **Don't** bring in a third typeface for the interface, or use monospace for running prose.
- **Don't** capitalize headings or buttons.
- **Don't** fill boxes with color; use outlines, dot grids and `panel` tone.
- **Don't** set headings bold. Hierarchy comes from size and color; CMU Serif headings stay at regular weight (400).
- **Don't** tighten heading letter-spacing. Computer Modern is set at its own spacing (0em).
- **Don't** use pills, badges or "popular" ribbons. Labels are `\commands` or `%` comments.
- **Don't** color-block sections or cycle bright cards down the page. The page stays `ink`; color comes from the work.
- **Don't** add mascots, 3D characters, stock photos or atmospheric hero imagery. The flower is the only illustration.
- **Don't** set labels in uppercase mono. Labels are lowercase like everything else; spaced capitals are for stamps and print mastheads only.
- **Don't** add closing stripes or ornamental signature bands. A section ends with a rule and space.
- **Don't** build horizontal scrolling rails of promo tiles.
- **Don't** drift into the generic vibe-coded SaaS look: no decorative gradients, no rounded cards, no emoji icons. A gradient is allowed only when it encodes data, like the age scale on the `\locus` map's legend.
- **Don't** add anything that feels extra or decorative instead of readable; every element earns its place by helping someone read, write or find work.
- **Don't** draw the flower flat: no 2D versions of it. It is always the 3D flower of points of light (`Bloom3D`).
