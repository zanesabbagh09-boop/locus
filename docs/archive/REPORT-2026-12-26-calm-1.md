# calm: report, part 1

Branch `calm`, 26 December 2026, off `final`. Not pushed. No Supabase writes. **Zane picked a for both.** Now waiting for a font. The current pages are what everyone still gets: `?v=` only works in `npm run dev`. The report before this one is `docs/archive/REPORT-2026-12-26-final.md`.

| | open | beside the current page |
|---|---|---|
| Discover | `/?v=a`, `/?v=b` | `../theorem-shots/calm/compare-discover-desktop.png`, `compare-discover-phone.png` |
| A paper | any paper with `?v=a` or `?v=b` (links from `/?v=a` stay in a) | `compare-paper-desktop.png`, `compare-paper-phone.png` |

Menus and folds, opened: `open-*.png` in the same folder. The shots use made-up papers from the test world.

## Fonts to try

The first eight were too alike, so they're gone. These are eight different kinds. `/?v=a` has a box at the foot of the screen (development only); the choice stays from page to page, and `?v=a&font=3` opens on one. Side by side: `../theorem-shots/calm/fonts-discover.png`, `fonts-paper.png`.

0 Fira Sans (today), 1 Alte Haas Grotesk (what mindcorpus uses), 2 Jost, 3 Instrument Serif titles, 4 Plex Mono titles, 5 Barlow Condensed titles, 6 Unbounded titles, 7 Nunito, 8 Zilla Slab.

Alte Haas comes from its maker's own free download, not from mindcorpus. It is freeware and may be passed on with its license file, which is in `components/calm/fonts/`. It has no italic, and only two weights.

Titles grew too: Discover's headline up to 56px (was 46), a row's title 31 (was 25), a paper's 66 (was 54).

## What was wrong

**Discover**
1. The first paper was under the fold: a 500px opening, two bars of filters, a "just sparked" bar and a strip of questions came first.
2. No clear next step: \create was a small outline among \idea, \spark and a dozen filters.
3. A row opened with `[1] \paper ● field, date`. The writer came after the title, with no photo.

**A paper**
1. More than twenty controls and labels before the paper, which started about 800px down.
2. Words only we know: \replay, \present, \proofmap, \cards, "press a mark".
3. The title was squeezed beside the map, follow was an icon with no word, and the extras were in five places.

## The versions

- **Discover a**: one column. A low band of the cloud with the headline and a big \create, one line of filters, then posts.
- **Discover b**: a paper opens the page, over the cloud. Posts under it; \create, the fields and open questions in a rail.
- **Paper a**: left-set, like an article. Under the paper: \buildon, discussion, then "about this paper" as rows that open.
- **Paper b**: a centered title page. One bar at the foot of the screen; "about this paper" opens the same rows at the side.

**Pick: a and a.** Discover a has one thing to look at and the same shape on a phone. Paper a shows every action where you'd look for it, and nothing sits over the text but a page number. b's bar covers a line of the paper all the way down.

## What moved (both versions)

- Discover: fields are one menu (a) or a list (b). Questions, \spark and the last spark come after three posts (b: in the rail). The fortnight in dots comes after seven. \idea is "ask your own". A row's spark lines open from "2 works built on this".
- Rows: downvote (with its own count), cite, build on, report, edit and delete are under "more".
- A paper: the map, contents, citing, citations, versions, the proof map, cards, its figure, referee reports, source, license, number and embed are in "about this paper". Replay, present and the tree are in "more", in plain words. Zoom, full screen and margin notes are under "view". Related papers and the author's others are one list, "read next".

## What was removed (in ?v= only)

- Discover: the row numbers, the frames round pictures, "50 papers, 41 ideas so far", the number beside "following", the big closing headline. On phones, version a has no small pictures.
- A paper: "wide" (the page is wide already), the line showing how far you've read, the first-visit hint about margins.

## Checked

Types, lint, taste, build, api 31, browser 26 (all on the current pages). Both versions at 375 and 1280: no sideways scroll, no console errors, nothing from axe. Layout shift is 0.002 or less, except Discover b at 1280, 0.05, when its math arrives.
Not done until there's a pick: a full keyboard walk, the signed-out pages, very long titles, an empty feed.

## Decisions for you

1. Which font, 0 to 8?
2. Discover a puts one paper first even when ideas are newer (the week's best, or the newest paper), so there's always a paper on the first screen. Keep it, or strictly newest first?
3. Downvote is under "more", with its count. Fine, or back in the row?
