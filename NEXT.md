# NEXT

## The rest of the site to match the bar (dec 28): on `match-bar` (on top of `bar-pop`), not pushed
All five he asked to see: paper page, footer, the bar's menus, search, profiles. See DESIGN.md, "The bar's color, carried on".
Next: which of them he keeps, then his yes to push. TASTE.md gets a line once he's said.

## Poppier links in the top bar (dec 28): on `bar-pop`, not pushed
Bigger, a color each, a 4px line under the one you're in, `\create` and the phone's `\menu` solid (`SiteHeader.tsx`, `.locus-bar-link`).
Next: his look, then his yes to push.

## A story's words on Discover (dec 28): DONE, on `main`
He picked `inside`: five lines of the abstract, the section titles, "keep reading, 6 min" (`components/calm/Teaser.tsx`, `lib/tex/opening.ts`,
`/api/opening/<id>`). The other two demos (whole abstract, one big sentence) are in git at 0812bf7.

## Unpublishing a paper whose draft is gone (dec 28): DONE, on `main`
The library hid "unpublish" for a published paper with no draft (himoth, looney, lon 2). Now it's there: a draft is saved from the published
copy first, and only then does the paper come down (`takeDown`, app/library/page.tsx). 

## Discover as a front page (dec 28): done
He picked `front`. `components/calm/Front.tsx` lays out the posts, `Tile.tsx` draws them; the blocks, the bar of color, the other demos and
the switch are gone (they're in git: 1228d4d, a93f058, 27556ba). "for now": he may come back to it.

## erasing accounts, private PDFs (dec 28): DONE, on `main`
A deleted account is erased for good after 14 days (`app/api/account/erase`, daily). Papers' files come through the site at `/file/…`
(`lib/publications/file.ts`) instead of straight from storage. SQL: 11, then 12 once the site with /file is live (MIGRATIONS-TODO.md). Covers are still public.

## launch check (dec 28): DONE, on `main`
The whole site used on a demo copy in three browsers, and a round of fixes, one commit each. New: `npm run test:unit`. The report is outside
the repo, in ../locus-security/REPORT.md. Next: Zane does its steps in order (the database first, then the push).

## taste (dec 27): DONE, merged into main
His taste list applied to every page, then his six answers: one title size, text a step bigger, one vote mark, Discover's dots down
the sides of /about instead of the flower. REPORT.md has it all. `calm` and everything before it went with it. Next: whatever he asks.
Older reports: docs/archive/.

## /about, about publishing ideas (dec 27): DONE, on `main`
"make it seem its a space for publishing ideas, not cool visuals". The page follows one idea: write (the Basel demo, back), publish
(`PublishDemo`, new), build on; the typing line is the last part. The opening has three columns of papers drifting (`Wall`). The dot film is deleted; it's in git at 0b9716a.
The write part is taller, says what the compiler is doing in big words, and has the
colors-and-fonts demo again (`DesignDemo`). New: a dot that walks the links, a templates part (`TemplatesDemo`), drawings and template
pages redrawn sharp (`scripts/draw-gallery.ts`, `draw-templates.ts`). Not used, kept till he says: `Things`, `GraphDemo`. Next: he looks, then says whether it goes to main.

## The library in color (dec 27): DONE, on `main`
"i want each page to have its unique design". Spines on a shelf, a band for the last document, fields to press down the left. The bar's
"locus" is in the site's bold. `DotShelf` and `DotCount` are off this page (still in /dev/kit). He likes it. Its title is far bigger now, and the
editor wears its document's color (line, tab, section, square). Its title, Discover's and /about's are one
size now (`--big`). `\field` takes several fields (their colors blend, `documentPaint`), in the site's own drop-down (`components/Pick.tsx`), and so do the list filters. \settings is laid out
like the library (`components/SideList.tsx`, shared). \later is huge
colored titles (third try) and notifications open with huge colored counts (he likes both; on `main`), and the last computer's menus are the site's own. Next: whatever he asks.

## Now
SQL on the live database, read-only check on dec 26: 1, 2, 3, 4, 5, 7 and 9 are in. 6, 8 and 10 can't be seen from outside
(MIGRATIONS-TODO.md and REPORT.md still say all ten are waiting).
Zane: the three server keys on Vercel (SUPABASE_SERVICE_ROLE_KEY for deleting accounts; RESEND_API_KEY and CRON_SECRET for
email), the legal flags and "decisions for me" in REPORT.md.
