---
name: locus
description: Write, publish, and discover mathematical and academic work.
colors:
  ink: "#000000"
  panel: "#121212"
  paper: "#ffffff"
  accent: "#ffffff"
  soft: "#bdbdbd"
  muted: "#9e9e9e"
  faint: "#616161"
  rule: "#262626"
  rule-strong: "#5a5a5a"
  bright: "#ffffff"
  error: "#ff6b66"
  field-mathematics: "#268bd2"
  field-physics: "#6c71c4"
  field-computer-science: "#2aa198"
  field-economics: "#cb4b16"
  field-biology: "#859900"
  field-psychology: "#d33682"
  field-philosophy: "#dc322f"
  field-other: "#b58900"
  day-ink: "#ffffff"
  day-panel: "#ededed"
  day-paper: "#000000"
  day-accent: "#000000"
  day-soft: "#424242"
  day-muted: "#616161"
  day-faint: "#9e9e9e"
  day-rule: "#d9d9d9"
  day-rule-strong: "#a5a5a5"
  day-bright: "#000000"
  day-error: "#9b1c1c"
  day-field-mathematics: "#1d5fd6"
  day-field-physics: "#5b3fd1"
  day-field-computer-science: "#0f8a7e"
  day-field-economics: "#d4500f"
  day-field-biology: "#4f8a10"
  day-field-psychology: "#c2186b"
  day-field-philosophy: "#c62828"
  day-field-other: "#a26a00"
  kind-papers: "#5fd38d"
  kind-coursework: "#d98cf0"
  day-kind-papers: "#167a3e"
  day-kind-coursework: "#8f2a9e"
  badge: "#e0261b"
  vote-up: "#3fcf74"
  day-vote-up: "#11703a"
  vote-down: "#ff6378"
  day-vote-down: "#c0263a"
  control-edge: "#767676"
  day-control-edge: "#858585"
typography:
  display:
    fontFamily: "Fira Sans, system-ui, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 400
    lineHeight: 1.04
    letterSpacing: "0em"
  headline:
    fontFamily: "Fira Sans, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0em"
  title:
    fontFamily: "Fira Sans, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.005em"
  lead:
    fontFamily: "Fira Sans, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 2
  body:
    fontFamily: "Fira Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  hint:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  paper:
    fontFamily: "CMU Serif, Latin Modern Roman, Georgia, serif"
    fontSize: "15.5px"
    fontWeight: 400
    lineHeight: 1.55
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

locus is a LaTeX document, read by lamplight or by daylight. The page is black at night and white by day, and the interface speaks in Fira Sans in the page's opposite, with IBM Plex Mono for its commands and hints; Knuth's Computer Modern is kept for the work itself, so a paper always looks like a paper against the site around it. Nothing is decorated to look academic. The site is built from what LaTeX already has: `\commands` for navigation, `%` comments for hints, `\tableofcontents`, description lists, rules.

The surface is drawn rather than filled. Boxes are hairline outlines with square corners; where a box needs presence it gets corner marks in its field's color. Only the editor (and the about page's demos of it) is dotted like graph paper. Color carries meaning, never ornament. The page's opposite (white at night, black by day) means primary text and action, the gray steps rank everything else, and eight hues mark the eight fields wherever a paper appears. Content is there when the page opens: nothing fades or slides in. Motion belongs to the map and to graphs, which drift into place once and hold still for anyone who prefers reduced motion. The plant on `\locus` (and its garden view) and the bloom that opens the about page are the only illustrations on the site, always three-dimensional: points of light at night, points of ink by day.

locus rejects the generic vibe-coded SaaS look (gradients, rounded cards, emoji icons) and anything that feels extra or decorative instead of readable. If an element doesn't help someone read, write or find work, it goes.

There are two themes: **night** (`data-theme="black"`: pure black, white type, gray steps) and **day** (`data-theme="white"`: the inverse, black type on white). A visitor gets whichever their system prefers (`prefers-color-scheme`) and follows it as it changes, until they choose: the sidebar's sun/moon toggle switches between the two (it shows where it will take you), and `\settings` can choose either or go back to following the system. A choice is kept in this browser (`localStorage` `locus-theme`); an inline script in `app/layout.tsx` sets the theme before the first paint, so neither theme flashes. Each theme swaps every color token and keeps every rule; the layout never changes.

**Key Characteristics:**
- Two voices: Fira Sans and IBM Plex Mono for the interface, Computer Modern only inside paper content.
- Lowercase voice; commands as labels (`\create`, `\discover`).
- Square corners, 1px rules, no fills except the one primary action.
- White on black, or black on white; gray steps for hierarchy; field hues only for fields.
- Hairline boxes with corner marks; dotted graph paper only in the editor and the about page's editor demos.
- The plant on `\locus` and the about page's opening bloom are the only illustrations; the mark is the only other drawing.

## Colors

Black and white with a gray ladder doing the rest of the work. The interface has no hue of its own: every color on screen comes from the work. Night is the reference; day is night turned over, with its own deeper hues wherever color must read on white.

### Primary
- **Type** (`paper`; night #ffffff, day #000000): primary text — titles, headings, body where it must lead, the active nav item.
- **Accent** (`accent`; night #ffffff, day #000000): the action color — `\create`, links, filters, focus rings, hover states, the mark. The same as `paper`: action is told by underline, outline and the one filled button, not by hue.

### Neutral
| token | night | day | for |
|---|---|---|---|
| `ink` | #000000 | #ffffff | the page; also the text on a filled `accent` button |
| `panel` | #121212 | #ededed | the editor, raised panels, hover fills |
| `soft` | #bdbdbd | #424242 | descriptions and longer copy |
| `muted` | #9e9e9e | #616161 | labels, meta, section numbers, `%` hints, placeholders, inactive nav (≥ 4.5:1 in both) |
| `faint` | #616161 | #9e9e9e | decoration only: dividers' glyphs, the select arrow, graph axes. Never text |
| `rule` | #262626 | #d9d9d9 | thin dividers and box outlines |
| `rule-strong` | #5a5a5a | #a5a5a5 | outlines that must hold their own: secondary buttons, blueprint boxes |
| `bright` | #ffffff | #000000 | graph highlights only: the lit line, notes on a plot |

### Status
- **Unread** (`badge`, #e0261b in both themes): the notification bell's circle only, with white numerals (4.7:1 on it; the circle is 4.5:1 off black and 4.7:1 off white).
- **Error** (`error`; night #ff6b66, day #9b1c1c): something went wrong — the `\\error` word, an error box's border, a failed-compile dot. Kept apart from Philosophy's red in both themes. Errors say what went wrong and offer `\\retry`.
- **Saved** (`hue-green`; night #859900, day #5f6e00): the small "saved" / "in your paper" dot only.

### Votes and Controls
- **Upvote** (`--vote-up`; night #3fcf74, day #11703a): the ▲ and its count in the post row, and on profile cards. 10.4:1 on black, 6.2:1 on white, and still ≥ 4.5:1 on a `panel` hover.
- **Downvote** (`--vote-down`; night #ff6378, day #c0263a): the ▼ and its count. 7.3:1 and 5.9:1. Always red, never gray; kept apart from `error` and Philosophy's red.
- **Control edge** (`--control-edge`; night #767676, day #858585): the outline of everything you can press, at rest. 4.6:1 and 3.7:1, so a control's edge clears 3:1 where `rule-strong` doesn't.

### Hues (`hue-*`)
The syntax and status hues: LaTeX source in the editor, `+` and `−` in a diff, a stamp's status. Night uses Solarized's accents; day deepens each to read on white (≥ 4.5:1): blue #268bd2 / #1a6aa8, green #859900 / #5f6e00, violet #6c71c4 / #5258b0, cyan #2aa198 / #17756e, orange #cb4b16 / #a83c10, magenta #d33682 / #b02a6c, yellow #b58900 / #8a6800, red #dc322f / #b3261e. Code that names a hue by hex (a status color in `lib/social`) goes through `hueVar()` (`lib/locus/dayColor.ts`) for page styles, so it follows the theme.

### Field Hues
One color per field, in two palettes (`lib/fields.ts`). Night's are Solarized's accents, tuned for black. Day's are darker and more saturated, because night's wash out on white.

| field | night | day (marks) | day (text) |
|---|---|---|---|
| Mathematics | #268bd2 | #1d5fd6 | #1d5fd6 |
| Physics | #6c71c4 | #5b3fd1 | #5b3fd1 |
| Computer Science | #2aa198 | #0f8a7e | #0e8176 |
| Economics | #cb4b16 | #d4500f | #c74b0e |
| Biology | #859900 | #4f8a10 | #4a810f |
| Psychology | #d33682 | #c2186b | #c2186b |
| Philosophy | #dc322f | #c62828 | #c62828 |
| Other | #b58900 | #a26a00 | #9e6700 |

Field-colored **text** must reach 4.5:1 on its page. Night's all do on black. Four of day's marks fall just short on white (about 4.2:1), so day's text palette takes those four a step deeper. **Marks** (dots, map points, petals, corner marks) only need to be seen and use the marks palette. In page styles a field color is always `fieldColor(field)` (text, `var(--field-<slug>)`) or `fieldMark(field)` (dots, `var(--field-<slug>-mark)`), so it follows the theme. Canvases and WebGL ask `fieldHex(field, day)`, which reads `--field-<slug>-night` / `-day` from `<html>`; never hardcode a field's hex.

**Your own field colors.** Anyone can choose their own color for each field in `\settings` (`\fieldcolors`); it changes only what they see. From one pick, locus derives a night and a day version by moving only its OKLCH lightness (lighter for black, darker for white) until it reaches 4.5:1, and warns when that moves it far from what was picked, or when two fields come out nearly the same. The picks are set on `<html>` as `--user-field-<slug>-night` / `-day` (before first paint, from `localStorage`), which every field variable falls back through; signed in, they are kept on the profile (`profiles.field_colors`) and follow the person. Drawings listen for `locus:field-colors` and redraw (`useFieldColors()`); the map is rebuilt in the new colors.

### Template Kinds
Templates come in two kinds, told apart by color and shape so color is never the only difference (`components/KindMark.tsx`): **papers** (`kind-papers`; night #5fd38d, day #167a3e) with a square, and **coursework** (`kind-coursework`; night #d98cf0, day #8f2a9e) with a triangle. Both reach 4.5:1 in both themes and reuse no field hue. The database keeps its groups ("writing" is shown as papers).

### Day
- **Pictures** (the map and the garden) are drawn natively in each theme, not inverted. At night they are light: additive blending (`lighter`, WebGL `ONE, ONE`), glows and white-hot centers. By day they are ink: normal blending (`source-over`, WebGL premultiplied over), no glows, every mark about 1.6× as opaque and the map's points 1.2× as large. Colors are deepened for white by `dayInk()` / `dayText()` (`lib/locus/dayColor.ts`; the map's shader does the same sums): a field's color goes to day's palette, and anything else is deepened and capped in lightness, so the plant's pale stem, roots and dust come out dark. The map's gold markers become black.
- **The PDF desk** is a light gray (ink darkened 7%), so white pages still stand off it.
- **Code**: the editor has a theme per mode, `locus-black` and `locus-white`, in the `hue-*` colors.
- Some surfaces stay dark in both themes on purpose: the presentation screen, the ceremony, the seminar room's panel and the overlays behind full-screen readers. Paper-like surfaces (margin notes, theorem cards, the honors certificate) are pure white in both, and link previews (`lib/og`) are always night.

### Named Rules
**The Loudest Is Spoken Rule.** Full contrast (`paper`, `accent`) is for what the reader should read first or press. Secondary copy steps down the gray ladder (soft, muted, faint); it is never a hue.

**The Field Hue Rule.** A field hue means a field. Never use one for status, decoration or emphasis outside field identity Status colors (above) and stamps (below) are the only exceptions; on a stamp the word carries the status and the hue only reinforces it. Kinds of things (on the map, in notifications) are told apart by steps of warm gold and gray, position and words, never by field hues, and the two template kinds have their own tokens and shapes (above); by day those golds are deepened the same way as the map's colors (`useTones()`). The editor's syntax hues stay inside code and LaTeX source too; they never become interface accents.

**The Work Brings the Color Rule.** The interface is black, white and grays. Every other color on screen comes from the work: a field, a graph, the plant, a paper's own design. The bell's red circle, the two template kinds and the vote colors (green up, red down) are the only interface colors.

**The Readable Hint Rule.** Any text a reader needs, even a `%` hint, a placeholder or an inactive nav link, is `muted` or brighter. `faint` is for decoration only.

## Typography

**Interface Font:** Fira Sans (400, 600 and 700, with italics), loaded with `next/font/google` as `--font-fira`. It is `font-sans` and the `body` face: headings, titles, names, running text, buttons that are words.

**Label / Command Font:** IBM Plex Mono (400 and 500), loaded as `--font-plex`. It is `font-mono`: `\commands`, `%` hints, meta lines, counts, dates, code, the editor's source and keyboard keys. It is never used for running prose.

**Paper Font:** CMU Serif (Computer Modern), self-hosted, with Latin Modern Roman and Georgia behind it. It is `font-serif`, and it appears only inside paper content: first-page previews, typeset statements (`\begin{theorem}` set the way the paper sets it), sample pages in demos, a figure's labels, the honors certificate. CM's hairlines thin out on a dark page, so `.font-serif` carries `-webkit-text-stroke: 0.2px currentColor`. The "locus" wordmark is also set in CMU Serif, as a LaTeX title.

### Hierarchy
- **Display** (Fira 400, 4.5rem at 2xl, 3.75rem md, 3rem mobile; line-height 1.04): one per page, the opening line.
- **Headline** (Fira 400, 3rem md / 2.5rem mobile; 1.08): section heads, unnumbered. The Discover head ("new papers") is 600, at `clamp(2.5rem, 1.75rem + 4vw, 4rem)`: 44px on a phone, 64px on a desktop.
- **Title** (Fira 600, 40px desktop / 34px tablet / 28px mobile; 1.12; -0.005em): the title of a work: a paper or an entry in the feed.
- **Lead** (Fira 400, 18px; 2): the paragraph under a heading, in `soft`.
- **Body** (Fira 400, 1rem; 1.75): running text; 15–16.5px in lists, bylines and cards.
- **Label** (Plex Mono, 13–14px): commands, buttons, nav, meta lines.
- **Hint** (Plex Mono, 11.5–12.5px): `%` comments, captions, counts.
- **Paper** (CMU Serif, 15–18px): statements and pages from inside a paper, never chrome.

### Named Rules
**The Lowercase Rule.** Headings, buttons, labels and copy are lowercase. Proper names (LaTeX, Google Scholar, TeX Live) keep their capitals, and so do the titles and names people give their own work. Spaced capitals in Plex Mono belong to two printed objects only: stamps and print mastheads.

**The Two Voices Rule.** The interface is Fira Sans and IBM Plex Mono, and nothing else. Computer Modern belongs to the papers: if a line of CM isn't something a paper typeset (or the wordmark), it is in the wrong face. Other faces appear only inside a paper or a design demo, as the paper's own choice.

## Layout

A left sidebar (16rem, fixed) appears from 64rem up and pushes the page right; below that a top bar with `\menu`. Content is a centered column of 1080–1180px with 24px gutters (48px from lg). Sections are separated by a 1px `rule` and 64px of vertical space (96px from lg). Prose is held to 65ch (see the Measure Rule) even when the column is wider; demos and maps take the full column.

Breakpoints are Tailwind's: sm 640, md 768, lg 1024 (sidebar), xl 1280 (two-column hero), 2xl 1536.

### Named Rules
**The Measure Rule.** Running prose is held to `max-width: 65ch` (about 65–70 characters a line in Fira Sans), however wide the column. Widths are set in `ch`, not rem, so they follow the face. Width goes to demos and maps, never to paragraphs.

## Elevation & Depth

Flat, layered by tone and rules: `ink` page, `panel` for raised work surfaces, `locus-desk` (ink darkened 22%) for where PDF pages lie; an 18px dot grid (`locus-desk-dots`), the blueprint background, belongs to the editor (`/create`, `/documents/[id]`: its PDF desk) and to the about page's editor demos (the compile, design and graphs demos), so they look like the real editor. Nothing else on the site is dotted. Shadows exist only where a real object sits on a surface.

**Shadow Vocabulary:**
- **Page on desk** (`0 10px 40px rgba(0,0,0,0.45)`): PDF pages and paper previews.
- **Print** (`0 14px 30px rgba(0,0,0,0.45)`): a featured photo on Discover.
- **Lifted sheet** (`0 12px 40px rgba(0,0,0,0.4)`, `0 10px 30px rgba(0,0,0,0.35)`): popovers and floating cards.
- **Overlay** (`0 30px 90px rgba(0,0,0,0.7)`): full-screen readers and dialogs.

### Named Rules
**The Paper Casts, Chrome Doesn't Rule.** A shadow means a sheet of paper or a lifted sheet. Buttons, boxes, cards and nav never get one, and nothing glows.

## Shapes

Square. Every box, button, input, chip and panel has 0 radius; `rounded-full` is used only for dots (status, field swatches) and the bell's unread circle. Edges are 1px lines: `rule` for quiet division, `rule-strong` for outlines that hold, `accent` for focus and hover. Dashed outlines mean an open question. Grids of boxes share their borders (`gap-px` over a `rule` background) rather than floating apart.

### Named Rules
**The Rows, Not Boxes Rule.** List items (papers in a list, notifications, FAQ, rooms) are separated by a single rule. Only grids of tiles get boxes.

## Components

### Controls (`.locus-control`, app/globals.css)
Everything you can press looks pressable, in one style, with no one-offs: a box with a 1px `--control-edge` outline, `paper` label in Plex Mono 13.5px, line-height 1, at least 40px tall, 14px side padding. Hover fills it with `panel` and lights the edge `accent`; pressing darkens the fill; keyboard focus gets the accent ring. On (`aria-pressed`, `aria-current`, `aria-selected`): filled `paper`, the label inverted to `ink`. Disabled: 40% and no hover. Variants: `.locus-primary` (filled `accent`, empties on hover: one per view), `.locus-icon` (a 40px square, the post row). The panels' `BUTTON` and `PRIMARY` are these.
- **Tabs** (`.locus-tabs`): a segmented control. The boxes share their edges and wrap to a second row rather than scroll; the chosen one is filled. Discover's orders and `\field`, the profile, library, templates and notifications tabs, and every `Picks` row.
- **Key hints** (`.locus-kbd`): a key like `/` is a `<kbd>` with a heavier bottom edge, never a button.
- **What stays text:** a link inside a sentence (a name, a title, "sign in") is a link, underlined on hover. Rows inside an open menu are menu rows. The editor's toolbars and the PDF viewer's bar keep their own compact tools.

### Buttons
Typed, not pressed: commands in IBM Plex Mono. (Their box is the control above; what follows is their role.)
- **Primary** (`\create a document`): `accent` fill and border, `ink` text, 12px 20px. Hover empties the fill to `transparent` with `accent` text. One per view.
- **Secondary** (`\discover`): `rule-strong` 1px outline, `paper` text, same padding. Hover turns border and text `accent`.
- **Small** (toolbars, forms): `rule` outline, `soft` text, 12.5px, 6px 12px. Hover goes `accent`; disabled is 40% opacity and ignores hover.
- **Focus:** a 1px `accent` outline offset 4px on `:focus-visible`.

**The Small Controls Rule.** Buttons are type-sized: 13–14px command labels and at most 12px 20px of padding. Nothing grows into an oversized hero button.

### Inputs
A bare 1px `rule` box, transparent, `paper` text at 16px, `muted` placeholder, 10px 12px (12px 16px on sign-in). Focus turns the border `accent`; no glow, no fill. On phones, every field is at least 16px so iOS doesn't zoom.

### Navigation
A list of `\commands` in IBM Plex Mono, `muted` until hovered or active; the active item turns `paper` (with `aria-current` for screen readers), and nothing else marks it. `\locus` is one entry; its garden is a view on the same page. Notifications are a bell (the post row's line style) pinned to the window's top right, and in the top bar on phones: a red circle with a white count (1 to 9+) when something is unread, and an `aria-label` that says how many. Whatever else reaches the top right corner leaves it room (`.locus-bell-clear`, `.locus-bell-below`). The site also answers to a command line: press `\` anywhere.

The footer is one row under a single `rule`: the mark and "locus" on the left (as at the top of the sidebar), then `\feed \lists \about \privacy \terms \copyright \contact` on the right, in that order, 28px apart, 40px above and below. Links are mono, `muted`, never underlined; they turn `paper` on hover and take the accent outline on keyboard focus. On phones the mark has its own line and the links wrap under it, left-aligned, each 44px tall. The root layout places it (`app/layout.tsx`, `components/PageFooter.tsx`), never a page: the column beside the sidebar is at least the window's height, the page takes the free space, and the footer follows, so on a short page it rests at the bottom of the window. Not fixed, not sticky, no spacers. The editor, `\locus` and embeds have none.

### Blueprint Box (signature)
Any box drawn "the same way" (`.locus-box`): sign-in, settings, the reading page's panels: a 1px `rule-strong` outline, with two 16px corner marks (3px, top-left and bottom-right) in the field's hue. Hover tints the border and a 7% wash in that hue. Dashed means an open problem.

### Contents and Lists
`\tableofcontents`: title, a dotted leader, the section's command. Lists of features are LaTeX description lists — command in the left column (11rem), text beside it, a `rule` between rows — never a grid of identical cards.

### Stamps
An ink stamp on a document: the problem status, the referee verdict, and the problem tag in the feed. Uppercase IBM Plex Mono at 10.5–11px with wide letter-spacing (0.2–0.26em), a 1–2px border in the status color, rotated 1–2°. Status colors are the `hue-*` tokens (deeper by day, through `hueVar()`): green for proved or accept, yellow for open or minor revision, orange for major revision, red for refuted or reject. The word always says the status, so the color never has to.

### Print Mastheads
Where a page is set as a printed journal (the gazette's section rules and dateline, a journal's masthead, a theorem card's header), labels are uppercase IBM Plex Mono at 11–12px, letter-spaced 0.18–0.3em, in `muted` or `faint`, often between hairline rules.

### The Desk (Discover, signature)
Discover's feed is an arXiv listing laid on a desk (`components/Feed.tsx`, `components/FeedCards.tsx`).
- **Head:** "new papers" (Fira 600), right under the bell, with nothing above it; to the right, the orders (`newest | top | controversial`) as a segmented control with the chosen one filled, and the search (`\search{papers, ideas, people}`, as wide as its placeholder so the `}` always shows; the whole line on phones); under them `\field` and the fields as a second segmented control (`all | ● mathematics | …`) that wraps, never a sideways rail. The feed starts straight after.
- **Days:** newest first, under day headings in Plex Mono at `clamp(1.25rem, 1rem + 0.8vw, 1.375rem)` (`thu, dec 10 (2 papers)`, `soft`, with the tally at 14px in `muted`), set close to the entry above (about 32px), so a day reads as its own group. Top, controversial and search results are one numbered list without days.
- **Entry:** a meta line `[n]  \paper  ● field  dec 10` (spaced, no separators) (Plex Mono 13.5px `muted`; the dot, the field's name and the date in the field's color, `fieldColor`: its text version, 4.5:1 on either page, custom colors included); no pdf, source or replay here (they're on the paper page); the title (Title role, `paper`); the lead entry's badge on a line of its own (`★ best of the week`, Plex Mono 13px `accent`); the author (Fira 16.5px in the field's color, underlined at 40% of it, the full color on hover); `3 ideas build on it` (a control) when some do; then the post row, which carries the upvotes, the downvotes and the comment count (there's no counts line in words); its ⋯ sits at the top right of the meta line. Entries are separated by a single `rule`, never boxed.
- **Two columns, like Are.na:** from 1024px wide, an entry's words take the left two fifths and its strip the right three; on smaller screens they stack, the strip between the words and the icons.
- **The strip:** under each paper, outlined blocks (1px `rule-strong` on `ink`; the idea on `panel`) put down like papers on a desk: a statement from inside it in CMU Serif or else its abstract (320–360px), its figure (250px), the newest idea built on it (230px), and its photos (200px). Only the blocks the paper has; a paper with none is just its text, like arXiv. No PDF pages in the feed. The blocks sit at offsets of 0–30px down, and the blocks with no live text (the figure, the photos) at tilts of ±0.6–1°, never more.
- **The featured print:** the one photo the author ticked "feature this photo" when publishing leads the strip, large (540px) like a print: a 10px `bright` border, a tilt under a degree, the Print shadow. Under it, upright, its caption (Fira 14.5px `soft`) and `★ featured by the author` (Plex Mono 11.5px `accent`). Its other photos stay small blocks.

**The Upright Text Rule.** Text is never rotated. Only text-free blocks tilt, and their captions (`figure 1`, a photo's caption, `★ featured by the author`) sit outside the tilted frame. Stamps are the one exception.

### Words on the Page
Fewer words. One empty-state line per section, six words at most ("% none yet", "nothing saved yet."). No sentence explaining a feature the reader is looking at; if it's truly needed, an ⓘ (`components/InfoTip.tsx`: the post row's tooltip, ink on paper, Plex Mono 11px, wrapped to 260px; hover, keyboard focus or a tap). Never two lines that say the same thing. A section that's empty and that this reader can't act on isn't shown (the author sees no `\referee` until someone referees). Character counters (`components/CharCount.tsx`) appear only past 80% of the limit. Lowercase, `%` comments, no lists of three, no filler.

### Disclosures
`details` toggles with a `›` that turns 90° when open; "read more" opens an indented column with a `rule` on its left edge.

### The Plant (signature)
`\locus` (`app/locus`): everything on locus as one plant, eight petals for the eight fields, drawn in three dimensions as points of light in the field hues. Two tabs under the title, the same view of different work (`app/locus/ViewSwitch.tsx`, one component for both: `LocusView` in `app/locus/LocusPage.tsx`): **the garden** (`/locus`, everyone's work, titled "the locus of everything.") and **my locus** (`/locus?view=mine`, only yours, titled "my locus.", with the level line under the title and the levelled plant as its first form: Levels, below). Both have the view panel (form, color by, show, motion, speed, `\print`, reset the view), the fields legend, the find box, `\tour`, the `\grow` timeline and the az/el/points readout; counts are the tab's own. Old addresses go to the tab that took their place (`?view=yours` to my locus; `?view=plant`, `?view=river` and `/garden` to the garden). The plant, a person's own plant (on their profile and in my locus) and the about page's opening bloom (`components/about/Bloom.tsx`, a locus that blooms beside the first line) are the only plant graphics on the site: there are no small flowers, plants or petals anywhere else (not in empty states, headers, filters or progress), and a filter is a row of words (`components/Picks.tsx`), never a flower.

### Forms (`lib/locus/forms.ts`, `lib/locus/forms/`)
Twelve ways to arrange the same points, picked in the panel's "form" grid (two columns; the panel scrolls inside itself, never the page). Four are the model's own (the plant, by field, by time, by person). Eight load when first picked, one file each: **tree rings** (a trunk from above: a ring a month, oldest at the pith, busy months thicker, papers as knots at their field's angle), **the tree** (a trunk up through time, a branch per field leaving at its first paper, papers as leaves, builds as twigs), **the meadow** (a flower per paper, height by upvotes, a person's flowers together, ideas as seedlings, grass that sways), **mycelium** (papers as nodes underground, cites and builds as glowing threads with pulses running along them, the most joined in the middle, people as mushrooms), **the fern** (a frond per field, papers as leaflets in date order, newest at the curled tip, an empty field a closed fiddlehead), **dandelion** (a seed per paper on the globe; one others built on or cited is off on the wind toward whoever did it), **the pond** (from above: lily pads sized by reads, ripples from the newest things, people as fireflies), **the canopy** (from above: a crown per person, or per field in my locus, sized by what's in it, gaps where nothing's been written). Rules for a form: it is made only of the model's own points (a thing's cluster, the threads, and the plant's dust given new places: `lib/locus/forms/kit.ts`), so the dot budget never changes (about 70,000 on a big screen, half on a phone); soft dots only, no solid shapes or lines; it answers to color by, show, motion and `\grow` (every point has a birth); changing form moves the same dots (no cut; at once with reduced motion); hover names a thing and a click opens it, as on the plant; its in-scene words follow it (ring months, branch names, patch owners). What moves (sway, ripples, pulses, wind) moves in the vertex shader and holds still with reduced motion. Each tab remembers its last form in localStorage (`locus-form:garden`, `locus-form:mine`). By time is the quality bar: fine, crisp, legible at a glance.

### Levels (a person's own plant)
Someone's own plant, grown by their work and levelling up as they publish (`lib/locus/levels.ts` for the rules, built by the same `buildLocus` as the site's plant with a `grow` option, set side by side by `lib/locus/grove.ts`, drawn by `components/OwnPlant.tsx` on a profile and by the map itself in my locus). Six rungs by papers: `\sprout` 1, `\bloom` 5, `\double` 10, `\branch` 25, `\crown` 50, `\ascended` 100; then a seed falls and paper 101 starts a second plant beside the first (`\grove`, lv 7), and a third at 201 (`\forest`, lv 8), older plants smaller, roots tangled. Each rung adds whorls, stem height and width, roots and side roots; from `\branch` on an aura of rising dot streaks (white, gold at `\crown`, every field color at `\ascended`), a double power circle of dots on the soil from `\crown`, two tilted orbit rings at `\ascended`. What grows what: papers are the petals' clusters; ideas others built on their papers are branches ending in a small five-petalled rose (r = cos 5θ) in that work's field; their ideas and builds add roots; a writing streak thickens the stem; each referee report they wrote is an orange-red thorn (12 at most). Evolutions, from 10 papers with 40% in one field: `\proof` (mathematics: narrow sharp petals, a gold rose over the heart), `\canopy` (biology: wide petals, six leaves, vines), `\circuit` (computer science: square branches, stair-step roots), `\orbit` (physics: orbits round the heart, a blue aura). Moods never take anything away: dormant (no writing for 30 days: closed, grey, half bright, a few dots falling), new (48 h: that paper's cluster brightens and rings ripple over its petal), streak (7 days: fireflies), trending (a paper of the last 14 days with 5+ upvotes: a plume of sparks). Everything is still dots: no solid shapes, no haze. What moves, moves in the vertex shader (`aMove`, `uTime`), and holds still with reduced motion. At most about 60,000 points (half on a phone), seeded from the person's id.
On a profile: under the name, mono, "`\crown · lv 5`" (the evolution after it, muted) and a hairline bar with "37 / 50 to `\ascended`"; pressing the level opens a bordered panel of what grows what, one line each. The plant sits in a bordered panel after the numbers. The first time someone sees their own plant after going up a level (the level they've seen is kept in localStorage), the aura flares, sparks burst, the circle widens, all settling over about 3 s (not with reduced motion), then one line, "`\crown · lv 5`", and `\share`, which makes a 1080×1920 PNG: the plant, the level, their name, locus.pub. In my locus the same line sits under the title, and the flare and `\share` happen there too. In development, `?demo=<papers>` and `?mood=dormant|new|streak|trending` show any level or mood. The level code loads only on profiles and `\locus`, never on Discover.

### The Locus on /about (`components/about/Grow.tsx`)
One viewer for every form `\locus` has (the twelve of Forms, above) and one person's own plant, each the real component fed a sample locus of 100 made-up papers (`sampleLocus`, fixed seed, made in the browser, never the database). A `.locus-tabs` switcher (scrolls sideways on phones), then the map; under it play/pause, a scrubber in papers and a counter ("37 papers"). It grows once, about 10s, when scrolled into view; with reduced motion it starts full and only the scrubber moves it. The map's code loads when the viewer is near; a form's when it's first chosen. "one person" is a made-up person's own plant (`components/OwnPlant.tsx`, sample mode), rebuilt each time the count reaches a new level, so the timelapse passes \sprout, \bloom, \double, \branch, \crown and \ascended, each flaring once (not with reduced motion), its level written under it; nothing is kept in the browser and there's nothing to share. Labelled "% a locus at 100 papers (sample)"; nothing on /about states real numbers.

### The Mark

The locus mark is the rose curve **r = cos 5θ**: five petals drawn as one closed stroke, round-joined, unfilled, around a filled centre dot. It is a locus in the literal sense, every point that satisfies the rule. It is always one color, `currentColor`, which is `accent` wherever it signs the site, so it follows day and night by itself.

- **Geometry** (`lib/locusMark.ts`, the one generator everything draws from): a -1.1…1.1 viewBox; θ from 0 to π in 400 steps, in order (an odd rose traces every petal once in half a turn, and the path travels petal to petal the way a polar plot draws it); point = (cos 5θ·cos θ, −cos 5θ·sin θ), y flipped for the screen.
- **Two weights** (in the box's units, 2.2 across). Large: stroke 0.07, centre dot radius 0.11. Small, for anything under 40px (the favicon, tabs, the sidebar, the inline loader): stroke 0.154, dot radius 0.176, so the petals still read at 16px. `<LocusMark size={…} />` picks the weight from its size; share images pick it from the size they are usually seen at.
- **Where it lives:** the sidebar and phone header (with the CMU Serif wordmark), the loader (below), the gazette's masthead and email, the share images, the favicon (`app/icon.svg` black or white by the browser's scheme; `favicon.ico` 16/32/48 white on black) and the iPhone home-screen icon (white on black).
- **Don't** redraw it by hand, outline it twice, fill the petals, color it by field, or put it in a box. Never stand any other shape in for it.

**The Loader** (`components/Rose.tsx`, `.locus-rose` in globals.css). Every loading state is the mark drawing itself: the same path with `pathLength="1"`, `stroke-dashoffset` 1 → 0 (it draws, petal to petal) then 0 → −1 (it erases from the start, the tail chasing), 1.2s each way, ease-in-out, looping. A dot rides the moving end on the same path (`offset-path`), like a pen tracing a polar plot. `currentColor`, so it works in day, night and inside a filled button. It shows only after 300ms, so a quick load never flashes; with reduced motion it's the still mark, slowly pulsing. `role="status"`, "loading" (or silent when words beside it say what's happening).
- **page** (48px, centered): a page or section loading. With words, it's `<Waiting>`: the rose over a `%` line ("% fetching the lists…").
- **inline** (16px, on the baseline): a pending button (the rose stands in for the old "…": the rose, then "publishing"), a count not read yet, beside progress that says something ("downloading TeX 8.2 / 53.0 MB"; the words stay).
- A busy control keeps its full color (`.locus-control:disabled:has(.locus-rose)`): it's working, not unavailable. No skeletons, no spinning, no other loader.

### Action Icons
The row under every post (`components/PostActions.tsx`), the same on Discover, on a paper's page and under ideas. Icons only, never words: one weight of thin line drawings, 18px, a 1.6px stroke with round caps and joins, `currentColor`. Each action is a bordered icon control (`.locus-control.locus-icon`: 40px, hover, focus), 6px apart; a count sits inside the box beside its icon, Plex Mono 13px, line-height 1, tabular, centered with it. On Discover the row is bare (`.locus-bare`, `PostActions bare`): the same 40px controls, colors and counts with no edge, so a list of posts isn't a wall of boxes; pointing at one fills it faintly with `panel`, and keyboard focus gets the usual ring. The paper page keeps the boxes.

| order | action | icon | count | on |
|---|---|---|---|---|
| 1 | upvote | triangle pointing up | upvotes, always | filled; icon and count always `--vote-up` green |
| 2 | downvote | triangle pointing down | downvotes, always | filled; icon and count always `--vote-down` red, never gray |
| 3 | comment | speech bubble | comments, when > 0 | the thread is open: the box fills |
| 4 | cite | a page with a folded corner and lines | papers here citing it, when > 0 and known | opens "copy bibtex" and "copy apa" under it |
| 5 | read later | bookmark | none | filled, and the box fills |
| 6 | build on | a fork: two branches joining | ideas built on it, when > 0 | the box is open: it fills |

**The No Net Score Rule.** Upvotes and downvotes are always shown apart, never as one number (not in the row, the lead badge, profile cards, a field page or `\thebook`). Orders that rank (top, controversial, most upvoted, the book) still use the score; only what's shown changed. Cite isn't quotation marks: in the mono face they read as "55".

Cite and build on are for papers only. A small tooltip (Plex Mono 11px, `ink` on `paper`) names the action above it, the same words as its `aria-label` (the votes add their count: "upvote, 12"). You can't vote on your own work: both votes show at full color with their counts, but don't press ("not on your own work"). Signed out, the stateful ones lead to sign in. Where votes can't be cast (a profile's cards) they show as a tally: ▲ n in green, ▼ m in red.

**The ⋯ menu.** What you'd rarely do to a post isn't in its row: report (someone else's) and delete (your own idea) live in the ⋯ at the post's top right (`components/PostMenu.tsx`), on Discover entries, ideas and the paper page. It opens a small hairline list; report asks for an optional reason there; delete asks once more.

**Words.** The action is "upvote" everywhere a reader sees it ("1 upvote", "best of the month, 4 upvotes", "most upvoted", notifications, the gazette). "Read later" is the bookmark and the library's list. The database keeps its names (`endorsements`, `saves`).

**The Character First Rule.** Where a character will do (`\`, `%`, `›`, a dotted leader), use it instead of an icon. Drawn SVG icons are kept for what no character can say, like the post row's actions and the bell. Arrows appear only where they mean a real direction: back and next, moving something up or down, back to the top, a keyboard key. (The editor's downloads are one `\download` menu, with no arrows.)

### The Calendar (profiles)
`components/WritingCalendar.tsx`: one square per day for the last year, a column per week, `mon`, `wed`, `fri` down the left and month names along the top in Plex Mono 11px `muted`. A square is the text color (`paper`) at five steps of opacity (none at 9%, then 30%, 50%, 75%, full); no green, no hue. It counts papers published, ideas and comments; drafting days (editor sittings, drafts started or changed) count only on your own profile and are never read for anyone else's. Pointing at or moving onto a square names it in the post row's tooltip ("3 papers on mar 14", "no activity on mar 14"). Under it, one line ("12 contributions in the last year") and a less-to-more key; no streaks, no other stats. On phones it scrolls sideways from this week, with the day names held at the left.

### The Library (`/library`)
Tabs `all`, `drafts`, `published` (and `read later` when signed in), each with its count; `all` is the default. Every document is one line, newest edit first, divided by `rule`s, never boxed: its title (the whole line opens the draft), its kind (`KindMark` and "papers" or "coursework"), its status, "edited 2h ago", and a menu (`⋯`, drawn) for the rest. A status is words with a mark whose shape carries it too (`components/StatusMark.tsx`): an empty ring and "draft"; a full `hue-green` dot and "published dec 6"; half a `hue-yellow` dot and "published dec 6, unpublished changes"; a broken ring and "status unknown" when the database couldn't be asked (that row's menu then offers only open and duplicate). Statuses come from the database, never guesses: `lib/publications/status.ts` compares the draft with the fingerprint its publication kept (`draft_print`), or, for older rows, with the frozen copy. Menus: a draft has open, duplicate, delete; a published paper has open draft, view live version, update publication (only with unpublished changes), unpublish, duplicate. Delete and unpublish ask "sure?" inside the menu first; unpublishing keeps the draft. No documents: one sentence and one `\create` button. An empty tab: one short line.

In the editor, a published paper's draft carries a thin `panel` line under the header (`components/LiveBar.tsx`): "this paper is live. your edits stay private until you update the publication.", "view live version", and "update publication" (filled while there are unpublished changes, outlined and off when there are none). The library's "update publication" opens the draft with `?update=1`, and the line updates the paper as soon as the preview has compiled.

### Graphs (points)
A graph is drawn the way the plant is: thousands of small points instead of solid lines (`lib/graphs/points.ts`), in the editor's preview, on the paper page, on Discover and in the about demo. Each graph is drawn as `points` or `lines` (its `\style`): new graphs are points; graphs made before points have no style and keep their lines until their author switches; published papers are frozen snapshots and are never redrawn.
- **Curves** are a dense trail, about 1,500 points a curve, each nudged a little sideways, so the line reads as a stream of dots, not a dotted line. Dashed and dotted lines (envelopes, guides) are quieter rows of evenly spaced points.
- **Surfaces** are a cloud of about 4,000 points (wire surfaces: rows of points along the mesh), nearer points bigger and brighter, those behind fainter. Drag to turn; a points graph turns slowly by itself until someone takes hold of it, and only while it is on screen.
- **Data** is a dot per value with a faint flat halo (never a blur); a fit line is a fine gray trail of evenly spaced points. Shaded areas and bars are scattered points, with a close row along each bar's top.
- **Vector fields** are short streaks that follow the flow, faint at the tail and strong at the head. No arrowheads.
- **Color.** The first series takes the paper's field color (`fieldHex`, so custom field colors follow); a color the author picked wins. Night: bright points on black that add up like light. Day: darker, stronger points on white with normal blending, nearest on top. A blueprint sheet keeps its chalk.
- **Seeded.** The jitter comes from the graph's id: the same graph looks the same every time, on screen and in the PDF.
- **Motion.** Points drift into place over 0.6s the first time a graph appears; nothing for `prefers-reduced-motion`. No loops, no pulsing. New graphs are still: the panel has no motion or spin controls; graphs saved with a moving `a` or a spin keep them.
- **Drawing.** 2D points on a canvas under the svg (axes, numbers and notes stay sharp text); 3D points with WebGL between the box's far sides and its near edges (small previews and browsers without WebGL use a canvas). 20,000 points hold 60fps.
- **Axes** are each graph's choice, for every kind (`axes`, "show" at the top of `\axes`; missing means full, so older graphs keep theirs): **full** (axes, ticks, numbers, labels; the default), **minimal** (only the axis lines through the origin, or the nearer edge when 0 is outside the window: x and y, and z in 3D; no ticks, numbers or box), **off** (only what's plotted; in 3D no box or grid either). Legends and notes stay in every mode. The choice changes only what's drawn, never the window, the scale or the room the graph takes: on screen the padding is the same in all three, and in the PDF the axis lines and ticks are drawn at zero opacity and every number and label is a `\phantom`, so the figure keeps its exact size. (`axis lines=none` and `hide axis` would let pgfplots reflow it: the plot grows and changes shape.)
- **In the PDF** (pgfplots): the same seeded points as `only marks`, round, 0.3pt, in `locusink`: black, or the field's print color when `\design`'s `\graphs` row says so; picked colors stay. At most 1,500 points a 2D graph and 3,000 a 3D one (every n-th, evenly; data dots are never dropped). A 3D graph is seen from the angle its author left it at, its cloud in three layers by nearness, fainter behind. A heavy graph can be exported as a 300 dpi picture instead (`lib/graphs/image.ts`, off by default): it compiles at once but blurs when zoomed.
- **Compiling.** In the editor each graph is compiled once into its own page (`lib/compiler/figures.ts`, the paper's preamble and `\design`, cropped by the preview package) and the paper includes it (`\includegraphics`, still vector): typing compiles the paper alone, as fast as one with no graphs. A graph that's new or changed is drawn in place with a quarter of its points until the editor is idle, then compiled in full in the background; publishing and `\download` wait for that (it shows greyed, "finishing graphs…"). Points with spectrum go into the PDF in 16 color bands, one plain plot each.
- **Spectrum** (a series' color running through the Solarized accents, left to right across the plot: `SPECTRUM` in `lib/graphs/colors.ts`) is the same in the PDF: the figure defines the stops as its own colormap, everything is colored by its x (`point meta=x`, stretched over the window; log x evenly), a line is a `mesh`, its fill a two-row `surf` shaded across, dots and points `scatter` marks with no rim. Core pgfplots only, no libraries.
- **The panel**, under the graph and what's plotted: `\axes`, `\style`, `\notes`, folded, names only. `\style` holds how the graph is drawn (points or lines, the PDF as figure or picture, plain or blueprint, glow), then each plotted thing with its own color, spectrum, line, fill and dots.

### The Cover (`\cover`)
A tab after `\graphs`. Off or on; on, it becomes page 1 of the PDF, before the title and abstract. Three layouts: **classic** (a small notice line in the accent color, a rule, the author in small caps, a 40pt title, subtitle, date, a rule, abstract and keywords, then DOI and links in typewriter at the foot, with an optional small round picture at the right), **full-bleed** (an uploaded picture fills the page edge to edge, cut, never stretched; title, subtitle, a short rule and "author, date" sit on a near-black band at the bottom, white unless another color is chosen) and **minimal** (title, author and date, centered, a lot of space).
- **Fields** in three folds: *words* (open), *pictures* and *look*. Title, author and abstract show the paper's own as their placeholder and follow it when left empty; an empty date is `\today`. Colors are "paper's" (the \design text color) or a swatch, the field's color, or any color. The font list is \design's.
- **It's LaTeX in the source.** The panel writes a `titlepage` between `% cover: generated, edit in the \cover panel` and `% cover: end`, right after `\begin{document}`, with its settings as one JSON comment line. A change rewrites only that block; turning it off takes the block out and leaves the source as it was. Pictures go behind the page with `\AddToHookNext{shipout/background}`: one compile, no tikz. The small picture is cut round in the browser.
- **Fonts for a part of the paper** (the cover, a selection) need one preamble block, `% fonts for the cover and selections`, worked out from the `\fontfamily` codes the paper uses. It loads only T1 encoding (not as the default) and names the font packages in a comment, which is enough for the compiler to fetch their files; nothing else is loaded, so the body keeps its face and the \design font never clashes with them.

### Settings (`/settings`)
One page, sections down it as blueprint boxes headed `\name % what it is`; on lg a list of the sections stays put on the left (the one in view marked by a rule), on phones a select at the top. Each row: a label, at most one short gray line, the control on the right. A row saves itself: switches and choices at once, text 1.2s after typing stops (or on Enter or leaving the field), then a small green dot and "saved" for a moment; an error stays under the row in the error color. Switches are `.locus-control` squares with ✓ (aria-pressed). `\danger zone` sits apart at the end; its two actions ask first, and deleting asks you to type your username.

### The Dashboard (`/dashboard`, `/dashboard/<slug>`)
Numbers in mono with tabular figures, in a grid of hairline cells (number 24px over a 12px muted label); `% readers` (counted from a date the page states: "% readers counted since …") apart from `% what they did` (full history). Ranges are a `.locus-tabs` row: 7 days, 30 days, all time. The chart is points, like graphs: a dot per day with a faint flat halo, joined by a trail of small points; never solid lines, never a hue (hue means a field). Two series only, both the page's ink: read in full ink as filled dots, opened a step quieter as rings, with a legend above; days before counting began aren't drawn. Pointing at a day shows a hairline card; `% as a table` gives the same numbers. The funnel is hairline bars filled with ink; sources a ruled list with counts and shares. Empty or missing data is one `%` line, never zeros made up.

### Format a Selection
Select text in the source, or in the PDF preview, and a small toolbar floats above it (below when there's no room): **B**, *I*, U, then size, text color (A over a bar of the current color), highlight ("ab" on its color) and font, each opening a small menu like the toolbar's (`% size`, `% text color`…). ⌘B, ⌘I and ⌘U do the first three in the source. Same surface as every menu: `ink`, a hairline `rule`, the menu shadow, square corners; on buttons are filled `accent`, as in the editor's toolbar.
- **It writes ordinary LaTeX** around just that text: `\textbf{}`, `\textit{}`, `\underline{}`, `{\large …}` or `{\fontsize{14}{16.8}\selectfont …}`, `\textcolor[HTML]{…}{…}`, `\colorbox` for one word and soul's `\hl` for more, `{\fontencoding{T1}\fontfamily{…}\selectfont …}`. Packages it needs (xcolor, soul, amsmath) are added once.
- **Again takes it off; a new value replaces.** The toolbar reads the wrappers already around the selection, with or without the wrapper itself selected, lights the ones that are on, and shows the current size, color and font.
- **Math** gets `\boldsymbol`, `\mathit` and `\color`; size, font and highlight say "not in math". **More than one paragraph** (or a heading, a list, an environment) gets a group ending in `\par`, like `{\bfseries …\par}`; underline and highlight say "one paragraph at a time".
- **A highlight sets its words' color** (near black on a light highlight, white on a dark one), so they read on any \design background.
- **Never broken.** A selection that cuts a word, a command or a pair of braces grows to the whole piece. One that can't, or would take in much more, shows `% select whole words` in place of the buttons. A name or label (`\begin{equation}`, `\ref{…}`) shows `% select text, not a name or label`; the cover's block points to `\cover`.
- **From the PDF:** the preview has a text layer, so text can be selected there. SyncTeX finds the line, the words are matched near it (letters and digits only), and the editor selects the same source.


## Do's and Don'ts

### Do:
- **Do** use the color tokens (`ink`, `paper`, `accent`, `soft`, `muted`, `faint`, `rule`) so night and day follow for free. Never hardcode a hex for text or lines: night's vanish on white. A field color in page styles is `fieldColor()`; a hue named by hex goes through `hueVar()` or `useTones()`; a canvas asks `isDay()` and draws ink, not light.
- **Do** write labels as commands in IBM Plex Mono (`\create`, `\discover`) and hints as `%` comments.
- **Do** keep Computer Modern (`font-serif`) for paper content: previews, typeset statements, sample pages.
- **Do** keep corners square (0px) and edges at 1px.
- **Do** keep readable text at `muted` or brighter; reserve `faint` for marks. Field- or hue-colored text reaches 4.5:1 in both themes.
- **Do** give every link and toggle a visible `:focus-visible` outline in `accent`.
- **Do** respect `prefers-reduced-motion` for every animation, as every `locus-*` animation already does.
- **Do** set feature lists as description lists or `\tableofcontents`, in the LaTeX idiom.

### Don't:
- **Don't** round corners, except dots.
- **Don't** shadow chrome: shadows are for paper on a desk and lifted sheets.
- **Don't** put an eyebrow, kicker, tag or `\command` line above a heading, a page title included. The sidebar already says where you are.
- **Don't** use a field hue for anything but its field.
- **Don't** bring in a third typeface for the interface, set chrome in Computer Modern, or use monospace for running prose.
- **Don't** capitalize headings or buttons.
- **Don't** fill boxes with color; use outlines and `panel` tone.
- **Don't** set running text, labels or ordinary headings bold. Weight 600 is for the title of a work (a paper, a feed entry) and Discover's head; everything else is 400, and hierarchy comes from size and color.
- **Don't** tighten letter-spacing past -0.005em (titles only), or space out lowercase.
- **Don't** rotate text. Tilt only text-free blocks, and keep captions outside the tilt; stamps are the exception.
- **Don't** use pills, badges or "popular" ribbons. Labels are `\commands` or `%` comments.
- **Don't** color-block sections or cycle bright cards down the page. The page stays `ink`; color comes from the work.
- **Don't** add mascots, 3D characters, stock photos or atmospheric hero imagery. The plant on `\locus` and the about page's opening bloom are the only illustrations.
- **Don't** set labels in uppercase mono. Labels are lowercase like everything else; spaced capitals are for stamps and print mastheads only.
- **Don't** add closing stripes or ornamental signature bands. A section ends with a rule and space.
- **Don't** build horizontal scrolling rails of promo tiles.
- **Don't** drift into the generic vibe-coded SaaS look: no decorative gradients, no rounded cards, no emoji icons. A gradient is allowed only when it encodes data, like the age scale on the `\locus` map's legend.
- **Don't** add anything that feels extra or decorative instead of readable; every element earns its place by helping someone read, write or find work.
- **Don't** draw the plant flat, or put flowers, plants, petals or blooms anywhere but `\locus` and the about page's opening bloom (the logo mark is not a flower graphic).
- **Don't** dot any surface but the editor's desk and the about page's editor demos.
- **Don't** put arrows on buttons or links (`→`, `↓`, `->`). Keep one only where it means a real direction: back and next, up and down, back to the top, a keyboard key, a download.
- **Don't** separate words with ` · `. Use spacing, a line break or real punctuation.
- **Don't** use cream or off-white backgrounds. Day is pure white (`#ffffff`), and paper-like surfaces are white too. (A paper's own page color, chosen in `\design`, is the writer's.)
- **Don't** set one word of a headline in italic or in a color.
- **Don't** use sparkle icons (`✦`, `✨`) or fleurons.
- **Don't** box things that don't need a box: a notice, a stat, a quote or an empty state is text on the page. Discover's block strip under each post is the exception.
- **Don't** write "quiet", "real" or "simply" in UI copy.
- **Don't** number sections (`§1`, `01`, `1.`). Numbered entries in a real list (the feed's `[1]`, a reading list) stay.
- **Don't** draw a new graph in solid lines, give points graphs glow or arrowheads, or make their points loop or pulse.
- **Don't** pulse dots. A still dot and the word ("live") are enough. Loading skeletons may pulse.
- **Don't** use blurry glows or `backdrop-blur`, on `\create` or anywhere else. Bars over content are solid `ink`.
- **Don't** bring in Instrument Serif or any face not listed in Typography.
- **Don't** put colored (or gray) bars down the left edge of posts, cards, quotes or empty states.
- **Don't** set things three in a row for rhythm: three icon cards, three-step explainers, "a, b and c" triads, a three-word tagline. Write a sentence, a plain list, or the real number of items.
- **Don't** put pills or badges above headlines.
- **Don't** show made-up or demo numbers as if they were real.
- **Don't** write choppy two-word sentences ("No install. No account."). Write normal sentences.
- **Don't** fade or slide sections or cards in on scroll or on load. Content is just there.
- **Don't** use dithering or dither-style textures.
