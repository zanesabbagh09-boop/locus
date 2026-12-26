# NEXT

## calm (dec 26, off final): DONE, PUSHED AS A BRANCH, NOT ON MAIN
Alte Haas Grotesk is the site's font, version a is the real Discover and paper page, every other page is on the column (DESIGN.md).
It holds everything not yet on main: softer-night, graphs-simple, cover-colors, panels-simple, final. Open REPORT.md.
Left: the editor and /about got the font only; the editor's React #419 and small jumps on load; a keyboard walk.
Next step: Zane looks, then says whether to merge into main (that puts it live).

## final (dec 26, off ship-1226, never push): DONE
A (\design), B (every page, one commit each) and C (sheets, checks, REPORT.md) are committed. Nothing half done, nothing pushed.
Open REPORT.md: the table, then "Decisions for you". Pictures: ../theorem-shots/final/ (sheet-night.png first).
Known and left: opening a ?sort=top link can jump as it loads; the editor's first-visit hint pushes the code down once.
Next step: Zane decides those five. Shipping `final` replaces shipping ship-1226 (it contains it).

## ship-1226 (dec 26): STOPPED BEFORE THE PUSH, waiting for Zane
main + softer-night + graphs-simple + cover-colors + panels-simple, merged locally. Nothing pushed, no tag made, main untouched (db461a6).
Fresh clone: everything passes but one line of scripts/test-stats.ts ("histogram counts"), which fails on main too. The test is
old: `histogram(v, 3)` meant 3 bars, now means 3 wide. Fix: pass 1 instead of 3 on line 31.
Next step, once he says yes: that fix, rerun the checks in a fresh clone, tag main `before-ship-1226`, merge, push main and
ship-1226, wait for Vercel and GitHub, run the read-only tests on locus.pub.

## panels-simple (dec 26, off cover-colors, not pushed): IN PROGRESS
Every editor tab made of the same parts (components/panel.tsx), same shape. One commit a tab.
DONE: all seven tabs, one commit each, then checks and docs. REPORT.md (top) has the clicks, what moved and "decisions
for me". Pictures: ../theorem-shots/panels-simple/ (all-tabs.png first).
Next step: Zane looks, decides those four, merges graphs-simple, cover-colors, then this one (they're stacked).

## cover-colors (dec 26, off graphs-simple, not pushed): DONE
`[cover] posters use the document's colors`. lib/cover/{poster,cover,usePosterPage}.ts, components/CoverPanel.tsx, scripts/test-cover.ts.
Pictures: ../theorem-shots/cover-colors/ (all-16.png first). Nothing half done. Next step: Zane looks, then merges
graphs-simple and this one after it (it sits on top).

## graphs-simple (dec 26, off main, not pushed): DONE
One commit: `[graphs] one clean style, a simple panel`. `lib/graphs/clean.ts` (window, ticks, LaTeX), `components/CleanGraph.tsx`
(the same picture on screen), `lib/graphs/figurePreview.ts` (the preview is the figure's real PDF), the panel, /about's demo,
the coffee template, tests, docs. Old graphs export the same bytes as on main and are read-only in the tab.
Checks: check, build, api 31, e2e 26, test-graphs, test-papers. (`scripts/test-stats.ts` has one failure that is on main too.)
Pictures: ../theorem-shots/graphs-simple/ (original-and-ours.png first). Nothing half done.
Then `[graphs] add a line`: a full-width `+ add a line` button, enter does the same, up to 8 lines, color beside the name. Done.
Then `[graphs] clear insert`: \insert held at the panel's foot, a line on where it goes, both panes scroll to it. Tests: scripts/test-insert.ts. Done.
Next step: Zane looks, reads "decisions for me" in REPORT.md, says merge or change. `softer-night` waits too; both touch
REPORT.md and DESIGN.md, so merge one and then rebase the other.

Branch `finetune`, now merged into `main`. Never push, never touch `main`, never write to the database (localhost is live).
The brief is the "big pass" of dec 26: items 0 to 11, one commit an item (or area, or fix).

## Done
- 0. the locus removal.
- 1. removals. (Their old addresses redirect to /later in lib/supabase/proxy.ts.)
- 2. read later (signed-out paths tested; signed in still to try in the test world).
- 3, 4. ten people in the test world, and what they found, fixed.
- 5. friendly: the welcome, starters, editor's first open, profiles, reading, following, plain words, C1 to C5.
- 6. findable: search in the bar, /search, field pages by month, citation box. (api 31, e2e 26, privacy 14: all pass.)
- 7. /about (four demos), "in short" on every legal page, /licenses. What to check on them is in REPORT.md, 7.
- 8. sparks: spark lines, the strip of questions, \spark, \tree, previews of cited papers, the end of a paper.
- 9. small touches: share pictures, keys b and s, titles, dates, settings' jump.

- 10. ten people twice, everything they found fixed or listed, all checks green, 160 pictures in ../theorem-shots/finetune/.
- 11. DESIGN.md, REPORT.md, qa/SUMMARY.md.

## Shipped (dec 26)
Merged into `main` and pushed on Zane's word (db461a6), with the tag `before-finetune-merge` (63fb149, main before the merge).
Live on locus.pub; the browser tests pass there too. What was live before the push: 7334eaa.
That was for this once: the rule is still never push, never touch `main`.

## softer-night (dec 26, off main, not pushed)
Done, commit 1: night text #e6e6e6, headlines white, --ground-read #0e0e0e on papers, cards and the editor.
Pictures, before and after: ../theorem-shots/softer-night/. Commit 2: Discover's field filter (ring for the keyboard only, site-wide; chosen field in its color; fits, or scrolls with a fade).
Pictures: ../theorem-shots/field-filter/. 
Commit 3: Discover is one list, no day headings; one date style site-wide (components/When.tsx), in the reader's time.
Pictures: ../theorem-shots/one-list/. Not moved: problems, journals, referee reports (switched off), honors.
Nothing half done. Next step: Zane looks at all three, then says merge or change.

## Now
SQL on the live database, read-only check on dec 26: 1, 2, 3, 4, 5, 7 and 9 are in. 6, 8 and 10 can't be seen from outside
(MIGRATIONS-TODO.md and REPORT.md still say all ten are waiting).
Zane: the three server keys on Vercel (SUPABASE_SERVICE_ROLE_KEY for deleting accounts; RESEND_API_KEY and CRON_SECRET for
email), the legal flags and "decisions for me" in REPORT.md.
