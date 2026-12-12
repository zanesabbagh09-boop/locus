# rose-loader: report

Branch `rose-loader`, off `main` after `polish-buttons` was merged into it (a local fast-forward; nothing pushed). No database changes; the checks below read nothing from it but public pages, signed out.

## The curve, in one place

- `lib/locusMark.ts` is the one generator. The rose r = cos 5θ:
  - x = cos 5θ·cos θ, y = −cos 5θ·sin θ (y flipped for the screen);
  - θ from 0 to π in 400 steps, in order, so the path travels petal to petal the way a polar plot draws it;
  - viewBox `-1.1 -1.1 2.2 2.2`, closed with `Z` (θ = π lands on the first point).
- The static logo uses the same path, so the two always match: `LocusMark`, the share cards, the iPhone icon and the favicon SVG.
- The stroke and dot weights were rescaled to the new units.

## The loader: `components/Rose.tsx` (+ `.locus-rose` in app/globals.css)

- **Draw and erase:** `pathLength="1"`, one dash as long as the path. `stroke-dashoffset` goes 1 → 0 (the rose draws), then 0 → −1 (it erases from the start, the tail chasing), 1.2s each way, ease-in-out, looping.
- **Pen:** a dot rides the moving end, via `offset-path` on the same path and the same clock. Its jump at half time goes from the path's end to its start, which are the same point. Measured in the browser, the pen sits exactly on the line's end at every sampled time.
- **Color:** `currentColor`, so it works in day and night and inside the filled primary button.
- **Reduced motion:** the still logo with a slow opacity pulse; no pen.
- **Accessibility:** `role="status"`, `aria-label="loading"`. It's silent (`label={null}`) where words beside it already say what's happening.
- **Delay:** it shows only after 300ms (measured: opacity 0 at first paint).
- **Sizes:** `size="page"` is 48px, centered. `size="inline"` is 16px, on the text baseline.
- **`Waiting`:** the shared "% fetching…" line, now a 48px rose with the `%` line under it, both waiting 300ms.
- **Busy controls:** a control that holds the rose keeps its full color with a progress cursor (`.locus-control:disabled:has(.locus-rose)`), instead of fading like a disabled one.

## Every place changed

**Pages and sections loading:**
- **Suspense fallbacks:** the gazette, profile, field, list and editor (blank `<main>`s before), both embeds, the journal and unsubscribe (`null` before), and `\locus` (its % line, now `Waiting`). The profile and field routes' own fallbacks render their page's loading state, which is now the rose.
- **Spinning logos replaced:**
  - `\locus` (gathering everything; a spinning logo *and* the line before, now one `Waiting`);
  - the garden ("walking the rows");
  - the river ("following the river");
  - the paper page ("opening the paper");
  - the about page's compile demo.
- **`Waiting` users,** through the component: the gazette, lists, problems, journals, field, book, seminars, notifications, journal, list, family tree.
- **New `Waiting`s:**
  - the profile ("loading the profile");
  - settings ("loading your profile");
  - the discussion ("loading the discussion");
  - the images panel ("loading images");
  - replay ("setting the pages out");
  - `\create` ("opening a fresh page");
  - circuits and structures ("drawing").
- **Discover's feed:** the skeleton (`FeedSkeleton`, pulsing grey bars) is gone; the rose replaces it.
- **Profile's followers/following tab:** "% loading…" is now the rose.
- **The paper's PDF:** the pulsing grey page stays as the placeholder, with the rose in it.

**Pending buttons** (the rose before the word; the "…" it replaces is dropped):
- **Pages:**
  - Discover: load older posts
  - the library: import .tex, import from arXiv, move into your account
  - lists: start the list
  - journals: found it
  - problems: settle it, pose it
  - publish: share idea
  - settings: delete everything, save, export my work (with its "packing …" step kept)
  - sign-in: continue with google, send me a code, sign in
  - templates: use this
  - unsubscribe: stop sending it
  - the gazette: email it to me
  - `\locus`: print
- **Components:**
  - the cover panel: upload
  - import result: browse the results
  - the live bar: update publication (with "waiting for the preview" kept)
  - paper history: what changed
  - the post menu: send
  - the publish bar: update publication, publish now
  - referee reports: file the report, reply
  - the seminar bar: announce it
  - margin notes: write it
  - build on: opening the editor
- **Icon sends** (the rose replaces the send arrow while posting): post a comment, post an idea, send a report.
- **Submits that had no pending state:**
  - the list's save (title), save (note) and add;
  - the journal's save and submit it;
  - settings' change photo.
- **Editor:**
  - `\compile` becomes "the rose, \compiling";
  - the PDF header's "compiling";
  - the save state (the rose instead of the dot while saving or loading);
  - the empty PDF page while the first compile runs: a 48px rose in place of the still logo.
- **Downloads:**
  - the `\download` button: the rose with `\download`, or with "rendering 3/7" for images;
  - "finishing graphs…": the rose beside it, text kept.

**Progress text kept, the rose beside it:**
- the engine line ("downloading TeX 8.2 / 53.0 MB", "starting TeX", "typesetting") in the status bar. On the empty PDF page the big rose is already showing, so the engine line skips its own.
- sign-in's caption ("% sending your code…", "% checking…", "% you're in. taking you back…");
- the publish bar's "% checking…";
- field colors' "% saving to your account…";
- "finding it on the map…" after publishing;
- replay's "% finding the source…".

**Counts and values not read yet** ("…" before, now the inline rose):
- the library's four numbers and its tab counts;
- the profile's followers and following;
- settings' "signs in with", "member since" and the signed-in line;
- the writing calendar's total;
- page counts in the PDF bar and in `\present`;
- the replay's line counter;
- list titles on `\lists` and a list's page.

**Also:**
- `app/apple-icon.tsx` now uses the shared viewBox.
- `app/icon.svg` was regenerated from the shared path.
- DESIGN.md: the Mark's geometry, and a Loader section.

## Not changed, on purpose

- **Not loaders:** the layout's two `null` fallbacks (the footer and an invisible address reader). A rose there would flash in the footer.
- **Ellipses that aren't loading:** "delete my account…", "referee this paper…", "someone settled it…", "a path from here…", `\section{…}`, "\Delta, \alpha, …", the bloom's lines, select placeholders, truncated titles, and "published. going to find it on the map…" (a message).
- **Row buttons that share one busy flag across a list** (withdraw, decline, remove, move earlier/later, take it off, the library's row menu): code can't tell which row's button was pressed, so a rose on each would spin on every row at once. They still disable while busy.
- **`favicon.ico`** (binary, 16/32/48) wasn't regenerated. Its rose is 0.88 of the box, the new path 0.91; that's under a pixel at 48px.

## Checks

- **Typecheck:** clean. The only errors anywhere are the `.next/types` ones the dev server generates.
- **Lint:** 0 errors; 3 warnings, all already on main.
- **Build:** a production build of a copy of the tree passes (59/59 pages). It was built outside the repo so the dev server's `.next` is untouched.
- **Frames:** I captured the loader at both sizes, in a filled and an outlined button, in a count, in a sentence and in `Waiting`, night and day, at four moments of the loop plus reduced motion, and looked at them. The share card, the iPhone icon and the favicon render the rose with the right orientation and the centre dot.
- **Browsers:** Chromium only; WebKit isn't installed here. `offset-path` on SVG elements needs Safari 16+.

---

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
