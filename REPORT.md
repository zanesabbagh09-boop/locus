# polish-buttons: report

Branch `polish-buttons`, off `main` at f515d18. Main was fast-forwarded first to take in the one unmerged branch (`cover`: 39ba99c, 67440c5, f515d18). It came straight off main's tip, so there were no conflicts. Nothing is pushed, and nothing was written to the database: screenshots used a mirror build that reads only, signed out, with no vote, save or comment clicked.

## Commits

1. **30153db** `\search` and `\find`: the whole placeholder and the closing } always show
2. **5694755** Controls look like controls: one bordered style, tabs as a segmented control
3. **ca71ced** Action row: bordered icon buttons, upvotes and downvotes apart, no net score
4. **5045a69** Discover: the headings 1.6× bigger
5. (this one) DESIGN.md and this report

## 1. `\find` / `\search` boxes

- `components/BraceInput.tsx` is one component for every `\command{…}` box.
  - It sizes in ch: as wide as the longer of the placeholder and the typed text (+1ch for the caret while typing), up to 44ch. Past that the text scrolls inside the box.
  - On phones it takes the full width.
- Used by Discover's `\search` (`components/SearchBox.tsx`) and the library's `\find`. Those are the only two places these inputs appear.
- Removed the parents that clipped them: `sm:w-80` around search on Discover, `sm:w-64` around find in the library.
- Keyboard focus (found by the critique): the braces turn `paper` and the text gets an accent underline. The input had no focus indicator before.

## 2. Clickable things look clickable

- One shared style in `app/globals.css` (`@layer components`, so utilities can still adjust it).
- `.locus-control` is a box with:
  - a visible 1px edge, using the new `--control-edge` token (4.6:1 at night, 3.7:1 by day; `rule-strong` was under 3:1);
  - a 40px minimum height, 44px on touch;
  - a `panel` fill and accent edge on hover, a darker fill when pressed, and the global accent focus ring;
  - when on (`aria-pressed`/`aria-current`/`aria-selected`), a `paper` fill with the label inverted.
- Variants:
  - `.locus-primary`: the one filled action.
  - `.locus-icon`: a square box.
  - `.locus-tabs`: a segmented control with shared edges; it wraps rather than scrolls.
  - `.locus-kbd`: the `/` beside search, now a `<kbd>` with a heavier bottom edge, not a button.
- Every label is `paper` on `ink`, or `ink` on `paper` when on. A browser check measured every control on Discover (66), a paper (19) and a profile (20), at 1440 and 390, day and night: all at least 40px tall and at least 4.5:1.
- Where it's applied:
  - **Discover:** the orders (newest / top / following / controversial) and `\field` as segmented controls; `[pdf][source][replay]`; "N ideas build on it"; search's clear ×; "search everything" / "clear the search".
  - **Paper page:**
    - `\replay`, `\present`, copy a link to the replay, embed, find it on `\locus`;
    - `\lineage`, the locus that day, + reading list;
    - ↑ back to the top, `\discussion ↓`;
    - `\edit` / `\share` / `↓ .pdf`, the "got it" on hints.
  - **Tabs:** profile, library, templates and notifications, the profile's sort, and every `Picks` row (profile, problems, `\thebook`).
  - **Panel buttons:** `BUTTON` and `PRIMARY` in `components/panelUi.tsx` are now this style, everywhere they're used.
  - **Text buttons:** on settings, problems, journals, lists, the gazette (incl. week before/after), the scriptorium, the engine line's `\retry`, and the library's `\retry`.
- Left as text on purpose: links inside sentences (author names, paper titles, "sign in", "/create", the privacy link). Those are links, and boxing them would break the prose.

## 3. Action row

- Each action is a bordered `.locus-control.locus-icon`. Its count sits inside the box beside the icon: centered, line-height 1, tabular-nums, Plex Mono 13px.
- **No net score in the UI.**
  - The row shows ▲ with its upvote count in `--vote-up` green and ▼ with its downvote count in `--vote-down` red, always, never gray. The triangle fills once you've voted.
  - Tokens, both at least 4.5:1 on the page and on the `panel` hover:
    - night: #3fcf74 (10.4:1), #ff6378 (7.3:1)
    - day: #11703a (6.2:1), #c0263a (5.9:1)
- Comment and build show a count only when > 0, and read later shows none.
- Cite shows how many papers on locus cite it, when > 0. Only the paper page knows this number; Discover doesn't load it, so Discover shows none.
- Cite's icon was quotation marks that read as "55" in the mono face. It's now a page with a folded corner and lines.
- Your own post: both votes show at full color with their counts but don't press ("not on your own work"). Signed out, the votes say "sign in to upvote/downvote".
- **Display only, ranking untouched.**
  - The snapshots now carry `upvotes` and `downvotes` maps beside `votes` (the score); `lib/locus/data.ts` and `server.ts` compute them from the same query, with no extra requests.
  - Everything that showed a number switched to upvotes: Discover's lead badge, profile cards (now a ▲ n ▼ m tally), the profile's "upvotes" total, the field page, `\thebook`, and the unused `DiscoverSidebar`.
  - `scoreOf`, top, controversial, most upvoted, the book's order, the gazette's order, and the honors thresholds all still use the score, unchanged.
- Applies on Discover (papers and ideas) and the paper page (the same `PostActions`). The profile has no action row; it shows the tally.

## 4. Discover headings

- "new papers" (and top / following / controversial / search): from 34/40px to `clamp(2.5rem, 1.75rem + 4vw, 4rem)`, which is 44px on a phone and 64px on a desktop.
- Day headings ("sat, dec 12"): from 14px to `clamp(1.25rem, 1rem + 0.8vw, 1.375rem)`. Their tally stays at 14px. Weight dropped to 400 after the critique, since DESIGN.md keeps ordinary headings unbold.
- Paper titles in the feed are content, not headings, so they're unchanged, as is everything else on Discover.

## Checks

- **Typecheck:** clean on the branch. Each of the 4 commits, in a clean worktree, shows only the same 10 errors main does there: `PageProps`/`LayoutProps`, which Next generates into `.next`.
- **Lint:** 0 errors. The 4 warnings were already on main (settings' and AuthButton's `location`, siglum's unused var).
- **Build:** `next build` of a copy of the tree passes (compiled, 58/58 static pages). It was built outside the repo so the running dev server's `.next` was left alone.
- **Screenshots:** discover, a paper and a profile at 1440 and 390, night and day. I looked at them and fixed what they showed:
  - the profile tabs clipping on phones (they now wrap);
  - the feed date breaking;
  - the `\replay` hint's line spacing;
  - text controls still left on the profile and paper page.

## Impeccable critique (Discover and the paper page)

Two isolated passes: a design review (27/40) and the detector.

**Fixed (in what this branch touched):**
- F1: invisible search focus.
- F6: day headings set medium-weight.
- F7: `[pdf][source][replay]` drawn as a segmented choice; now three separate boxes.
- F8: DESIGN.md out of date; done in commit 5.
- F10, F12: the stray caret space at rest and the `}` touching the text.
- F11: 44px on touch.
- F13: the tooltip covering the line above.
- F14: the paper tools' gaps, now one gap.
- F21: signed-out votes not saying they lead to sign in.

**Not done, because the brief asks for the opposite:**
- F3: "the selected tab looks like the primary button". The brief asks for the active tab filled and inverted.
- F4: "votes colored at rest". The brief asks for always green and red, never gray.
- F16: "zero vote counts show". The brief asks for each triangle with its count.
- F10, first half: "the box grows while you type". The brief asks for it to grow up to a max.

**Skipped, worth your call:**
- **F2 (P1):** about 15 controls stand between the paper page's title and the paper. On a phone they stack about 3 screens deep, now that each is a 40px box. The fix is moving or folding them (into `\share`, the aside, or "% the end"). That rearranges the page beyond this brief and would remove things from where they are, so I left it.
- **F5:** on a phone, `\field`'s 9 boxes wrap to 4 rows.
- **F9:** the new cite icon can read as "document". It no longer reads as digits, which was the brief.
- **F15:** the PDF viewer's toolbar keeps its own compact glyph tools. So do the editor's toolbars and rows inside open menus; DESIGN.md now says so.
- **F17:** copy buttons change width when the label changes.
- **F18, F19, F20:** these predate the branch:
  - dashed hint boxes;
  - "Nothing matches" starts with a capital (existing copy left alone);
  - proof-map titles truncate on phones.
- **Detector:** the proof map's kind colors are hard-coded night Solarized hex (`lib/tex/proofmap.ts` `MAP_COLORS`, shown in `components/ProofMap.tsx`). By day they are 2.7–4.4:1 on white. This predates the branch and the file wasn't touched; the fix is to send them through `hueVar()`. The detector's other flags were false positives: 17 font sizes that DESIGN.md's prose allows, and the PDF text layer.
- **`--vote-down` (#ff6378) vs `error` (#ff6b66):** the critique points out they're close at night. I kept the vote red as asked; a pinker or deeper red is a one-line token change if you'd rather keep them apart.
