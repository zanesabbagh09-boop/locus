# final: report

Branch `final`, 26 December 2026, off `ship-1226` (main plus softer-night, graphs, covers and panels: the presets and most of what's finished here aren't in main yet). Not pushed. No Supabase writes. The report before this one is `docs/archive/REPORT-2026-12-26.md`.

## A. \design

![design](../theorem-shots/final/design/design-1440-black.png)
![a pair that's hard to read, and the resets](../theorem-shots/final/design/design-warning.png)
![a navy page: graphs and covers follow](../theorem-shots/final/design/navy.png)

- The four looks are pictures of the paper you're writing. Spacing came out of "more". The sketch in the middle is gone: the PDF is right there.
- Every option was compiled and the PDF measured (`scripts/test-design-pdf.ts`): the letters' size and font, the gaps, the edges, the colors, the page number. **None did nothing**, so none was removed.
- Every control was pressed in the editor: the PDF redrew by itself each time, about 2.5 seconds after. A font's first use takes longer (Times: over 15 seconds), as its files are fetched once.
- "reset to default" on each setting that isn't at its default, and for all of them at the foot (it asks once).
- "set in your LaTeX" now also covers what's written in the body and wins there: `\pagecolor`, `\linespread`, `\parskip`, `\pagestyle`, `\setcounter{page}`; and a font package you load.

## B. Every page

![night](../theorem-shots/final/sheet-night.png)
![day](../theorem-shots/final/sheet-day.png)
![phone](../theorem-shots/final/sheet-phone.png)

"fixed" passes now and didn't before. Looked at in the local test world, night and day, at 1440, 1280, 1024 and 375. Column 1 is my own judgment.

| page | 1 main action | 2 nothing extra | 3 same as the rest | 4 states | 5 nothing cut off | 6 keyboard, contrast, motion | 7 no errors, no shift |
|---|---|---|---|---|---|---|---|
| discover | yes | yes | yes | yes | yes | yes | **no**: opening or reloading a `?sort=top` link can reorder the list as it loads (0.36). The front page itself is still |
| paper | yes | yes | fixed: cards, margin notes, the talk and the certificate were still in the old blue and yellow | loading, error and 404 seen in earlier work, not redone | yes | yes | small (up to 0.06, as the page's math and the PDF settle) |
| paper: idea tree, embeds | yes | yes | fixed: the embed's thin title | one and several | yes | yes | yes |
| editor, \create | yes | yes | fixed: "document not found" heading | new paper only | yes, 375 included | fixed: line numbers, the cursor under reduced motion. Tab types a tab in the code, as in any editor, so the keyboard can't Tab past it | **no** on a first visit: the one-time hint pushes the code down (0.12 on a phone). Never again after "got it" |
| profile | yes | counts of papers, ideas and followers show more than once (decision below) | yes | fixed: your own new page said "no one here" | fixed: tabs were cut with no fade | yes | yes |
| search | yes | yes | yes | yes | fixed: a very long word pushed the page wide on phones | fixed: authors looked like plain text | yes |
| field pages | yes | yes | yes | full, and a few; an empty field not seen | fixed: same long word, months cut with no fade | yes | yes |
| \later | yes | yes | yes | yes | yes | yes | fixed: the footer jumped |
| library | yes | yes | yes | yes; when the database is down it takes about 15 s of retries to say so | yes | yes | tiny on phones (0.02) |
| publish | yes | yes | yes | yes | fixed: math and field rows cut with no fade | yes | yes |
| templates | yes | yes | yes | a fixed list: nothing to load | yes | yes | yes |
| dashboard, and one paper's | yes | yes | yes | yes | yes | yes | fixed: the footer jumped |
| notifications | yes | fixed: the total was there twice | yes | fixed: a failed read said "nothing yet" | yes | yes | fixed: the footer jumped (0.4) |
| settings | yes | yes | yes | fixed: a failed read showed blank fields you could have saved over your own | yes | yes | yes |
| /about | yes | yes | yes | nothing to load | yes | yes | yes |
| welcome | yes | yes | yes | first step only | yes | yes | yes |
| sign-in, two-factor | yes | yes | fixed: two-factor's heading | the form only; two-factor's own screen not seen (the test world has none) | yes | yes | yes |
| gazette, unsubscribe | yes | yes | fixed: unsubscribe's heading | one and a hundred; error not seen | fixed: titles crushed and a row too wide on phones | yes | fixed: the footer jumped |
| journals | yes | fixed: "0 journals" beside "no journals yet" | yes | empty, one, a hundred; error not seen | yes | yes | yes |
| problems | yes | fixed: the same | fixed: fields have the site's dots; the settled dialog in black and white | empty, one, a hundred; error not seen | yes | yes | yes |
| seminars | yes | fixed: the same | fixed: the room in black and white | empty, one, a hundred; the live room not seen | yes | yes | yes |
| privacy, terms, copyright, licenses | yes | yes | yes | nothing to load | yes | yes | yes |
| 404 | yes | yes | yes | nothing to load | yes | yes | yes (the browser logs the 404 itself) |
| error pages | not opened: read in the code only | - | - | - | - | - | - |

Not in the table: a journal's own page (only its "no journal here" was opened) and `/dev/kit` (development only).

## What changed

- **Two that mattered:** with the database down, notifications said "nothing yet" and settings showed blank fields. Both now say they couldn't be read, with `\retry`.
- One filter row everywhere: it fades where there's more and brings the chosen one into view.
- The last of the old blue, cream and yellow is out of the cards, margin notes, the talk, the certificate and the dialogs. Four thin headings are now the site's.
- The footer no longer jumps up when a page finishes loading.

## Checks

check, build, api 31, browser tests 26 (link crawl included), database 213, privacy 14, all 25 scripts: pass. The api and browser tests read the live site's data and wrote nothing.

## Decisions for you

1. **`final` is cut from `ship-1226`, not main.** Main has none of today's work, the \design presets included. Shipping `final` ships all of it.
2. **The ship is still waiting on you.** It stopped on one out-of-date test, fixed here. Nothing is pushed, tagged or merged.
3. **Discover's `?sort=top` jump.** Fixing it means the server has to know the order before it sends the page. Worth it only if people share those links.
4. **Profile counts.** Papers, ideas and followers are in the tabs and again in the dots lower down. I'd remove the dots. Not touched.
5. **Times in \design** takes over 15 seconds the first time, while its files are fetched. Keep it, or drop it?
