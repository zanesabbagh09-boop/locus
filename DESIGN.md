---
name: locus
description: Write, publish, and discover mathematical and academic work.
colors:
  ink: "#000000"
  panel: "#121212"
  ground-read: "#0e0e0e"
  paper: "#e6e6e6"
  head: "#ffffff"
  accent: "#ffffff"
  soft: "#b3b3b3"
  muted: "#8f8f8f"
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
    fontFamily: "Alte Haas Grotesk, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(48px, 9vw, 168px)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  statement:
    fontFamily: "Alte Haas Grotesk, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(44px, 8vw, 152px)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  head:
    fontFamily: "Alte Haas Grotesk, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(38px, 1.4rem + 3.1vw, 66px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Alte Haas Grotesk, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(24px, 1.1rem + 0.8vw, 30px)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Alte Haas Grotesk, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(16px, 0.95rem + 0.1vw, 17px)"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Alte Haas Grotesk, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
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
  link:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    height: "40px"
  dot-frame:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.none}"
---

# Design System: locus

**TASTE.md wins.** Where this file and TASTE.md disagree, this file is out of date: fix it.

## Overview

**The rules, in one place** (from his own calls; TASTE.md has the dates):
1. One column, one thing to look at, one obvious next step.
2. Big titles. Space between things, not lines. No boxes, frames, shadows or rounded corners.
3. Alte Haas for words. Mono only for a `\command`, a `% comment` and a graph's own labels: a button that says "use this" is not mono.
4. Nothing smaller than 14px (13 only for names over a dot cloud, code on a phone, cards and embeds). 40px to press, 44 on a phone.
5. Nothing explained. No line under a title, no hint beside an option unless something surprising happens. Nothing said twice.
6. Whatever is rarer is folded (`.calm-fold`) or under "more". A wall of zeros isn't shown.
7. One look for the words that switch a list (`.calm-tab`: the chosen one is bold). A field that's chosen takes its color and a thin underline (`.locus-filter`).
8. Empty is one lowercase line, six words at most, and one way on.
9. A row or table that runs off its edge fades there (`.locus-filter[data-more]`, `.locus-more`).
10. Field color is the only color, votes, errors and the badge aside.

**The field.** A page is black with near-white type and white headlines, or pure white with black type, and is built from three things: a heavy tight headline, one short paragraph, and 1px hairlines. Everything that would be a chart, an illustration or a decoration is made of dots and thin lines. The only color anywhere is a field's color. There is a lot of empty space, and nothing moves except a slow cloud.

What makes it locus and not the look it borrows from: the voice is lowercase; every action is a `\command` and every aside a `% comment`, in the mono face; the mark is the rose r = cos 5θ; mathematics is always Computer Modern, typeset by KaTeX; and the cloud on a page is never an ornament: each bright dot in it is a real paper, in its field's color.

Two themes, night (the default) and day. They are the same system with the two grounds exchanged, and both are finished.

## Colors

### Ground and text
- **ink** `#000` night, `#fff` day: the page. The only other page background is the next one.
- **ground-read** (`--ground-read`) `#0e0e0e`, night only: where you read for long, which is a paper's page, a statement's card and the editor. `.locus-read` on a page's `<main>` puts it there. The bar, the footer, `\tree`, `\present` and anything drawn in dots or points (a frame, a graph) stay on `#000`. Where black meets it there is always a hairline: the bar has its own from the start on these pages, not only once scrolled.
- **paper** `#e6e6e6` night, `#000` day: text.
- **head** `#fff` / `#000`: the four headline classes. Solid buttons, the logo and dots are full white too (**accent**, and `bg-paper`).
- **soft** `#b3b3b3` / `#383838`: paragraphs. 78% of the text color.
- **muted** `#8f8f8f` / `#616161`: meta lines, labels. 62% of it, the dimmest text there is.
- **faint** `#616161` / `#9e9e9e`: marks only (a dotted row line, an empty ring). Never text.
- **rule** `#242424` / `#dbdbdb` (14%): hairlines. **rule-strong** `#5a5a5a` / `#a5a5a5`: a frame's border.
- **panel** `#121212` / `#ededed`: a hover fill on a menu row, the editor's surfaces. Not a card.
- On ground-read, panel is `#181818` and rule `#2c2c2c`, so they still show as a step up from the page.

Text is at least 4.5:1 on its ground, always. As it is now:

| night | on `#000` | on `#0e0e0e` | | day | on `#fff` |
|---|---|---|---|---|---|
| head `#fff` | 21:1 | 19.3:1 | | head `#000` | 21:1 |
| paper `#e6e6e6` | 16.8:1 | 15.5:1 | | paper `#000` | 21:1 |
| soft `#b3b3b3` | 10:1 | 9.2:1 | | soft `#383838` | 11.7:1 |
| muted `#8f8f8f` | 6.5:1 | 6:1 | | muted `#616161` | 6.2:1 |

### Field color: the only color
The eight fields, in the legend's order: mathematics, physics, computer science, economics, biology, psychology, philosophy, other. Each has a mark color (dots, points) and a text color (the same hue, its lightness moved until it passes 4.5:1 on that theme's ground): `--field-<slug>-mark` and `--field-<slug>`; in code `fieldMark()`, `fieldColor()`, `fieldHex()` (lib/fields.ts). Someone's own field colors (settings) replace them everywhere.

On ground-read a field's text is 6% whiter (`color-mix`, in `.locus-read`): four of the eight would fall under 4.5:1 without it, and 6% is the least that holds for any color someone may pick. Its dots don't change. Text there: mathematics 5.7, physics 4.9, computer science 6.6, economics 4.7, biology 6.5, psychology 4.7, philosophy 4.7, other 6.5.

Field color appears in three places only:
1. **dots**: the cloud, a glyph, a timeline, a filter's dot, the footer's squares;
2. **the meta line** of a thing in that field, and its author's name;
3. **one gradient word a page**, at most: `.locus-gradient`, the eight field text colors left to right in legend order.

### The exceptions, all functional
- **votes**: one mark everywhere, Discover's: the grey triangle and its upvotes (`VoteTally` where it can't be pressed). It turns green (`--vote-up`) once it's yours. Downvotes are pressed under "more" and counted on the writer's `\dashboard` only.
- **error** text, and the bell's red **badge**.
- an author's own **figure** keeps the colors its author gave its series. A graph has no background color and no grid in any theme (the blueprint sheet is gone).
- the editor's **blueprint** ground (below).

## Typography

- **Display and body: Alte Haas Grotesk** (Yann Le Coroller, freeware; its text file sits beside it in `app/fonts/`). `--font-ui` in app/globals.css, loaded in app/layout.tsx. It has two weights, 400 and 700, and no italic (the browser slants it): 500 is drawn as 400, 600 as 700. Letters it hasn't got (č, ő, Greek) fall to Arial fitted to its size. Fira Sans is still loaded for the cover posters set in it, only when one is drawn. The wordmark "locus" in the bar is the same face in bold, as /about's headline and the footer set it.
- **Mono: IBM Plex Mono.** `\commands`, buttons and code. Dates, names, counts and labels are in the UI face: mono is for what you could type.
- **Mathematics and the paper itself: Computer Modern** (CMU Serif), via KaTeX and the PDF. Never restyled.

### Scale (all `clamp()`, classes in app/globals.css)
| class | size | use |
|---|---|---|
| `.locus-hero` | 9vw, 48–168px, line-height 0.95 | one a page: three stacked lines over the cloud. Never taller than its hero can hold (see Layout) |
| `.locus-statement` | 8vw, 44–152px, 0.95 | one sentence filling the screen |
| `--title` (`h1.locus-head`, `.calm-h1`) | 38–66px, 1.04 | every page's own title, one size |
| `.locus-head` | 35–58px, 1.04 | a section's headline on /about |
| `.locus-title` | 24–30px, 1.15 | a row's title: a paper, a link in a contents index |
| `.locus-copy` | 16–17px, 1.45, max 60ch (`.locus-narrow`: 45ch) | paragraphs |
| `.locus-eyebrow` | 14px, lowercase | a list's label, a picture's caption, a count. **Never over a heading**, never in capitals (the class keeps its old name) |
| `.locus-meta` | 14px, tabular numbers | dates, names, counts |
| `.calm-h1` | `--title` | the title on Discover, a paper, a field, a profile |
| `.calm-title` / `.calm-row-title` | 25–31px / 20–23px | a row's title in the feed / in any other list |
| `.calm-sum` / `.calm-small` | 16.5px soft / 14px muted | one line of summary / who, when, how many |

Headlines are 700 with -0.035em tracking. A `\command` set at title size (`.locus-title.locus-command`) is mono 500.

Math inside a headline class (`.locus-title`, `.locus-head`) is set at the headline's own size, not KaTeX's 1.21em, so a line with math keeps its line height. Headline classes break a long unbroken word instead of running off the column.

## The column (every page)

One centered column, one thing to look at. The writer comes first, then a heavy title, one line of summary, and one row of small grey actions. Space separates things; a hairline is for the filter line and for rows that open.

- **`.calm-page`** on a page's `<main>` narrows its `.locus-wrap` to `--column` (49rem, the same as Discover) and makes its grids one column. **`.calm-wide`** (60rem): pictures or numbers (templates, dashboard, tree). **`.calm-form`** (28rem): one form (sign-in). /about, the editor and what's switched off keep their own widths.
- **`<ListRow>`** (`components/calm/ListRow.tsx`): one post in any list that isn't the feed (search, a profile, a field, read later). The feed's own rows are `CalmRow`, the same order one size larger.
- **`<ListBar>`** with **`<Pick>`**: one line of filters over a list. Words on the left choose what's listed, drop-downs on the right narrow it. Never a second row of filters.
- **`.calm-acts` / `.calm-act`**: the grey action row. What's rarer is under "more" (`PostMenu`).
- **`.calm-fold`**: a row that opens. Pictures, numbers and small facts about a thing go under it, closed, after the thing itself.
- Where a rule further down gives a page hairline rows, side columns or mono meta lines, this section wins.

## Layout

- **The top bar** (`components/SiteHeader.tsx`, `.locus-bar`), on every page but the editor: fixed, 64px, transparent until the page has scrolled 80px, then the ground and a hairline (from the start on a page with no cloud or rose behind it). Left: the rose and "locus"; the word folds away after 80px and the rose stays. Beside them `\search{}` (`BarSearch`), on every page: results come under it as you type (`BarResults`: typeset titles, field dots, the matched line); on a phone it is an icon that opens over the bar. Right: `\discover`, `\later` and `\write` as small mono links, white at night and black by day, never grey (their rooms in a menu under each, opened by hover or focus), `\create` as the one outlined button, the bell and the theme toggle as solid squares, the avatar. On a phone the links collapse into `\menu`. Its height never changes, so nothing shifts on scroll. A page with a cloud hero passes `over` and sits under the bar; every other page gets a 64px spacer.
- **The column**: `.locus-wrap`, 1160px with 24px sides. `.locus-grid`: 12 columns, 24px gutters.
- **Sections**: `.locus-section`, 136px above and below on a desktop, 72px on a phone. `.locus-hair`: a hairline above.
- **A cloud hero** (`.locus-cloud`): full-bleed, 72vh (Discover: 44vh signed in, so the first row is in view on a laptop; 50vh on a phone). The cloud fades into the ground at its bottom edge. The headline sits bottom left in the column, 9vw (15vw on a phone), capped by the hero's height and by the screen's width so three lines always fit.
- **A paper's color, carried on**: a paper opens under a 4px line of its color, lists its section titles in it (`.paper-inside`, each goes to its place), and its later headings stand on a short line of it; rows in search and on profiles sit under one (`ListRow lined`). The top bar itself stays small and white.
- **The footer** (`components/SiteFooter.tsx`): one row. The eight field squares on the left, the rose and wordmark in the middle, `\links` at 16px on the right, a 4px line in a color of its own under the one you point at.

## Controls: three kinds

1. **Outlined**: `.locus-control`. 1px edge, square, in the site's face, 40px tall. One that is a `\command` adds `font-mono`.
2. **Solid**: `.locus-control.locus-primary`, and the bar's `.locus-square`. The ground and text exchanged.
3. **Link**: `.locus-link`. Words, thinly underlined, fully when pointed at. **No arrow.** A whole row that's a link is `.locus-link-row`: its title is underlined when the row is pointed at. At title size a link closes a section.

Between words: a comma, a colon or a line of its own. Never " · ".

Words that switch a list are `.calm-tab` on a hairline, the chosen one bold. A row of fields or styles is `.locus-filter`, the chosen one in full color with a 1px line under it. On Discover a chosen field, word and line, is in its own text color; "all" is white. All nine fit on one line down to about 910px; narrower, the row scrolls sideways and its right edge fades while there's more (`components/FilterRow.tsx`). Every control is at least 40px tall and shows a 2px focus ring for the keyboard, never after a click (a bare title in a clipped strip shows its focus as a 2px underline instead); `\search{…}` shows it round the whole command. The first Tab stops of a page are its skip links (`SiteHeader`'s `skips`).

Small `\words` that act (`\share`, `\tree`) are a line at least 24px tall to tap, even in a corner. A link inside running prose is exempt; so is a dot in a chart (every chart has a list of the same things). A hint over an action (`.locus-tip`) is centered over it, except for the first action in a row, where it starts at the action's left edge so it can't leave the screen. At 375px nothing is wider than the screen except inside a scroller (a filter row, an equation, the calendar); `npm run test:e2e` checks every page for it.

Every page has one h1 (a page whose title is a word in its bar, like the editor, has a screen-reader-only one). Contrast is checked with axe on every page, night and day, at 1440 and 390: text on the theorem card's white paper uses its own darker greys and the field's day color (`dayText`), never the night tokens.

Keys (`components/Shortcuts.tsx`): `?` shows them on a hairline sheet; `/` search; `j` `k` step through papers and ideas (through its pages, on a paper), `↵` opens one, `l` keeps it for later, `b` builds on it; `s` is `\spark`; `u` undoes; `g d`, `g l`, `g w` the three places in the bar; `c` a new document; `\` or ⌘K the command line; Esc closes. A new action gets its key on this sheet. None fires while typing (a text box, the LaTeX editor, the command line), with a modifier, or in /embed.

## Motion

- Nothing fades or slides in as you scroll. It's there.
- A cloud drifts slowly and leans toward the pointer.
- Nothing else moves by itself, and nothing bounces.
- `prefers-reduced-motion`: everything is static; a cloud draws one still frame, takes a new view at once instead of gliding to it, and does not stir under the pointer.

## The dot kit (`components/dots/`, shown whole at `/dev/kit` in development)

Every graph, illustration and decoration on the site is one of these. No bar charts, no area fills, no chart library.

- **`<Field>`**: the big point cloud. Each real thing is one bright dot in its field's color; a faint dust around them gives the cloud its body, so it looks full however few things there are. The dust is nothing: it has no name and can't be pointed at. Two arrangements of the same points: by time (a stream for each field, oldest left) and ranked (a cluster for each field, the best received in the middle, bigger and brighter). Choosing a field dims the others and brings it to the middle. A few dots are named unasked at the end of a 1px leader line; pointing at any dot names it; pressing it opens it. Drawn by `components/dots/Cloud.tsx` with one kind of point, a point of light (`lib/locus/gl.ts`; the model is `lib/dots/fieldModel.ts`): one WebGL canvas a page at most, paused off screen, 26k dust points (13k on a phone). It is always an extra: everything in it is also an ordinary link on the page. With few things the real dots are drawn larger (12 or fewer: 1.45×) and every one of up to eight is named; a thing with no title of its own is never called out. Cluster names in "top" are full-strength text on the ground, in the text version of the field's color.
- **`<DotFrame>`**: the space round a picture, with a small caption at its top left and no box; under it, when given, one big word and one line. Wraps any of the others.
- **`<DotGlyph>`**: one paper's fingerprint. A row for each section in reading order; in it one mark for each statement, equation, figure and citation, read from the paper's LaTeX (`lib/dots/glyph.ts`), so it is the same every time. The kinds differ by shape and tone inside the paper's one field color: a statement is a large dot in the field color, an equation a smaller dot in the text color, a figure a ring, a citation a speck. `<GlyphKey>` is its legend.
- **`<DotTimeline>`**: rows are categories, x is time, one dot for each thing. Two drawings, not one scaled: a wide one with the row names in a left gutter, and from 640px down a narrow one with each name above its line, so its words stay readable. A dot with a link opens it on a press; the dots are not Tab stops (the same things are always links in a list nearby).
- **`<DotCount>`**: a number as that many dots (10 upvotes, 10 dots); a numeral past 60.
- **`<DotSpark>`**: a small trend drawn in dots.
- **`<ArcList>`**: a dated list whose related entries are joined by arcs down its left edge.
- **`<Statement>`** (`components/Statement.tsx`): one sentence with its hairline row.
- **`<DotPath>`**: an order as a path: one dot a step, left to right, joined by a thin line. A step whose field is known wears its color; one that isn't is a ring; past the steps drawn, the rest is a number ("+12"). A journal's run of issues is one (the open issue is the ring).
- **`<DotShelf>`**: your documents as books on a shelf: a narrow spine each, its marks read from the document's own LaTeX, on a hairline. Published is filled, a draft is rings.
- **`<DotRose>`** (only in `/dev/kit` now: Zane took it off /about on dec 27) (`lib/dots/roseModel.ts`): the mark as a dense cloud of light, drawn as Discover's cloud is (`Cloud.tsx`: the same core, glow, fuzz, dust and haze): 240 bright points in the eight field colors and ~16,000 fine ones filling the petals, drifting and leaning toward the pointer. Three rule tabs (r = 1, r = cos 5θ, r = |cos 4θ|; cos 5θ first): a tab sends every point to where the new rule puts it. Reduced motion: a still frame. A phone: half the points. /about's hero and its one live canvas.
- `<DotCount ring>` draws the count as rings (drafts, things not yet done). Zero is one empty ring. Past its `max` a count is a numeral, and past 10,000 a short one (`shortCount`, `lib/count.ts`: "31k").

Some pictures are made on their page from plain `<span>`s and SVG, in the kit's manner, because they belong to one page: **day columns** (a column a day, a dot a thing: notifications' four weeks, the gazette's week), **the wall** (`/problems`: a mark a problem, a ring open, a dot settled), **a run of issues** (`/j/<slug>`), **the dot funnel** (the dashboard: four rows of forty places). The rule for all of them: a dot is a real thing, or says how many it stands for ("a dot every 1,342").

## Discover (`app/page.tsx`, `components/calm/CalmDiscover.tsx`, `components/Feed.tsx`)

- **A low band of the cloud** (196–224px) with the headline and a solid `\create` in it. The headline is never untrue: "new papers today" only when the newest row is from today (else "this week", "lately"); "top in physics"; "nothing in economics".
- **One line under the cloud**: the order (newest, top, following) on the left, and on the right the fields as words in their colors; the one picked is underlined, one with nothing in it is grey. The headline's field is in its color. The cloud and the list always show the same set. Both live in the address (`?sort=top&field=physics`), which is what's believed.
- **Dates** (`components/When.tsx`), the same beside every paper, idea and comment on the site: "just now", "5m ago", "2h ago" for a day, then "dec 12", and "dec 12, 2025" in another year; in the reader's own time, with the full date and time on hover. The server's page has the whole date in UTC until the browser puts its own in. The record stays in UTC, the same for everyone: a citation, a share picture, an embed, the feeds.
- **The posts are a newspaper's front page** (`components/calm/Front.tsx`): the lead with a huge title and its drawing, two stories beside it, then rows of three; on a phone, one under another. Each is under a 4px line in its fields' color: photo, name, date and field; the title; its drawing; five lines of its abstract; its section titles in the field's color between hairlines (five on the lead, three on the rest, never "Introduction" or "Conclusion"); "keep reading, 6 min" in bold (`Teaser.tsx`, from `/api/opening/<id>`: the writer's own words only); upvote, comments, save and "more". The drawing (`Tile.tsx`) is its own figure, equation or shape, in the field's color. Nothing is filled in or boxed. No day headings.
- **The first row is a paper** even when an idea is newer, and it's the lead.
- **Pointing** at a row lights its dot and leader line in the cloud; pointing at a dot lights its row's hairline.
- **Between rows**: after the lead and its two, questions nobody has answered (each in its field's color, under a hairline), `\spark` and the last time somebody built on somebody else's work; after the first row of three, the fortnight in dots when five papers fall in it. A row's own chain opens from "2 works built on this".
- **The end**: one line, a link and `\create`.
- **States**: loading is the rose drawing in the hero, with bare hairlines where rows will be; an empty filter is one line, `% nothing in physics yet`, and `\create`; a failed load is "couldn't / load / the feed", one line and `\retry`. Each of these lines is a `role="status"`.
- **Keys.** The first two Tab stops are "skip to the feed" and "skip past the feed" (which draws the whole feed first, so the end stays where it lands). Every paper is a link in the list; the cloud is never the only way to one.

## Previews (`lib/tex/draw.ts`, `components/TexPreview.tsx`)

Math in any preview is drawn by KaTeX from the paper's own source, never from stripped text: feed rows, search, profiles, the library, the embed card. A preview is the abstract, or an excerpt cut from the source on the server (`/api/excerpt/<id>`, `lib/publications/excerpts.ts`); a stored excerpt with math in it is not trusted, and no row is rewritten. Where KaTeX's HTML can't go (share images, emails, descriptions, a notification's quote) the same source becomes characters (`lib/tex/plain.ts`): `$1.01^{365} \approx 37.8$` is "1.01³⁶⁵ ≈ 37.8". `scripts/test-preview.ts` holds the cases.

## Scale: 0, 7 and 100,000

Every list and picture is made to look right empty, small and enormous.

- **A count is asked for, not counted from rows.** Totals come from head requests (`count: "exact", head: true`); a page loads one capped page of rows.
- **A page of rows, then more.** Under a list: `12 more` and `% 12 of 1,204`. When the page knows only the newest rows it says so ("% 60 of 100,000: the newest"), and a number that would need every row (a field's share, "since") is left out instead of guessed.
- **A mark stands for many past a cap,** and the caption says how many. A count past its cap is a numeral.
- **Empty is one `%` line and one link.** No picture of nothing, no row of zeros.
- **`?demo=N`** (development only; `lib/dots/useDemo.ts`, makers in `lib/dots/demo.ts`) fills a page with N made-up things: the counts, and only a first page of rows. The label says "(sample)", sample rows are not links, and the makers are loaded behind a literal `process.env.NODE_ENV !== "production"` test so a production build has none of it. Checked at 0, 7 and 100,000.

## The pages

Every page has the same shell: `<SiteHeader>` outside `<main>` (in a fragment), `.locus-wrap`, a heavy lowercase title ending in a period (`.locus-head`, or `.locus-hero` once) with nothing over it (a page inside another has the link back up there), any count or date as a `%` line under it, then hairlines. One signature picture a page, made from that page's real data; at most one `<Field>` canvas; every dot is also an ordinary link in a list on the same page.

- **The paper** (`/p/<slug>`, `components/calm/CalmPaper.tsx`): opens like an article: a big title, the summary, the byline with follow, the grey actions, then the paper. One small bar in the corner has the page number and "view". Under it `\buildon`, the discussion, "about this paper" (contents, map, citing, citations, versions, cards, source…, each a row that opens), then "read next".
- **/about**: "a place to publish your ideas." beside three columns of papers drifting up and down (`Wall`: press one to open it), then one idea followed through: written (`CompileDemo`, the Basel paper typeset as it's typed, what it's doing said large over it), restyled by hand (`DesignDemo`), published (`PublishDemo`: type an idea, press `\publish`, and it tops a small sample of Discover), built on (`BuildDemo`: a dot jumps down the list, `ArcList`'s `walk`). Then the templates, to leaf through and start from (`TemplatesDemo`: "it doesn't have to be a paper."). The tools come last (`Prompt`: type a command, it's made), then questions and the closing line. Discover's dots faint down both sides (`SideDots.tsx`).
- **A profile** (`/u/<id>`): name and photo, where they work, bio, fields, follow; copy link, feed, mute and block under "more". Papers, ideas, upvoted, followers and following are one list. Then rows that open: their year with the calendar, the small facts, who they build on; then honors.
- **Drop-downs** (`components/Pick.tsx`) are the site's own, never the computer's: `Pick` takes one (a list's filter, its order), `Fields` takes several. A field has its square of color to the left of its name; a chosen row is tinted with its color and ticked. Arrows, Escape and Tab work as in any menu (`useMenu`).
- **A paper in several fields**: `\field` takes as many as you like. In the editor and the library its colors run into each other, in the order picked (`documentPaint`: `--ombre`); a single dot or glyph elsewhere takes the first. All are named on its row and it's found under each (`fieldsOf`, lib/fields.ts). Published, the rest are kept in `design.fields` (JSON), so no SQL was needed (`inField`, lib/publications/index.ts).
- **The library** (`/library`): the page of color. Your newest 24 documents stand on a shelf as spines (`components/library/Spines.tsx`) in their field's color: solid once published, an outline while a draft, taller the longer it is, and a dashed place at the end for a new one. "Where you left off" is a full band of its field's color. Under it the fields you write in, down the left: press one and it fills with its color, the other spines fade, and the list keeps only its documents. A document with no field yet has one of the eight colors, picked by its id (`documentColor`, lib/fields.ts). Its title is `--big`, the one size Discover, the library, /about, \settings, \later and notifications open with (`.locus-big`); every other page's is `--title`. Type on a color is `ink`. A status is also words and a shape (`components/StatusMark.tsx`). The arXiv box opens from its button.
- **The dashboard** (`/dashboard`, `/dashboard/<slug>`): numbers on hairlines, each with a `<DotSpark>`; "what they did" as dot counts; the funnel as four rows of dots; the day chart in points with round axis ticks; papers fifty at a time. No bars.
- **A field** (`/f/<field>`): the cloud's band under its name, a sentence, the counts in words, then one list at a time (newest by month, most upvoted, most cited, ideas, people), kept in the address (`?show=`, `?month=`). The other fields are at the foot.
- **Search** (`/search`): one filter line (kind, field, order), with dates, author, figures and code behind "filters". All of it lives in the address. A word nothing has is read as the nearest one that something does, and the page says so.
- **The welcome** (`/welcome`, once, after signing up): fields, three writers to follow, a first paper from a starter. One step a screen, each can be skipped.
- **Read later** (`/later`): the bookmark on every paper and idea (`<ReadLater>`, `\readlater` on hover) fills while it's kept; the button doesn't invert. The list is newest saved first, with the fields as colored words over it; one you've opened since saving it is all grey, its field's dot too, with "mark unread". Signed in it's the `saves` table, signed out this browser.
- **Toast** (`say()`, `lib/say.ts`): one mono `%` line in a thin box at the bottom of the window, with at most one link ("\later", "undo"). It leaves after four seconds, but not while it's pointed at. A failure has the error color on its edge.
- **Templates**: the first page of each, as it's typeset, its name, what it's good for, "use this".
- **Notifications**: one filter line of kinds, then rows twenty at a time. The last four weeks as day columns open from a row at the foot.
- **Journals** (`/journals`, `/j/<slug>`), **problems**, **seminars**, **the gazette**: switched off in `lib/features.ts`, and moved all the same. A journal is its run of issues; the problems page opens on the wall; seminars on a two-week dot timeline, a row a field; the gazette on its week as day columns (a dot a paper, a ring an idea).
- **Legal pages** (`components/LegalPage.tsx`: privacy, terms, copyright, licenses): the title, the date, "in short", four to six plain sentences, the contents, then the full text in sections, not numbered. It never says more than the text under it. One look for all four.
- **Share pictures** (`lib/og/card.tsx`): black, the title in Alte Haas Grotesk 700, one dot in the field's color, the rose and "locus" at the foot. The site's own is its first line and the rose in dots. A theorem keeps Computer Modern. No bar down the side.
- **`\later`** is its titles (`Entry`, app/later): huge, each in its fields' colors (`--ombre` across the letters), grey once it's been read, a hairline between. **Notifications** open with how many of each kind, huge and in its color, to press; what happened is said in that color in the row, with no icon. Both filter with `<ColorTabs>` (`components/ColorTabs.tsx`): words in their color, a thick line under the chosen one. No squares and no left column here: that's the library's and \settings'. Search, field pages, profiles and papers keep the one column.
- **Settings** (`/settings`) is laid out as the library is: `<SideList>` (`components/SideList.tsx`, the same one) with the sections down the left, each in one of the eight colors, the danger zone red; the one picked beside it, its name over a line in its color. What's on in it (a switch, a choice) is filled with that color (`.locus-toned`), a field with its own. `/settings#privacy` opens that one.
- **Quiet pages** (sign-in, 404, the error page, the waiting line on `/create`): type, hairlines and space only. No picture.
- **The editor** (`/documents/<id>`): a tool. Its layout and blueprint ground are its own; only tokens and chrome follow the system (the rose and wordmark, hairline menus without shadows, white status dots, a hairline round a page in the preview). It wears one color, its document's own (`documentColor`, the same as its spine in the library), as `--tone`: the line under the header, the square by the title, the open tab filled, the section you're in tinted. Nothing else is colored: \compile and \insert stay black and white. The title and the sections are in the UI face. Syntax colors keep their hues; at night they sit on ground-read, each at least 4.5:1.

- **A paper's idea tree** (`/p/<slug>/tree`, `\tree`): a row a generation, oldest at the top, a dot a relative in its field's color (a paper full, an idea a ring), 1px lines from the older to the newer, ideas on ideas and the questions a paper answers included, the paper ringed in the middle; then everyone in it, oldest first, as an `<ArcList>` joined by the same lines. A paper with no relatives has no picture.
- **A card** (`/p/<slug>/card/<n>`): the statement's label as the title, the card on its desk as the picture, outlined controls with "read the proof" solid, the paper's other statements as a filter row.
- **`/publish`**: the idea's box first, with the math keys and the fields under it and the Discover preview once you've written something; then your drafts.

Every page is on the system. (`/p/<slug>/source` is the raw .tex, not a page.)

## There is no `\locus` page

"locus" is the site's name and nothing else. The page called `\locus` (a picture of everything someone had written) was drawn many ways and deleted on 26 dec 2026, with its levels and its share pictures. Don't add it back. Its addresses still answer: `/locus`, whatever is after the `?`, and `/garden` open your own profile, or Discover signed out (`lib/supabase/proxy.ts`).

## Drafts are private, the rule

A draft is seen by its writer, on their own pages (`\write`, `/publish`, the editor, the bar's `\write` menu), and nowhere else. The database gives a draft to its owner only (`npm run test:db` tries to get past that), and no page anyone else can open asks for one: `npm run test:privacy` runs the built site against a made-up database that hands a draft to whoever asks, and looks for it everywhere anyone else could see it.

## What carries over unchanged

These were here before the field system and still hold. Where one names an old token (an older font, a sidebar), the token above wins.

### Blueprint Box (signature)
Kept only for referee reports (`components/RefereeReports.tsx`); every page uses hairlines instead. A box drawn "the same way" (`.locus-box`): a 1px `rule-strong` outline, with two 16px corner marks (3px, top-left and bottom-right) in the field's hue. Hover tints the border and a 7% wash in that hue. Dashed means an open problem.

### Words on the Page
Fewer words. One empty-state line per section, six words at most ("% none yet", "nothing saved yet."). No sentence explaining a feature the reader is looking at; if it's truly needed, an ⓘ (`components/InfoTip.tsx`: the post row's tooltip, ink on paper, Plex Mono 13px, wrapped to 260px; hover, keyboard focus or a tap). Never two lines that say the same thing. A section that's empty and that this reader can't act on isn't shown (the author sees no `\referee` until someone referees). Character counters (`components/CharCount.tsx`) appear only past 80% of the limit. Lowercase, `%` comments, no lists of three, no filler.

### Disclosures
`details` toggles with a `›` that turns 90° when open; "read more" opens an indented column with a `rule` on its left edge.

### Stamps
An ink stamp on a document: the problem status, the referee verdict, and the problem tag in the feed. Uppercase IBM Plex Mono at 13px with wide letter-spacing (0.2–0.26em), a 1–2px border in the status color, rotated 1–2°. Status colors are the `hue-*` tokens (deeper by day, through `hueVar()`): green for proved or accept, yellow for open or minor revision, orange for major revision, red for refuted or reject. The word always says the status, so the color never has to. On `/problems` the stamp carries no hue: an outline when open, filled when settled (a status is a shape and a word, not a color).

### Print Mastheads
Where a page is set as a printed journal (the gazette's section rules and dateline, a journal's masthead, a theorem card's header), labels are uppercase IBM Plex Mono at 13px, letter-spaced 0.18–0.3em, in `muted` or `faint`, often between hairline rules. The gazette and a journal's own page no longer use one: they have the heavy title, like every page. A theorem card still does.

### The Mark

The locus mark is the rose curve **r = cos 5θ**: five petals drawn as one closed stroke, round-joined, unfilled, around a filled centre dot. It is a locus in the literal sense, every point that satisfies the rule. It is always one color, `currentColor`, which is `accent` wherever it signs the site, so it follows day and night by itself.

- **Geometry** (`lib/locusMark.ts`, the one generator everything draws from): a -1.1…1.1 viewBox; θ from 0 to π in 400 steps, in order (an odd rose traces every petal once in half a turn, and the path travels petal to petal the way a polar plot draws it); point = (cos 5θ·cos θ, −cos 5θ·sin θ), y flipped for the screen.
- **Two weights** (in the box's units, 2.2 across). Large: stroke 0.07, centre dot radius 0.11. Small, for anything under 40px (the favicon, tabs, the sidebar, the inline loader): stroke 0.154, dot radius 0.176, so the petals still read at 16px. `<LocusMark size={…} />` picks the weight from its size; share images pick it from the size they are usually seen at.
- **Where it lives:** the sidebar and phone header (with the wordmark), the loader (below), the gazette's masthead and email, the share images, the favicon (`app/icon.svg` black or white by the browser's scheme; `favicon.ico` 16/32/48 white on black) and the iPhone home-screen icon (white on black).
- **Don't** redraw it by hand, outline it twice, fill the petals, color it by field, or put it in a box. Never stand any other shape in for it.

**The Loader** (`components/Rose.tsx`, `.locus-rose` in globals.css). Every loading state is the mark drawing itself: the same path with `pathLength="1"`, `stroke-dashoffset` 1 → 0 (it draws, petal to petal) then 0 → −1 (it erases from the start, the tail chasing), 1.2s each way, ease-in-out, looping. A dot rides the moving end on the same path (`offset-path`), like a pen tracing a polar plot. `currentColor`, so it works in day, night and inside a filled button. It shows only after 300ms, so a quick load never flashes; with reduced motion it's the still mark, slowly pulsing. `role="status"`, "loading" (or silent when words beside it say what's happening).
- **page** (48px, centered): a page or section loading. With words, it's `<Waiting>`: the rose over a `%` line ("% fetching the lists…").
- **Nothing jumps.** While a page streams, its empty fallback is a screen tall, so the footer waits below the fold. A part that loads after the page keeps the box it will have (a 3D graph). Words that arrive late on a phone take a line reserved for them (a paper's number and page count). The editor stays invisible until Monaco's text has settled.
- **States, everywhere.** Loading is the rose (`<Waiting>` with a `%` line). Empty is one lowercase `%` line and at most one link. A read that failed is `<LoadError>`: one `%` line on a hairline in the error color, and `\retry` (never a box). A page that broke while drawing is `app/error.tsx`: the bar stays, "something broke.", `\retry`.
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

**The No Net Score Rule.** Upvotes and downvotes are always shown apart, never as one number (not in the row, the lead badge, profile cards or a field page). Orders that rank (top, most upvoted) still use the score; only what's shown changed. Cite isn't quotation marks: in the mono face they read as "55".

Cite and build on are for papers only. A small tooltip (Plex Mono 13px, `ink` on `paper`) names the action above it, the same words as its `aria-label` (the votes add their count: "upvote, 12"). You can't vote on your own work: both votes show at full color with their counts, but don't press ("not on your own work"). Signed out, the stateful ones lead to sign in. Where votes can't be cast (a profile's cards) they show as a tally: ▲ n in green, ▼ m in red.

**The ⋯ menu.** What you'd rarely do to a post isn't in its row: report (someone else's) and delete (your own idea) live in the ⋯ at the post's top right (`components/PostMenu.tsx`), on Discover entries, ideas and the paper page. It opens a small hairline list; report asks for an optional reason there; delete asks once more.

**Words.** The action is "upvote" everywhere a reader sees it ("1 upvote", "best of the month, 4 upvotes", "most upvoted", notifications, the gazette). "Read later" is the bookmark and `\later`. The database keeps its names (`endorsements`, `saves`).

**The Character First Rule.** Where a character will do (`\`, `%`, `›`, a dotted leader), use it instead of an icon. Drawn SVG icons are kept for what no character can say, like the post row's actions and the bell. Arrows appear only where they mean a real direction: back and next, moving something up or down, back to the top, a keyboard key. (The editor's downloads are one `\download` menu, with no arrows.)

### The editor's tabs (one panel, `components/panel.tsx`)
`\graphs`, `\cover`, `\chemistry`, `\physics`, `\images`, `\references` and `\design` are made of the same parts and have none of their own. A new tab is made of them too. (`components/panelUi.tsx` is the site's other forms: settings, sign-in, publishing.)
- **The shape** (`Panel`), top to bottom: what you're making in a plain line, 18px, its command small at the right; what's in the paper already (`Placed`), once there is something; what kind, when there are several; the few boxes it needs, with the picture of it (`Preview`); `More`, closed; the foot.
- **The foot** (`Foot`, `InsertFoot`) never scrolls: one filled button across it, `\insert`, or `\update` for one in the paper, and one line on where it goes ("% goes after line 42"). "take it out" sits at that line's end and asks once. A tab that changes the paper as you pick (`\design`, a cover that's on) has `\done`.
- **Words** are plain ("how wide", "where it goes"). A LaTeX command can stand beside a label (`cmd`), in `muted`, never in its place. Labels are 14px in `soft`; nothing is smaller.
- **It opens on a working example.** Enter in a one-line box presses the button.
- **A mistake** is one line under the box that made it, and the box's edge turns red. Never a list at the foot.
- **Ready-made things** (`Gallery`) are small pictures, four at first, "all 13" for the rest, a search box past six. Molecules and circuits are drawn by TeX ahead of time (`scripts/draw-gallery.ts`), so one you pick shows at once and compiles nothing.

### Design (`\design`)
Looks first, each a small picture of this paper's own first page (`lib/design/firstPage.ts`, its words set in the nearest web font), then font, text size, page color, text color, margins, spacing; alignment, paper and page numbers under "more". There's no other preview: the PDF beside it is one. A setting that isn't a new paper's has "reset to default" at the end of its line, and the foot has "reset all to default". Text under 4.5:1 on its page gets one line under it. What the paper's LaTeX says and wins (`lib/design/inSource.ts`) shows as "2cm, set in your LaTeX". `scripts/test-design-pdf.ts` compiles every option and measures the PDF.

### Graphs (the one style)
Every graph made in `\graphs` looks like Figure 3 of *there IS a skill ceiling* (`style: "clean"`, `lib/graphs/clean.ts`). No looks to pick.
- **Axes**: two lines, left and bottom, each ending in a small arrow that goes on a little past the last number. No box, grid, zero line, background or dots. Small ticks across the line, numbers in the paper's own font. A log axis has 2 to 9 of each power of ten as smaller ticks; an axis whose label says % (or percent) has it on its numbers: 1%, 0.1%, 0.01%.
- **Labels**: x under its axis, y turned along the left. **Curves**: one solid color each, 1.2pt, no marks, no fill; a curve that jumps (tan x) is in pieces. New ones take `CLEAN_COLORS` in turn.
- **Legend** under the plot, centered, up to two columns, a short line and the name, no border. Curves with no name aren't in it. **Caption** under that.
- **Color**: axes and words are the paper's text color (`locustext`), on the paper's own page.
- **One set of numbers.** `cleanLayout` works out the window, the ticks and their words once. The PDF (pgfplots) is told all of it and chooses nothing; the screen (`components/CleanGraph.tsx`) draws the same picture, measured from the PDF.
- **The panel**, top to bottom: the preview, curves, axes, legend, caption, `\insert` (or `\update`). Nothing else, and no "advanced". Under the curves, always there and as wide as they are: `+ add a line` (up to 8; enter in the last one does the same). A line's color sits right before its name. `\insert` is the panel's one filled button, held at its foot, with one line under it on where the graph will go (`lib/latex/insertSpot.ts`: after the cursor's line, or the nearest place after it a figure can stand). Then the source and the PDF both go to the new graph. The preview is the figure's own PDF, set with the paper's preamble and `\design` (`lib/graphs/figurePreview.ts`); the drawing stands in for the second or two that takes. Half a formula leaves the last whole one on screen.
- **Discover** still draws a paper's graph as points, like everything there.

### Older graphs (points and lines)
Graphs made before the one style keep their own look, their LaTeX to the byte (`scripts/test-graphs.ts` has its fingerprints) and their own code (`lib/graphs/pgf.ts`, `components/GraphView.tsx`). In the tab they're read-only. The rest of this section is about them: thousands of small points instead of solid lines (`lib/graphs/points.ts`), or lines when they say so or say nothing.
- **Curves** are a dense trail, about 1,500 points a curve, each nudged a little sideways, so the line reads as a stream of dots, not a dotted line. Dashed and dotted lines (envelopes, guides) are quieter rows of evenly spaced points.
- **Surfaces** are a cloud of about 4,000 points (wire surfaces: rows of points along the mesh), nearer points bigger and brighter, those behind fainter. Drag to turn; a points graph turns slowly by itself until someone takes hold of it, and only while it is on screen.
- **Data** is a dot per value with a faint flat halo (never a blur); a fit line is a fine gray trail of evenly spaced points. Shaded areas and bars are scattered points, with a close row along each bar's top.
- **Vector fields** are short streaks that follow the flow, faint at the tail and strong at the head. No arrowheads.
- **Color.** The first series takes the paper's field color (`fieldHex`, so custom field colors follow); a color the author picked wins. Night: bright points on black that add up like light. Day: darker, stronger points on white with normal blending, nearest on top.
- **Seeded.** The jitter comes from the graph's id: the same graph looks the same every time, on screen and in the PDF.
- **Motion.** Points drift into place over 0.6s the first time a graph appears; nothing for `prefers-reduced-motion`. No loops, no pulsing. Graphs saved with a moving `a` or a spin keep them.
- **Drawing.** 2D points on a canvas under the svg (axes, numbers and notes stay sharp text); 3D points with WebGL between the box's far sides and its near edges (small previews and browsers without WebGL use a canvas). 20,000 points hold 60fps.
- **No grid, no sheet.** A graph is its axes, their ticks, numbers and labels, and faint zero lines where 0 is in the window: no grid lines, no dots where ticks cross, no ruled 3D box sides, no `grid=major` in the PDF (2D or 3D), no colored background. The old blueprint look (chalk on cobalt) is gone: a graph saved with `look: "blueprint"` keeps the key and is drawn plain, on screen and in a new compile. Stored graphs are not rewritten, and LaTeX already in a paper is left as it is.
- **Axes** are each graph's choice, for every kind (`axes`; missing means full): **full** (axes, ticks, numbers, labels; the default), **minimal** (only the axis lines through the origin, or the nearer edge when 0 is outside the window: x and y, and z in 3D; no ticks, numbers or box), **off** (only what's plotted; in 3D no box either). Legends and notes stay in every mode. The choice changes only what's drawn, never the window, the scale or the room the graph takes: on screen the padding is the same in all three, and in the PDF the axis lines and ticks are drawn at zero opacity and every number and label is a `\phantom`, so the figure keeps its exact size. (`axis lines=none` and `hide axis` would let pgfplots reflow it: the plot grows and changes shape.)
- **In the PDF** (pgfplots): the same seeded points as `only marks`, round, 0.3pt, in `locusink`: black, or the field's print color when `\design`'s `\graphs` row says so; picked colors stay. At most 1,500 points a 2D graph and 3,000 a 3D one (every n-th, evenly; data dots are never dropped). A 3D graph is seen from the angle its author left it at, its cloud in three layers by nearness, fainter behind. A heavy graph can be exported as a 300 dpi picture instead (`lib/graphs/image.ts`, off by default): it compiles at once but blurs when zoomed.
- **Compiling.** In the editor each graph is compiled once into its own page (`lib/compiler/figures.ts`, the paper's preamble and `\design`, cropped by the preview package) and the paper includes it (`\includegraphics`, still vector): typing compiles the paper alone, as fast as one with no graphs. A graph that's new or changed is drawn in place with a quarter of its points until the editor is idle, then compiled in full in the background; publishing and `\download` wait for that (it shows greyed, "finishing graphs…"). Points with spectrum go into the PDF in 16 color bands, one plain plot each.
- **Spectrum** (a series' color running through the Solarized accents, left to right across the plot: `SPECTRUM` in `lib/graphs/colors.ts`) is the same in the PDF: the figure defines the stops as its own colormap, everything is colored by its x (`point meta=x`, stretched over the window; log x evenly), a line is a `mesh`, its fill a two-row `surf` shaded across, dots and points `scatter` marks with no rim. Core pgfplots only, no libraries.

### The Cover (`\cover`)
A tab after `\graphs`. `\insert` makes it page 1 of the PDF, before the title and abstract. Three layouts: **classic** (a small notice line in the accent color, a rule, the author in small caps, a 40pt title, subtitle, date, a rule, abstract and keywords, then DOI and links in typewriter at the foot, with an optional small round picture at the right), **full-bleed** (an uploaded picture fills the page edge to edge, cut, never stretched; title, subtitle, a short rule and "author, date" sit on a near-black band at the bottom, in the paper's text color if it reads there, else white, unless another color is chosen) and **minimal** (title, author and date, centered, a lot of space).
- **Posters** (stack, plate, banner, split) differ by layout and font only. Their colors are the paper's page and text from `\design`, thumbnails included, and follow it when it changes (the colors are in the stored page's fingerprint). A picked color wins on all four until `use document colors`.
- **Off**, the panel shows the cover \insert would put in; **on**, it changes the paper as you do, and "take it out" is at the foot.
- **Fields** in three folds: *words* (open), *pictures* and *look*. Title, author and abstract show the paper's own as their placeholder and follow it when left empty; an empty date is `\today`. Colors are "from the document" (`\design`) or a swatch, the field's color, or any color. The font list is \design's.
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

### The Calendar (profiles)
`components/WritingCalendar.tsx`: one square per day for the last year, a column per week, `mon`, `wed`, `fri` down the left and month names along the top in Plex Mono 13px `muted`. A square is the text color (`paper`) at five steps of opacity (none at 9%, then 30%, 50%, 75%, full); no green, no hue. It counts papers published, ideas and comments; drafting days (editor sittings, drafts started or changed) count only on your own profile and are never read for anyone else's. Pointing at or moving onto a square names it in the post row's tooltip ("3 papers on mar 14", "no activity on mar 14"). Under it, one line ("12 contributions in the last year") and a less-to-more key; no streaks, no other stats. On phones it scrolls sideways from this week, with the day names held at the left.

### The live line (the editor)
In the editor, a published paper's draft carries a thin `panel` line under the header (`components/LiveBar.tsx`): "this paper is live. your edits stay private until you update the publication.", "view live version", and "update publication" (filled while there are unpublished changes, outlined and off when there are none). The library's "update publication" opens the draft with `?update=1`, and the line updates the paper as soon as the preview has compiled.

### Settings rows
A row saves itself: switches and choices at once, text 1.2s after typing stops (or on Enter or leaving the field), then a small white dot and "saved" for a moment. A row has a hint only when something would surprise you (an email that needs confirming).

### Contents and Lists
A page's contents are its section titles, one under the other, as links. Lists of features are LaTeX description lists — command in the left column (11rem), text beside it, a `rule` between rows — never a grid of identical cards.

### Inputs
A bare 1px `rule` box, transparent, `paper` text at 16px, `muted` placeholder, 10px 12px (12px 16px on sign-in). Focus turns the border `accent`; no glow, no fill. On phones, every field is at least 16px so iOS doesn't zoom.

## Do's and Don'ts

### Do:
- build a page from a headline, one short paragraph and hairlines;
- use field color only as dots, the meta line, and one gradient word a page;
- draw every chart and illustration with the dot kit, in a `<DotFrame>`, which draws no box;
- keep everything in the cloud reachable as an ordinary link too;
- keep copy to one line: an empty state is one `% comment` and one link;
- check both themes; they are the same system and both ship.

### Don't:
- no arrows, no " · ", no label over a heading, no fade-in on scroll, no colored left border (`npm run taste` looks for them);
- no cards, no shadows, no rounded corners (dots and avatars are round; nothing else is), no gradients behind content, no icons in circles;
- no bar charts, area fills or chart-library defaults;
- no second WebGL canvas on a page, and no second point engine;
- no color that isn't a field's, a vote's, an error's or the badge's;
- a status is a shape and a word, never a hue: no green for saved, published, compiles or proved (a white dot, a filled or empty mark);
- no picture on a quiet page (sign-in, the legal pages, 404, errors), and no dot that stands for nothing: a dot is a real thing, or its caption says how many it stands for;
- no list or picture that reads every row to draw itself: a count is asked for, a page of rows is shown, and the page says "n of N";
- no text dimmer than **muted**; **faint** is for marks;
- no invented papers, counts or activity on a real page. Made-up data lives behind `?demo=N` in development and on /about, labelled "(sample)";
- no pdf, source or replay buttons on Discover's rows; no net vote score; no "you are here"; no small flowers;
- don't restyle mathematics, and don't touch the editor's blueprint ground or its layout: only its tokens follow this system.

## A paper's share picture and its line

Seen small, in somebody's messages: black, a thick line in the paper's colors on top, the title as large as it goes, one line of words, and at the side its own graph (or one short equation) in its color. No address, date or `\paper`. The one line is the one its writer chose while publishing; on Discover the same line stands under the title, bold, in the field's color, and isn't said again in the opening under it.

## Sharing an idea

One outlined box (2px, white at night, black by day). At its top four words to press, and no more: subheading, color, bold, italic; color opens a row of squares, the fields' colors and the text's own. The words are 40px, 32 on a phone, regular weight so bold shows; a subheading is a quarter larger, bold. A shared idea keeps its looks in the feed. A field's name in the words is in the field's color. Under it a wave of points: a column a letter, as tall as the letter is far down the alphabet, in the colors of the fields picked. Fields are bold words, as many as you like, underlined when picked. Math and the preview are out only when asked for.
