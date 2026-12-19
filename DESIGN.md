---
name: locus
description: Write, publish, and discover mathematical and academic work.
colors:
  ink: "#000000"
  panel: "#121212"
  paper: "#ffffff"
  accent: "#ffffff"
  soft: "#c7c7c7"
  muted: "#9e9e9e"
  faint: "#616161"
  rule: "#242424"
  rule-strong: "#5a5a5a"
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
  day-soft: "#383838"
  day-muted: "#616161"
  day-faint: "#9e9e9e"
  day-rule: "#dbdbdb"
  day-rule-strong: "#a5a5a5"
  day-error: "#9b1c1c"
  day-field-mathematics: "#1d5fd6"
  day-field-physics: "#5b3fd1"
  day-field-computer-science: "#0e8176"
  day-field-economics: "#c74b0e"
  day-field-biology: "#4a810f"
  day-field-psychology: "#c2186b"
  day-field-philosophy: "#c62828"
  day-field-other: "#9e6700"
  badge: "#e0261b"
  vote-up: "#3fcf74"
  day-vote-up: "#11703a"
  vote-down: "#ff6378"
  day-vote-down: "#c0263a"
  control-edge: "#767676"
  day-control-edge: "#858585"
typography:
  hero:
    fontFamily: "Helvetica Neue, Inter Tight, Arial, sans-serif"
    fontSize: "clamp(48px, 9vw, 168px)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  statement:
    fontFamily: "Helvetica Neue, Inter Tight, Arial, sans-serif"
    fontSize: "clamp(44px, 8vw, 152px)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  head:
    fontFamily: "Helvetica Neue, Inter Tight, Arial, sans-serif"
    fontSize: "clamp(40px, 1.6rem + 2.6vw, 64px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Helvetica Neue, Inter Tight, Arial, sans-serif"
    fontSize: "clamp(28px, 1.1rem + 1.8vw, 44px)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Helvetica Neue, Inter Tight, Arial, sans-serif"
    fontSize: "clamp(16px, 0.95rem + 0.1vw, 17px)"
    fontWeight: 400
    lineHeight: 1.45
  eyebrow:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.08em"
  meta:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.5
  paper:
    fontFamily: "CMU Serif, Computer Modern, serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  none: "0px"
  dot: "9999px"
spacing:
  gutter: "24px"
  wrap: "1160px"
  bar: "64px"
  row: "48px"
  section: "72px"
  section-wide: "136px"
components:
  button-outlined:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    height: "40px"
  button-solid:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    height: "40px"
  arrow-link:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    height: "40px"
  dot-frame:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.none}"
---

# Design System: locus

## Overview

**The field.** A page is pure black with white type, or pure white with black type, and is built from four things: a tiny uppercase mono eyebrow, a heavy tight headline, one short paragraph, and 1px hairlines. Everything that would be a chart, an illustration or a decoration is made of dots and thin lines. The only color anywhere is a field's color. There is a lot of empty space, and nothing moves except a slow cloud.

What makes it locus and not the look it borrows from: the voice is lowercase; every action is a `\command` and every aside a `% comment`, in the mono face; the mark is the rose r = cos 5θ; mathematics is always Computer Modern, typeset by KaTeX; and the cloud on a page is never an ornament: each bright dot in it is a real paper, in its field's color.

Two themes, night (the default) and day. They are the same system with the two grounds exchanged, and both are finished.

## Colors

### Ground and text
- **ink** `#000` night, `#fff` day: the page. Nothing else is ever a page background.
- **paper** `#fff` night, `#000` day: text, headlines, solid buttons.
- **soft** `#c7c7c7` / `#383838` (78%): paragraphs.
- **muted** `#9e9e9e` / `#616161` (62%): eyebrows, meta lines, labels. The dimmest text there is; it passes 4.5:1 on both grounds (7.9:1 night, 6.2:1 day).
- **faint** `#616161` / `#9e9e9e`: marks only (a dotted row line, an empty ring). Never text.
- **rule** `#242424` / `#dbdbdb` (14%): hairlines. **rule-strong** `#5a5a5a` / `#a5a5a5`: a frame's border.
- **panel** `#121212` / `#ededed`: a hover fill on a menu row, the editor's surfaces. Not a card.

### Field color: the only color
The eight fields, in the legend's order: mathematics, physics, computer science, economics, biology, psychology, philosophy, other. Each has a mark color (dots, points) and a text color (the same hue, its lightness moved until it passes 4.5:1 on that theme's ground): `--field-<slug>-mark` and `--field-<slug>`; in code `fieldMark()`, `fieldColor()`, `fieldHex()` (lib/fields.ts). Someone's own field colors (settings) replace them everywhere.

Field color appears in three places only:
1. **dots**: the cloud, a glyph, a timeline, a filter's dot, the footer's squares;
2. **the meta line** of a thing in that field, and its author's name;
3. **one gradient word a page**, at most: `.locus-gradient`, the eight field text colors left to right in legend order.

### The exceptions, all functional
- **votes**: up is green (`--vote-up`), down is red (`--vote-down`), counts beside them, never a net score.
- **error** text, and the bell's red **badge**.
- an author's own **figure** keeps the colors its author gave its series. A graph has no background color and no grid in any theme (the blueprint sheet is gone).
- the editor's **blueprint** ground (below).
- **the locus world** (`lib/locus/scene.ts`, `C`): the world round a person's plant on `\locus`, their profile and /about is the one place with colors of its own, and the one place that is **black in both themes**: the exception to the day theme (`.locus-night` in app/globals.css holds the night tokens inside it; `LocusMap`'s world mode and its `dark` prop draw light on black, added together, whatever the theme). Its dots: greens `#4fd46a #7be05a #b6ee5c #2fb86a`, grey `#8a8a8a` and soil `#9a8470` (bare ground), pink `#ff9ec0` and blush `#ffd1e0` (blossom), warm `#ffc861` (lit windows, lanterns, the seed), sun `#ffd23f`, water `#4fb3e8` / `#a8e0ff`, wood `#c98a55`, roof `#ff7a52`, wall `#f3e6cc`, stone `#b9b4aa`, slate `#8ea6d8` and snow `#eef4ff` (far hills and mountains), mushroom caps `#ff5a4a`, and a few wing and flower hues. They come in with the world: grey and dim at the first paper, full and bright by 50 (`spring`). Still only points and 1px lines: no fills, no gradients, no shapes drawn as shapes. Nothing else on the site may use these, and the flower keeps its field colors.

## Typography

- **Display and body: one neo-grotesk.** `--font-ui`: "Helvetica Neue", then Inter Tight (self-hosted, one variable file), then Arial. It is one token in app/globals.css; a comment beside it gives the one line that swaps it back to Fira Sans.
- **Mono: IBM Plex Mono.** `\commands`, `% comments`, eyebrows, meta lines, numbers, captions, form controls.
- **Mathematics and the paper itself: Computer Modern** (CMU Serif), via KaTeX and the PDF. Never restyled.

### Scale (all `clamp()`, classes in app/globals.css)
| class | size | use |
|---|---|---|
| `.locus-hero` | 9vw, 48–168px, line-height 0.95 | one a page: three stacked lines over the cloud. Never taller than its hero can hold (see Layout) |
| `.locus-statement` | 8vw, 44–152px, 0.95 | one sentence filling the screen |
| `.locus-head` | 40–64px, 1.0 | a section's headline; a day in the feed; a frame's one-word caption |
| `.locus-title` | 28–44px, 1.02 | a row's title: a paper, a link in a contents index |
| `.locus-copy` | 16–17px, 1.45, max 60ch (`.locus-narrow`: 45ch) | paragraphs |
| `.locus-eyebrow` | mono 11px, uppercase, +0.08em | the label over a section, a frame's caption, a count |
| `.locus-meta` | mono 12.5px, tabular numbers | `[1] \paper ● mathematics · dec 12` |

Headlines are 700 with -0.035em tracking. A `\command` set at title size (`.locus-title.locus-command`) is mono 500.

Math inside a headline class (`.locus-title`, `.locus-head`) is set at the headline's own size, not KaTeX's 1.21em, so a line with math keeps its line height. Headline classes break a long unbroken word instead of running off the column.

## Layout

- **The top bar** (`components/SiteHeader.tsx`, `.locus-bar`), on every page but the editor: fixed, 64px, transparent until the page has scrolled 80px, then the ground and a hairline. Left: the rose and "locus"; the word folds away after 80px and the rose stays. Right: `\discover`, `\locus`, `\write` as small mono links (their rooms in a menu under each, `\locus` a plain link with no menu, opened by hover or focus), `\create` as the one outlined button, the bell and the theme toggle as solid squares, the avatar. On a phone the links collapse into `\menu`. Its height never changes, so nothing shifts on scroll. A page with a cloud hero passes `over` and sits under the bar; every other page gets a 64px spacer.
- **The column**: `.locus-wrap`, 1160px with 24px sides. `.locus-grid`: 12 columns, 24px gutters.
- **Sections**: `.locus-section`, 136px above and below on a desktop, 72px on a phone. `.locus-hair`: a hairline above.
- **A cloud hero** (`.locus-cloud`): full-bleed, 72vh (Discover: 44vh signed in, so the first row is in view on a laptop; 50vh on a phone). The cloud fades into the ground at its bottom edge. The headline sits bottom left in the column, 9vw (15vw on a phone), capped by the hero's height and by the screen's width so three lines always fit.
- **The footer** (`components/SiteFooter.tsx`): one row. The eight field squares on the left, the rose and wordmark in the middle, small `\links` on the right.

## Controls: three kinds

1. **Outlined**: `.locus-control`. 1px edge, square, mono, 40px tall.
2. **Solid**: `.locus-control.locus-primary`, and the bar's `.locus-square`. The ground and text exchanged.
3. **Arrow link**: `.locus-arrow` with a `.locus-arr` span: "label →". The arrow slides 4px when pointed at. At title size it closes a section.

Tabs and filters are `.locus-filter`: mono words on a hairline, the chosen one in full color with a 1px line under it; the row scrolls sideways on a narrow screen instead of wrapping. Every control is at least 40px tall and shows a 2px focus ring; `\search{…}` shows it round the whole command. The first Tab stops of a page are its skip links (`SiteHeader`'s `skips`).

## Motion

- A section rises 12px and fades in, once, when it enters the window: 300ms (`components/Reveal.tsx`). What is already on screen when a page opens never hides.
- A cloud drifts slowly and leans toward the pointer.
- An arrow slides 4px. Nothing else moves by itself, and nothing bounces.
- `prefers-reduced-motion`: everything is static; a cloud draws one still frame, takes a new view at once instead of gliding to it, and does not stir under the pointer.

## The dot kit (`components/dots/`, shown whole at `/dev/kit` in development)

Every graph, illustration and decoration on the site is one of these. No bar charts, no area fills, no chart library.

- **`<Field>`**: the big point cloud. Each real thing is one bright dot in its field's color; a faint dust around them gives the cloud its body, so it looks full however few things there are. The dust is nothing: it has no name and can't be pointed at. Two arrangements of the same points: by time (a stream for each field, oldest left) and ranked (a cluster for each field, the best received in the middle, bigger and brighter). Choosing a field dims the others and brings it to the middle. A few dots are named unasked at the end of a 1px leader line; pointing at any dot names it; pressing it opens it. Drawn by the locus's own renderer (`components/LocusMap.tsx`, mode `field`; the model is `lib/dots/fieldModel.ts`): one WebGL canvas a page at most, paused off screen, 26k dust points (13k on a phone). It is always an extra: everything in it is also an ordinary link on the page. With few things the real dots are drawn larger (12 or fewer: 1.45×) and every one of up to eight is named; a thing with no title of its own is never called out. Cluster names in "top" are full-strength text on the ground, in the text version of the field's color.
- **`<DotFrame>`**: a thin-bordered frame with a tiny mono caption at its top left; under it, when given, one big word and one line. Wraps any of the others.
- **`<DotGlyph>`**: one paper's fingerprint. A row for each section in reading order; in it one mark for each statement, equation, figure and citation, read from the paper's LaTeX (`lib/dots/glyph.ts`), so it is the same every time. The kinds differ by shape and tone inside the paper's one field color: a statement is a large dot in the field color, an equation a smaller dot in the text color, a figure a ring, a citation a speck. `<GlyphKey>` is its legend.
- **`<DotTimeline>`**: rows are categories, x is time, one dot for each thing. Two drawings, not one scaled: a wide one with the row names in a left gutter, and from 640px down a narrow one with each name above its line, so its words stay readable. A dot with a link opens it on a press; the dots are not Tab stops (the same things are always links in a list nearby).
- **`<DotCount>`**: a number as that many dots (10 upvotes, 10 dots); a numeral past 60.
- **`<DotSpark>`**: a small trend drawn in dots.
- **`<ArcList>`**: a dated list whose related entries are joined by arcs down its left edge.
- **`<Statement>`** and **`<ContentsIndex>`** (`components/`): the statement with its hairline row; two columns of large link titles, each with one line and an arrow at the far right.
- **`<DotPath>`**: an order as a path: one dot a step, left to right, joined by a thin line. A step whose field is known wears its color; one that isn't is a ring; past the steps drawn, the rest is a number ("+12"). A reading list is one; so is a journal's run of issues (the open issue is the ring).
- **`<DotShelf>`**: your documents as books on a shelf: a narrow spine each, its marks read from the document's own LaTeX, on a hairline. Published is filled, a draft is rings.
- **`<DotRose>`**: the mark, grown from points (240 points, three rules). /about's hero. SVG, not a canvas.
- `<DotCount ring>` draws the count as rings (drafts, things not yet done). Zero is one empty ring. Past its `max` a count is a numeral, and past 10,000 a short one (`shortCount`, `lib/count.ts`: "31k").

Some pictures are made on their page from plain `<span>`s and SVG, in the kit's manner, because they belong to one page: **day columns** (a column a day, a dot a thing: notifications' four weeks, the gazette's week, the months strip on `\locus`), **the wall** (`/problems`: a mark a problem, a ring open, a dot settled), **a run of issues** (`/j/<slug>`), **the dot funnel** (the dashboard: four rows of forty places). The rule for all of them: a dot is a real thing, or says how many it stands for ("a dot every 1,342").

## Discover (`app/page.tsx`, `components/Feed.tsx`)

- **The hero is the feed.** A `<Field>` of every post, 72vh signed out, 44vh signed in, 50svh on a phone. The headline states the view in three lines and is never untrue: "new / papers / today" only when the newest row is from today (else "this week", "lately"); "top / in / physics"; "most / controversial / papers"; "results / for / knot" (a long query: "search / results / 12 found"); "nothing / in / economics". The count of what is shown is an eyebrow over it (`role="status"`), with zero parts left out.
- **Under it, on hairlines**: the order (newest, top, following, controversial) with `\search{}` at the right; then the fields. "top" rearranges the cloud into clusters; a field dims the rest. The cloud and the list always show the same set. The order and the field live in the address (`?sort=top&field=physics`), beside `?q=`; the address is what's believed, so the wordmark's link home and Back both change the view. In a list without day headings (top, controversial) the first row's rule is the filters' rule: never two hairlines together.
- **Rows.** A day is a `.locus-head` date with its count as an eyebrow, then a hairline. A paper is a row between hairlines on the 12-column grid: columns 1–7 hold the meta line in the field's color, the title, the author in the field's color, the abstract clamped to two lines, and the action icons; columns 9–12 hold a `<DotFrame>` with the paper's figure drawn in points, or its glyph, captioned with its pages and sections. On a phone the frame goes under the abstract. 48px above and below; no box round a row. An idea is a lighter row with no frame.
- **One key.** The legend of a glyph's marks is printed once, on the first paper drawn whose frame holds marks (not a figure, not a bare list of sections), and names all four kinds. A paper with nothing to mark lists its section names in the frame. Each glyph has a sentence for screen readers ("7 pages, 9 sections, 4 statements, …") because the drawing itself is hidden from them.
- **A figure in the feed** is redrawn in its paper's field color, later series in greys of it. On the paper's own page it keeps its author's colors.
- **Pointing** at a row lights its dot and leader line in the cloud; pointing at a dot lights its row's hairline.
- **Between the first day and the next**, when at least five papers fall in the last fourteen days: a "week" `<DotTimeline>`, its line "N papers, this week and last."
- **The end**: signed out, a statement ("every idea starts as a point.", the last word in the gradient) over a hairline row ending in `\create →`; then a contents index; then the footer.
- **States**: loading is the rose drawing in the hero, with bare hairlines where rows will be; an empty filter is one line, `% nothing in physics yet`, and `\create →`; a failed load is "couldn't / load / the feed", one line and `try again →`. Each of these lines is a `role="status"`.
- **Keys.** The first two Tab stops are "skip to the feed" and "skip past the feed" (which draws the whole feed first, so the end stays where it lands). Every paper is a link in the list; the cloud is never the only way to one.

## Previews (`lib/tex/draw.ts`, `components/TexPreview.tsx`)

Math in any preview is drawn by KaTeX from the paper's own source, never from stripped text: feed rows, search, profiles, the library, the embed card. A preview is the abstract, or an excerpt cut from the source on the server (`/api/excerpt/<id>`, `lib/publications/excerpts.ts`); a stored excerpt with math in it is not trusted, and no row is rewritten. Where KaTeX's HTML can't go (share images, emails, descriptions, a notification's quote) the same source becomes characters (`lib/tex/plain.ts`): `$1.01^{365} \approx 37.8$` is "1.01³⁶⁵ ≈ 37.8". `scripts/test-preview.ts` holds the cases.

## Scale: 0, 7 and 100,000

Every list and picture is made to look right empty, small and enormous.

- **A count is asked for, not counted from rows.** Totals come from head requests (`count: "exact", head: true`); a page loads one capped page of rows.
- **A page of rows, then more.** Under a list: `12 more ↓` and `% 12 of 1,204`. When the page knows only the newest rows it says so ("% 60 of 100,000: the newest"), and a number that would need every row (a field's share, "since") is left out instead of guessed.
- **A mark stands for many past a cap,** and the caption says how many. A count past its cap is a numeral.
- **Empty is one `%` line and one arrow.** No picture of nothing, no row of zeros.
- **`?demo=N`** (development only; `lib/dots/useDemo.ts`, makers in `lib/dots/demo.ts`) fills a page with N made-up things: the counts, and only a first page of rows. The eyebrow says "(sample)", sample rows are not links, and the makers are loaded behind a literal `process.env.NODE_ENV !== "production"` test so a production build has none of it. Checked at 0, 7 and 100,000.

## The pages

Every page has the same shell: `<SiteHeader>` outside `<main>` (in a fragment), `.locus-wrap`, an eyebrow that starts with the page's `\command` (`.locus-eyebrow`), a heavy lowercase title ending in a period (`.locus-head`, or `.locus-hero` once), then hairlines. One signature picture a page, made from that page's real data; at most one `<Field>` canvas; every dot is also an ordinary link in a list on the same page.

- **The paper** (`/p/<slug>`): opens on the paper's map, its glyph drawn large; press a mark and the reader goes to it. Under the paper: what links here (counts, then the newest five of each as an `<ArcList>`), its versions as a `<DotTimeline>`, reports, discussion, what to read next. The reader's bar sticks under the site bar (`--reader-top`).
- **/about**: the dot rose, then seven numbered steps. `\compile`, `\design` and `\graphs` keep the editor's own demos; `\publish`, `\discover` and `\cite` are drawn with the kit on a sample paper; `\locus` is the page's one canvas.
- **A profile** (`/u/<id>`): who they are beside "their year" (a dot timeline, a row a field) and four dot counts (papers, ideas, followers, upvotes); their plant (the one canvas); the calendar; "who they build on" as an arc list; then tabs on the filter row and hairline rows ten at a time.
- **`\locus`**: the plant and the world round it are the page. The title and the level line sit over it on the left, `\grow` and `\share` along the bottom, "what grows your locus" (the readout) at the bottom right, or under the scene on a small screen; the papers on it are listed under it as links.
- **The library** (`/library`): the shelf (`<DotShelf>`: the first 24 documents) beside the title, with three counts (drafts as rings); "where you left off"; then the filter row and one hairline row a document, 24 at a time. A status is words and a shape (`components/StatusMark.tsx`), in the text color.
- **The dashboard** (`/dashboard`, `/dashboard/<slug>`): numbers on hairlines, each with a `<DotSpark>`; "what they did" as dot counts; the funnel as four rows of dots; the day chart in points with round axis ticks; papers fifty at a time. No bars.
- **A field** (`/f/<field>`): a portal. Its own slice of the cloud under its name in the field color (the one canvas), dot counts, then newest, most upvoted, most cited, people, and every field along the bottom.
- **Lists** (`/lists`, `/l/<slug>`): a list is its path (`<DotPath>`). On a list's page the path also runs down the left of the rows: a ring until you've opened that paper, a full dot after.
- **Templates**: the first page of each, as it's really typeset, in a thin frame with its kind in the corner; under its name a dot a section and what's in them, counted from its LaTeX.
- **The Book**: the title page beside the contents, a row a chapter and a dot a result in the field color; chapters six results at a time; "at the door" under them.
- **Notifications**: the last four weeks as day columns, the new ones full and the seen ones dim; three dot counts; a filter row of kinds; rows twenty at a time.
- **Journals** (`/journals`, `/j/<slug>`), **problems**, **seminars**, **the gazette**: switched off in `lib/features.ts`, and moved all the same. A journal is its run of issues; the problems page opens on the wall; seminars on a two-week dot timeline, a row a field; the gazette on its week as day columns (a dot a paper, a ring an idea).
- **Quiet pages** (settings, sign-in, privacy, terms, copyright, 404, the error page, the waiting line on `/create`): type, hairlines and space only. No picture. Settings' sections start at a hairline; sign-in's form sits under one.
- **The editor** (`/documents/<id>`): a tool. Its layout and blueprint ground are its own; only tokens and chrome follow the system (the rose and wordmark, hairline menus without shadows, white status dots, a hairline round a page in the preview). Syntax colors stay.

Not moved yet (they have the bar, the footer and the tokens): `/publish`, and a paper's `tree`, `card` and `source` pages.

## What carries over unchanged

These were here before the field system and still hold. Where one names an old token (Fira Sans, a sidebar), the token above wins.

### Blueprint Box (signature)
Kept only where a page hasn't been moved (`/publish`) and for referee reports; moved pages use hairlines instead. A box drawn "the same way" (`.locus-box`): a 1px `rule-strong` outline, with two 16px corner marks (3px, top-left and bottom-right) in the field's hue. Hover tints the border and a 7% wash in that hue. Dashed means an open problem.

### Words on the Page
Fewer words. One empty-state line per section, six words at most ("% none yet", "nothing saved yet."). No sentence explaining a feature the reader is looking at; if it's truly needed, an ⓘ (`components/InfoTip.tsx`: the post row's tooltip, ink on paper, Plex Mono 11px, wrapped to 260px; hover, keyboard focus or a tap). Never two lines that say the same thing. A section that's empty and that this reader can't act on isn't shown (the author sees no `\referee` until someone referees). Character counters (`components/CharCount.tsx`) appear only past 80% of the limit. Lowercase, `%` comments, no lists of three, no filler.

### Disclosures
`details` toggles with a `›` that turns 90° when open; "read more" opens an indented column with a `rule` on its left edge.

### Stamps
An ink stamp on a document: the problem status, the referee verdict, and the problem tag in the feed. Uppercase IBM Plex Mono at 10.5–11px with wide letter-spacing (0.2–0.26em), a 1–2px border in the status color, rotated 1–2°. Status colors are the `hue-*` tokens (deeper by day, through `hueVar()`): green for proved or accept, yellow for open or minor revision, orange for major revision, red for refuted or reject. The word always says the status, so the color never has to. On `/problems` the stamp carries no hue: an outline when open, filled when settled (a status is a shape and a word, not a color).

### Print Mastheads
Where a page is set as a printed journal (the gazette's section rules and dateline, a journal's masthead, a theorem card's header), labels are uppercase IBM Plex Mono at 11–12px, letter-spaced 0.18–0.3em, in `muted` or `faint`, often between hairline rules. The gazette and a journal's own page no longer use one: their masthead is the eyebrow and the heavy title, like every page. A theorem card still does.

### The Plant (signature)
`\locus` (`app/locus`): one locus, your own: your plant at your level (Levels, below), in three dimensions as points of light in the field hues, in the middle of the world it has grown (The Locus World, below), the whole page under the bar. `?who=<id>` is someone else's; signed out, a sample one grows once by itself, with "`\signin` to plant yours →". Over it on hairlines: the title ("my locus.", "<name>'s locus.", "a locus, growing."), the level line, and at the bottom `\grow` (from the first thing made to today) and `\share`. A pressed point opens a small panel with the thing and "open it →"; under the scene every paper on it is listed as an ordinary link. Old addresses (`/garden`, `?view=`, `?tour=`, `?on=`, `?field=`, `?from=&to=`, `&stars=`) are sent to `/locus` by `proxy.ts`, keeping `?who=`, `?at=` and `?born=`. The plant, a person's own plant (on their profile and on `\locus`) and the about page's opening bloom (`components/about/Bloom.tsx`, a locus that blooms beside the first line) are the only plant graphics on the site: there are no small flowers, plants or petals anywhere else (not in empty states, headers, filters or progress), and a filter is a row of words (`components/Picks.tsx`), never a flower.

### The Locus World (`lib/locus/world.ts`, `lib/locus/scene.ts`)
Round the plant, a world grows as they write, publish and share, made the way the plant and Discover's cloud are made: small glowing points and 1px lines (lines are rows of points) on black, nothing else. It is never illustrated: no filled shapes, no painted sky, no gradients; a cottage is its edges, dense, and its faces, sparse. Every object is its own point cloud. Black in both themes (The exceptions, above). Each thing is tied to something real; the thresholds live in `world.ts`, a pure file beside `levels.ts`, tested by `test:levels`:

| thing | grows with | rule |
|---|---|---|
| grass | words written (drafts count) | strands of 6 points that sway, 1 per 100 words; reaches the edge of the ground at 250,000 |
| the sun | papers | a small ring of points with a faint corona, rising: a sliver at paper 1, fully up at 50 |
| hills | papers | a ring of ridges, bare, green by 25, flowering by 100 |
| the cottage | papers | 1 a small cottage; 5 a fence and a gate; 10 garden beds; 25 a porch and a stone path to the flower; 50 a second floor; 100 lanterns, a well and a bench. Smoke from the chimney on a day they wrote |
| the orchard | papers | a blossoming tree per 10 (10 at most), fuller up to 250 |
| the windmill | 50 papers | on its own hill, the sails turning |
| mountains and a river | more than 100 papers | far off, snow on the peaks |
| great trees | every hundred papers past the first | in a ring behind; each paper of that hundred a point in its field color |
| butterflies | upvotes on their papers | 1 per 5, circling flowers and the plant, a short trail |
| bees | others building on their work | 1 per 2, round a hive and the flowers |
| wildflowers | followers | 1 per follower, in patches; a meadow at 50 |
| birds | ideas they've posted | 1 per idea, high, wide circles |
| the pond | a writing streak | fills at 2 days in a row, ripples, a stream runs off it, fastest at 30 |
| lilies | places on reading lists | 1 per place, on the pond |
| mushrooms | margin notes they left | 1 per note |
| dew | days written, of the last 30 | on the grass tips |
| petals on the wind | upvotes on their ideas | 1 per 2 |

Each has a most; past it the rule changes so the line stays true. **Moving through it**: it is a place, seen in perspective by the same renderer as the plant (`components/LocusMap.tsx`, mode "world"; no three.js). Drag turns round the plant, right-drag or shift-drag pans, the wheel zooms toward the ground under the cursor, a double-click flies there, wasd/qe walk and turn, +/- zoom; on a phone one finger turns, two pinch and pan. After 10 s untouched it turns slowly by itself. Soft bounds: you can't leave the world or go under the ground. **Pointing at a thing** lights all its points and names it on a leader line in tiny mono: "orchard · 4 trees · 1 per 10 papers". **The readout**, at the right edge on hairlines with no box (one line on a phone, opening upward), lists every line with its `\command`, dim when there's none yet; a line flies the view to its thing; it is also what a screen reader gets. **What opens next** stands where it will be as faint white points, named "a fence and a gate · 4 more papers". **Coming back** after something opened (kept in localStorage), the view flies to it and its points stream in over 5 s. Mood never takes anything away: dormant is overcast and still. Reduced motion: nothing drifts, no idle turn, the camera jumps instead of flying. About 230,000 points at 250 papers (100,000 on a phone), seeded from the person's id. In development `?demo=<papers>&world=none|some|lots` and `?mood=` make one up in memory.

### Levels (a person's own plant)
Someone's own plant, grown by their work and levelling up as they publish (`lib/locus/levels.ts` for the rules, built by the same `buildLocus` as the site's plant with a `grow` option, the newest hundred picked by `lib/locus/grove.ts`, drawn in its world by `components/OwnPlant.tsx` on a profile and on /about, and by `app/locus/LocusPage.tsx` on `\locus`). Six rungs by papers: `\sprout` 1, `\bloom` 5, `\double` 10, `\branch` 25, `\crown` 50, `\ascended` 100; then a seed falls: at paper 101 the old plant becomes the first tree on the horizon and a new plant climbs the ladder from `\sprout` in the middle (`\grove`, lv 7); at 201 a second tree (`\forest`, lv 8), and one more each hundred after (24 at most). The level line then says "50 / 100 to the next tree". Each rung adds whorls, stem height and width, roots and side roots; from `\branch` on an aura of rising dot streaks (white, gold at `\crown`, every field color at `\ascended`), a double power circle of dots on the soil from `\crown`, two tilted orbit rings at `\ascended`. What grows what: papers are the petals' clusters; ideas others built on their papers are branches ending in a small five-petalled rose (r = cos 5θ) in that work's field; their ideas and builds add roots; a writing streak thickens the stem; each referee report they wrote is an orange-red thorn (12 at most). Evolutions, from 10 papers with 40% in one field: `\proof` (mathematics: narrow sharp petals, a gold rose over the heart), `\canopy` (biology: wide petals, six leaves, vines), `\circuit` (computer science: square branches, stair-step roots), `\orbit` (physics: orbits round the heart, a blue aura). Moods never take anything away: dormant (no writing for 30 days: closed, grey, half bright, a few dots falling), new (48 h: that paper's cluster brightens and rings ripple over its petal), streak (7 days: fireflies), trending (a paper of the last 14 days with 5+ upvotes: a plume of sparks). Everything is still dots: no solid shapes, no haze. What moves, moves in the vertex shader (`aMove`, `uTime`), and holds still with reduced motion. At most about 60,000 points (half on a phone), seeded from the person's id.
On a profile: under the name, mono, "`\crown · lv 5`" (the evolution after it, muted) and a hairline bar with "37 / 50 to `\ascended`"; pressing the level opens a bordered panel of what grows what, one line each. The plant sits in a bordered panel after the numbers. The first time someone sees their own plant after going up a level (the level they've seen is kept in localStorage), the aura flares, sparks burst, the circle widens, all settling over about 3 s (not with reduced motion), then one line, "`\crown · lv 5`", and `\share`, which makes a 1080×1920 PNG: the plant, the level, their name, locus.pub. On `\locus` the same line sits under the title, and the flare and `\share` happen there too. In development, `?demo=<papers>` and `?mood=dormant|new|streak|trending` show any level or mood. The level code loads only on profiles and `\locus`, never on Discover.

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

### Graphs (points)
A graph is drawn the way the plant is: thousands of small points instead of solid lines (`lib/graphs/points.ts`), in the editor's preview, on the paper page, on Discover and in the about demo. Each graph is drawn as `points` or `lines` (its `\style`): new graphs are points; graphs made before points have no style and keep their lines until their author switches; published papers are frozen snapshots and are never redrawn.
- **Curves** are a dense trail, about 1,500 points a curve, each nudged a little sideways, so the line reads as a stream of dots, not a dotted line. Dashed and dotted lines (envelopes, guides) are quieter rows of evenly spaced points.
- **Surfaces** are a cloud of about 4,000 points (wire surfaces: rows of points along the mesh), nearer points bigger and brighter, those behind fainter. Drag to turn; a points graph turns slowly by itself until someone takes hold of it, and only while it is on screen.
- **Data** is a dot per value with a faint flat halo (never a blur); a fit line is a fine gray trail of evenly spaced points. Shaded areas and bars are scattered points, with a close row along each bar's top.
- **Vector fields** are short streaks that follow the flow, faint at the tail and strong at the head. No arrowheads.
- **Color.** The first series takes the paper's field color (`fieldHex`, so custom field colors follow); a color the author picked wins. Night: bright points on black that add up like light. Day: darker, stronger points on white with normal blending, nearest on top.
- **Seeded.** The jitter comes from the graph's id: the same graph looks the same every time, on screen and in the PDF.
- **Motion.** Points drift into place over 0.6s the first time a graph appears; nothing for `prefers-reduced-motion`. No loops, no pulsing. New graphs are still: the panel has no motion or spin controls; graphs saved with a moving `a` or a spin keep them.
- **Drawing.** 2D points on a canvas under the svg (axes, numbers and notes stay sharp text); 3D points with WebGL between the box's far sides and its near edges (small previews and browsers without WebGL use a canvas). 20,000 points hold 60fps.
- **No grid, no sheet.** A graph is its axes, their ticks, numbers and labels, and faint zero lines where 0 is in the window: no grid lines, no dots where ticks cross, no ruled 3D box sides, no `grid=major` in the PDF (2D or 3D), no colored background. The old blueprint look (chalk on cobalt) is gone: a graph saved with `look: "blueprint"` keeps the key and is drawn plain, on screen and in a new compile. Stored graphs are not rewritten, and LaTeX already in a paper is left as it is.
- **Axes** are each graph's choice, for every kind (`axes`, "show" at the top of `\axes`; missing means full, so older graphs keep theirs): **full** (axes, ticks, numbers, labels; the default), **minimal** (only the axis lines through the origin, or the nearer edge when 0 is outside the window: x and y, and z in 3D; no ticks, numbers or box), **off** (only what's plotted; in 3D no box either). Legends and notes stay in every mode. The choice changes only what's drawn, never the window, the scale or the room the graph takes: on screen the padding is the same in all three, and in the PDF the axis lines and ticks are drawn at zero opacity and every number and label is a `\phantom`, so the figure keeps its exact size. (`axis lines=none` and `hide axis` would let pgfplots reflow it: the plot grows and changes shape.)
- **In the PDF** (pgfplots): the same seeded points as `only marks`, round, 0.3pt, in `locusink`: black, or the field's print color when `\design`'s `\graphs` row says so; picked colors stay. At most 1,500 points a 2D graph and 3,000 a 3D one (every n-th, evenly; data dots are never dropped). A 3D graph is seen from the angle its author left it at, its cloud in three layers by nearness, fainter behind. A heavy graph can be exported as a 300 dpi picture instead (`lib/graphs/image.ts`, off by default): it compiles at once but blurs when zoomed.
- **Compiling.** In the editor each graph is compiled once into its own page (`lib/compiler/figures.ts`, the paper's preamble and `\design`, cropped by the preview package) and the paper includes it (`\includegraphics`, still vector): typing compiles the paper alone, as fast as one with no graphs. A graph that's new or changed is drawn in place with a quarter of its points until the editor is idle, then compiled in full in the background; publishing and `\download` wait for that (it shows greyed, "finishing graphs…"). Points with spectrum go into the PDF in 16 color bands, one plain plot each.
- **Spectrum** (a series' color running through the Solarized accents, left to right across the plot: `SPECTRUM` in `lib/graphs/colors.ts`) is the same in the PDF: the figure defines the stops as its own colormap, everything is colored by its x (`point meta=x`, stretched over the window; log x evenly), a line is a `mesh`, its fill a two-row `surf` shaded across, dots and points `scatter` marks with no rim. Core pgfplots only, no libraries.
- **The panel**, under the graph and what's plotted: `\axes`, `\style`, `\notes`, folded, names only. `\style` holds how the graph is drawn (points or lines, the PDF as figure or picture, glow), then each plotted thing with its own color, spectrum, line, fill and dots.

### The Cover (`\cover`)
A tab after `\graphs`. Off or on; on, it becomes page 1 of the PDF, before the title and abstract. Three layouts: **classic** (a small notice line in the accent color, a rule, the author in small caps, a 40pt title, subtitle, date, a rule, abstract and keywords, then DOI and links in typewriter at the foot, with an optional small round picture at the right), **full-bleed** (an uploaded picture fills the page edge to edge, cut, never stretched; title, subtitle, a short rule and "author, date" sit on a near-black band at the bottom, white unless another color is chosen) and **minimal** (title, author and date, centered, a lot of space).
- **Fields** in three folds: *words* (open), *pictures* and *look*. Title, author and abstract show the paper's own as their placeholder and follow it when left empty; an empty date is `\today`. Colors are "paper's" (the \design text color) or a swatch, the field's color, or any color. The font list is \design's.
- **It's LaTeX in the source.** The panel writes a `titlepage` between `% cover: generated, edit in the \cover panel` and `% cover: end`, right after `\begin{document}`, with its settings as one JSON comment line. A change rewrites only that block; turning it off takes the block out and leaves the source as it was. Pictures go behind the page with `\AddToHookNext{shipout/background}`: one compile, no tikz. The small picture is cut round in the browser.
- **Fonts for a part of the paper** (the cover, a selection) need one preamble block, `% fonts for the cover and selections`, worked out from the `\fontfamily` codes the paper uses. It loads only T1 encoding (not as the default) and names the font packages in a comment, which is enough for the compiler to fetch their files; nothing else is loaded, so the body keeps its face and the \design font never clashes with them.

### Format a Selection
Select text in the source, or in the PDF preview, and a small toolbar floats above it (below when there's no room): **B**, *I*, U, then size, text color (A over a bar of the current color), highlight ("ab" on its color) and font, each opening a small menu like the toolbar's (`% size`, `% text color`…). ⌘B, ⌘I and ⌘U do the first three in the source. Same surface as every menu: `ink`, a hairline `rule`, the menu shadow, square corners; on buttons are filled `accent`, as in the editor's toolbar.
- **It writes ordinary LaTeX** around just that text: `\textbf{}`, `\textit{}`, `\underline{}`, `{\large …}` or `{\fontsize{14}{16.8}\selectfont …}`, `\textcolor[HTML]{…}{…}`, `\colorbox` for one word and soul's `\hl` for more, `{\fontencoding{T1}\fontfamily{…}\selectfont …}`. Packages it needs (xcolor, soul, amsmath) are added once.
- **Again takes it off; a new value replaces.** The toolbar reads the wrappers already around the selection, with or without the wrapper itself selected, lights the ones that are on, and shows the current size, color and font.
- **Math** gets `\boldsymbol`, `\mathit` and `\color`; size, font and highlight say "not in math". **More than one paragraph** (or a heading, a list, an environment) gets a group ending in `\par`, like `{\bfseries …\par}`; underline and highlight say "one paragraph at a time".
- **A highlight sets its words' color** (near black on a light highlight, white on a dark one), so they read on any \design background.
- **Never broken.** A selection that cuts a word, a command or a pair of braces grows to the whole piece. One that can't, or would take in much more, shows `% select whole words` in place of the buttons. A name or label (`\begin{equation}`, `\ref{…}`) shows `% select text, not a name or label`; the cover's block points to `\cover`.
- **From the PDF:** the preview has a text layer, so text can be selected there. SyncTeX finds the line, the words are matched near it (letters and digits only), and the editor selects the same source.

## Parts those pages keep

These were written before the pages were moved and still hold.

### The Locus on /about (`components/about/Grow.tsx`)
One person's own locus, growing, the same scene as `\locus`, smaller: a made-up person's (`components/OwnPlant.tsx`, sample mode, made in the browser, never the database), rebuilt each time the count reaches a new level, so the timelapse passes \sprout, \bloom, \double, \branch, \crown and \ascended, each flaring once (not with reduced motion), its level written under it; nothing is kept in the browser and there's nothing to share. Under it play/pause, a scrubber in papers and a counter ("37 papers"). It grows once, about 10s, when scrolled into view; with reduced motion it starts full and only the scrubber moves it. The plant's code loads when the viewer is near. The world round it is a made-up "some" (`stageFacts`), so the sun rises and the meadow fills in as the count goes up. Labelled "% a locus at 100 papers (sample)"; nothing on /about states real numbers.

### The Calendar (profiles)
`components/WritingCalendar.tsx`: one square per day for the last year, a column per week, `mon`, `wed`, `fri` down the left and month names along the top in Plex Mono 11px `muted`. A square is the text color (`paper`) at five steps of opacity (none at 9%, then 30%, 50%, 75%, full); no green, no hue. It counts papers published, ideas and comments; drafting days (editor sittings, drafts started or changed) count only on your own profile and are never read for anyone else's. Pointing at or moving onto a square names it in the post row's tooltip ("3 papers on mar 14", "no activity on mar 14"). Under it, one line ("12 contributions in the last year") and a less-to-more key; no streaks, no other stats. On phones it scrolls sideways from this week, with the day names held at the left.

### The live line (the editor)
In the editor, a published paper's draft carries a thin `panel` line under the header (`components/LiveBar.tsx`): "this paper is live. your edits stay private until you update the publication.", "view live version", and "update publication" (filled while there are unpublished changes, outlined and off when there are none). The library's "update publication" opens the draft with `?update=1`, and the line updates the paper as soon as the preview has compiled.

### Settings rows
A row saves itself: switches and choices at once, text 1.2s after typing stops (or on Enter or leaving the field), then a small white dot and "saved" for a moment. On lg the list of sections stays put on the left (the one in view marked by a rule); on phones it's a select under the site bar.

### Contents and Lists
`\tableofcontents`: title, a dotted leader, the section's command. Lists of features are LaTeX description lists — command in the left column (11rem), text beside it, a `rule` between rows — never a grid of identical cards.

### Inputs
A bare 1px `rule` box, transparent, `paper` text at 16px, `muted` placeholder, 10px 12px (12px 16px on sign-in). Focus turns the border `accent`; no glow, no fill. On phones, every field is at least 16px so iOS doesn't zoom.

## Do's and Don'ts

### Do:
- build a page from an eyebrow, a headline, one short paragraph and hairlines;
- use field color only as dots, the meta line, and one gradient word a page;
- draw every chart and illustration with the dot kit, inside a `<DotFrame>`;
- keep everything in the cloud reachable as an ordinary link too;
- keep copy to one line: an empty state is one `% comment` and one arrow link;
- check both themes; they are the same system and both ship.

### Don't:
- no cards, no shadows, no rounded corners (dots and avatars are round; nothing else is), no gradients behind content, no icons in circles;
- no bar charts, area fills or chart-library defaults;
- no second WebGL canvas on a page, and no second point engine;
- no color that isn't a field's, a vote's, an error's or the badge's;
- a status is a shape and a word, never a hue: no green for saved, published, compiles or proved (a white dot, a filled or empty mark);
- no picture on a quiet page (settings, sign-in, the legal pages, 404, errors), and no dot that stands for nothing: a dot is a real thing, or its caption says how many it stands for;
- no list or picture that reads every row to draw itself: a count is asked for, a page of rows is shown, and the page says "n of N";
- no text dimmer than **muted**; **faint** is for marks;
- no invented papers, counts or activity on a real page. Made-up data lives behind `?demo=N` in development and on /about, labelled "(sample)";
- no pdf, source or replay buttons on Discover's rows; no net vote score; no "you are here"; no small flowers;
- don't restyle mathematics, and don't touch the editor's blueprint ground or its layout: only its tokens follow this system.
