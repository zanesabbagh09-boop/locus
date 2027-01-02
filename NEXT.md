# NEXT

## The front door (dec 31): committed on `front-door`, NOT pushed (he says when)
Signed out, `/` is the about page (`components/about/FrontDoor.tsx`, also at `/about`); signed in, the same address shows Discover. Decided in
`lib/supabase/proxy.ts`. Discover is `/discover` for everyone (`app/discover`); old `/?field=…` links go there. An old `/#post-…` link is sent on by a line
in the layout's head script (a server never sees a #). New on the page: the newest papers (`NewPapers.tsx`), one line on what latex is, "free. try it
without an account." The wall, the dots and each demo load late (`Later.tsx`). Half done: nothing. Next: his yes, then `front-door` goes to `main`.

## Sharing an idea, in a box with three looks (dec 29): DONE, on `main`
"change the share an idea to the flow app/mindcorpus style" ("flow" read as Wispr Flow, a guess), then "a white box around it, larger, multiselect, and a
discipline in the text turns its color". `/publish`: one outlined box (off for a day, asked back), words at 40px, and three looks to press: subheading, bold, italic
(`components/calm/RichBox.tsx`; kept in the idea's text as LaTeX, `lib/ideas/rich.ts`, so no SQL; lists and search show plain words); a field's name in them takes its color, as it's typed, in the preview and on Discover
(`lib/fieldWords.ts`, `components/calm/IdeaText.tsx`); a wave of points under it, a column a letter (`components/calm/Voice.tsx`).
Several fields: kept in the idea's own last line, `\fields{biology,physics}` (`splitIdea`, lib/ideas), so no SQL; the first is still in the column.
Half done: nothing. Next: whatever he asks.

## First paper, share pictures, a line of your own (dec 28): DONE, on `main`
- Signing in to publish brings the draft into the account and opens it with `\publish` open (`lib/documents/adopt.ts`, `safeNext`), not the welcome and the library.
- `\publish` asks for the title, name and field itself, and for the line people meet the paper with: typed, or one of its own sentences
  (`hooksOf`). It's kept in the published row's `design.hook`, so no SQL. Discover shows it in the field's color; the share picture and description use it.
- The share picture (`PaperImage`, lib/og/card.tsx): a line in its color, a big title, that line, its own graph or a short equation.
- Signed in with 50 papers: library, dashboard, notifications, settings, \later and the profile looked at, both themes, 1440 and 390. The shelf fits its tallest book now.
- The first publish waits for TeX however slow the line (it gave up after two minutes), says so in the bar, and "cancel" stops it.
- A graph's label typed as `$factor of improvement$` keeps its spaces. His paper gets it once that graph is updated and the paper published again.
Next: maybe serve the TeX files ourselves (the download took 15 s to over 2 min). Half done: nothing.

## Color carried on, and the old top bar in white (dec 28): DONE, on `main`
In color ("looks good"): paper page, footer, search results, profiles, the library's buttons, the tabs over a list. The bigger, colored top bar
was dropped: the old one is back, white instead of grey, the editor's too. The colored one is in git at 7bb6a36.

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
