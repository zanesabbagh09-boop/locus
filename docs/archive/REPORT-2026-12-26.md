# panels-simple: report

Branch `panels-simple`, off `cover-colors`, 26 December 2026. Not pushed. Your database was never written to (pictures were tested with a made-up sign-in inside the test browser).

**The tabs**: `\latex`, `\graphs`, `\cover`, `\chemistry`, `\physics`, `\images`, `\references`, and `\design` behind the toolbar's ⋯. The "+" only ever led to a page in settings that switches chemistry and physics on; now it's a small menu that does it there.

**Look first**: `~/Developer/theorem-shots/panels-simple/all-tabs.png`; `phone/` is 375px, `day/` the day theme, `before/` how they were.

## clicks, for someone new, from a new paper

| the job | before | now |
|---|---|---|
| a graph | 2 | 2 |
| a cover | 2 | 2 |
| a formula in a sentence | not possible in the tab | 5 |
| a reaction | 7 | 4 |
| a molecule | 6 | 5 |
| a force diagram | 6 | 4 |
| a circuit with your own value | 6, and editing its code | 5 |
| a source, cited | 3, and you had to have its BibTeX | 4, from a DOI or a title |
| a picture | 3 | 3 |
| a whole new look | 5 or more, a setting at a time | 3 |

"Before" is counted from the old code; "now" was clicked through in a browser (for the picture, not counting your computer's file window). Two of the clicks in chemistry and physics are switching the tab on, once.

## moved out of sight
- **Forces**: exact angles, lengths, the object and the slope are under "more". The four arrows and the names stay out.
- **Circuits**: the code is under "more". Parts and values are boxes now.
- **Chemistry**: the arrow kinds and what goes over and under them, and the cheat sheets.
- **References**: the BibTeX itself, and "state a result from another paper".
- **Design**: spacing, alignment, paper, orientation, page numbers.
- **Images**: the file's name, its size, and delete.

Nothing was taken away.

## checked
- What each tab writes is the same to the byte for the same choices (`scripts/test-panels.ts` and the older tests), and the code that finds old ones in a paper is the same. Reopened, changed and taken out in a browser: a reaction and a picture. Molecules, diagrams and circuits only through the scripts.
- `scripts/test-papers.ts` compiles everything the tabs insert, in each of `\design`'s four looks.
- Keyboard only: a reaction added, changed and taken out; a force diagram and a circuit added. The other tabs weren't done by keyboard. 375px and the day theme were looked at in pictures, not worked through.
- Types, lint, taste, build, 31 API tests, 26 browser tests.

## decisions for me (panels-simple)
- **Formulas and units in `\physics`** didn't exist, and you said no new kinds of content, so there are none. Searchable formulas with what each letter means would be new: say so if you want them.
- **Looking up a DOI or title is new**, because the box you asked for needs it. locus's server asks Crossref, DataCite and arXiv (about a second for a DOI, up to 6 for a title). I added a line on it to /privacy: read it before this ships.
- **The four looks in `\design`** (classic, book, modern, draft) are mine, made only of settings that were there.
- **A typeset cover** (classic, full-bleed, minimal) still has no preview in the tab before `\insert`; the posters do.

---

# finetune: report

Branch `finetune`, all eleven items, merged into `main` on 26 December 2026. The tag `before-finetune-merge` is `main` as it was before. Your database was never written to.

## in short

- **Gone**: the `\locus` page, "controversial", The Book, reading lists.
- **New**: `\later`, search in the bar and `/search`, a welcome after sign-up, months on field pages, a citation box, `\spark` and the strip of open questions, `\tree`, `/licenses`.
- **Redone**: /about (four things to try), profiles, the end of a paper, every legal page's opening, share pictures.
- **Ten people** used all of it twice in a made-up copy. The table is below.

## open first

On your own server (`npm run dev`), signed in:
1. http://localhost:3000/ and press `\spark`. If nobody has asked a question yet, the strip isn't there.
2. http://localhost:3000/about, all four demos.
3. http://localhost:3000/search?q=loop and then `\filters`.
4. http://localhost:3000/later after pressing the bookmark on something.
5. http://localhost:3000/privacy for the "in short" box, then the eight things to check in section 7.
6. Any paper, scrolled to its end.

Pictures of every page, both sizes and both themes: `~/Developer/theorem-shots/finetune/`.

## the ten, and what came of it

| who | what they found first | the last run |
|---|---|---|
| first-timer | `50%` ate the rest of the paragraph; their email's first half was their public name | 11 of 13 fixed. Their paper went out with a starter's abstract: fixed |
| LaTeX pro | `[margin=1in]{geometry}` never compiled; one unknown `\cite` stopped the paper | 15 of 17. A click in the preamble moved the PDF: fixed |
| reader | links to an idea opened the top of Discover | 8 of 11. Field pages forgot their month: fixed |
| paper hunter | a typo or a comma found nothing | 10 of 12. Ideas came before the paper they're about: fixed |
| idea person | you couldn't build on an idea | all but 2, both fixed since. Nobody told you your question was answered: fixed |
| referee | people they'd blocked could still file reports | most. A reply couldn't answer a reply: fixed |
| phone | the editor left two lines for code | most. `\buildon` made the page wider than the screen: fixed |
| keyboard | no way out of the LaTeX editor | 14 of 19. Opening a question lost the focus: fixed |
| slow laptop | what you typed offline was lost; pages answered nothing for 11 seconds | 11 of 14, and pages answer in 3 to 4 seconds. A save whose answer got lost looked like somebody else's newer copy: fixed. So is Discover's stutter under the pointer (13% slow frames, now 1%) |
| troublemaker | sign out in one tab and a draft leaked into the browser | most. Nobody got at a draft, no script ran. Opening a draft saved it again: fixed |

The full lists are in `qa/`, ranked in `qa/SUMMARY.md`.

## SQL waiting for you

Ten files in MIGRATIONS-TODO.md, in order, each safe to run twice. **If you only run one, run number 7**: until then, ideas and notes already posted show the first half of their writer's email. New this time: 7 (names), 8 (blocks), 9 (editing, ideas on ideas), 10 (real dates).

## what's left

- **Only you can test**: a real phone, Safari, a real screen reader, Google sign-in, two-factor, real email.
- A paper's own type is small on a phone until you zoom. The PDF is what it is; a reading view would be a new thing to build.
- A paper read aloud is one run of words, with no headings.
- The editor's panel labels still look like code, and `\prime` and `\crest` on profiles aren't explained.
- Opening an existing paper in a new browser downloads the 60 MB TeX engine by itself.
- Papers can't be found by their number ("no. 4").
- On Discover, "top papers all time" only ranks what has loaded: the newest page of papers and ideas, plus whatever "older" adds. An older favorite is missing until then. `/search` sorted by top looks at the newest 1,000 papers.
- An endless loop, once fixed, waits for your next key or `\stop`.
- On a very slow line the first PDF in a new browser took about 4 minutes, nearly all of it TeX downloading (measured once).
- Your photo shows as a letter for up to 2 seconds on a slow line, and a paper asks the database for some of its lists twice.
- Small targets remain: the settings' color squares, some editor tools.
- Every CI run on GitHub up to 12 December failed at the type check. That's fixed here (`next typegen` runs first); the merge is its first run since.

---

The details, item by item.

## 0. the `\locus` page is gone
- Deleted: the route, everything only it used in `lib/locus/` and `components/locus/`, its tests, the level system, its share pictures, its step on /about, its links on profiles and papers, `\locus` in the bar, the phone menu, the command line, the keys (`g l`) and the sitemap.
- `/locus` with any query and `/garden` open your profile, or Discover signed out (`lib/supabase/proxy.ts`).
- Stays: Discover and its cloud, the dot kit, /about's rose, the name, the mark. `lib/locus/` is what Discover, profiles, field pages and the gazette read with.
- Publishing leaves you in the editor with a link to the paper again.
- Checked: `test:db` 143, `test:api` 31, `test:e2e` 25, `test:privacy` 13, every internal link crawled (55 pages, no 404, no console errors).

## 1. removals
- "controversial" is out of Discover's orders; an old link to it shows newest.
- The Book (`/book`), reading lists (`/lists`, `/l/…`) and everything only they used are deleted. Their addresses open `\later`.
- The tables `reading_lists` and `reading_list_items` stay in the database, untouched. The first has no rows today.
- The honor "A Page in The Book" is now "An Upvoted Theorem", earned the same way.

## 2. read later
- A bookmark on every paper and idea: Discover, search, the paper page, profiles, field pages. `l` does the same on a focused row; `j` and `k` step through rows, enter opens one.
- `\later` is in the bar and the phone menu (`g l`). Newest saved first, by field, grey once opened, "mark unread", "remove" with an undo.
- Stored in the `saves` table, which was already there, so there's no SQL to run. Signed out it's kept in the browser and moves into the account at the next sign-in.
- The library's "read later" tab is gone: `\later` is the same list.
- Tried signed in and out, in the test world.

## 3. ten people in a test world

A copy of the site on this machine against a made-up database (`qa/world/`), with a guard that stops if it's built against yours. Ten reports, ranked in `qa/SUMMARY.md`. Pictures: `../theorem-shots/finetune/personas/`.

## 4. what got fixed (numbers from qa/SUMMARY.md)

- **A1. Your email's first half was your public name** on ideas, margin notes and reports, for anyone whose sign-in had no full name. The site now uses the name they chose, or asks for one right there. **Old posts still show it until you run `20261226000000_signed_names.sql`** (number 7 in MIGRATIONS-TODO.md, needs none of the others).
- **A5. Comment and reply put you in the box.** Before, typing a "c" threw you out to a new paper.
- **A2, A3, A4. Drafts don't leak or get lost.** Sign out in another tab and an open draft stops saving (it used to slip into that browser for the next person). Two tabs can't overwrite each other: one catches up, or asks which copy to keep. With no connection it says so, keeps trying, and warns before you close the tab.
- **A6. Blocks cover reports and margin notes**, once you run `20261226000100_blocks_everywhere.sql` (it needs number 3).
- **A7. `50% of the time`** no longer vanishes without a word: the editor marks it, with lists typed as dashes and `\ref`s to nothing (which also covers part of C1 and C10).
- **A8. Enter ends the line.** Ordinary words aren't suggested any more, only LaTeX.
- **A10. A compile that never ends** gets a `\stop` after 8 seconds, and fixing the text is enough by itself.
- **A9. A published abstract keeps its maths**: the paper's own macros are spelled out, and theorems that use them get their cards again (C25). Papers already out fix themselves the next time they're updated.
- **B1, B2. Links land.** A link to an idea opens the paper it's folded under, or fetches it if it's older than the feed. Notifications open the discussion, and a paper's `#discussion` stays put while its pages load.
- **B3. "update publication" waits for the preview**, so pressing it right after an edit works. Old messages go once they stop being true.
- **B4. Publishing, sharing and building on a paper say so**, with a link to it.
- **B12. An idea on an older paper shows on its own day** in Discover, not hidden under the old paper.
- **B6. What the source says about the page wins**: `\usepackage[margin=1in]{geometry}` compiles, and `[11pt]`, `[a4paper]`, `\geometry{…}` and hand-set lengths do what they say. \design and the toolbar show "set in your LaTeX" for those.
- **B7. An unknown `\cite` prints as [?]** instead of stopping the paper. (A one-line change to the engine's worker, made by `scripts/copy-workers.mjs`, which stops loudly if a new engine version moves that line.)
- **B9. Contents are numbered as the paper is**, with subsections, \appendix and unnumbered ones right, and pressing one goes to the heading itself. The map's numbers match.
- **B10. Slow lines**: 10 fonts first instead of 27. On a throttled line (1.6 Mbps, 4x slower CPU) Discover answers at 3.8 s and sign-in at 3.0; the persona, on its own slow setting, had measured 11 to 12. The wordmark is an outline now, so it needs no font.
- **B11. What you type before a page wakes is kept** in Discover's search and on sign-in.
- **B8. `\texttt`, `\url` and verbatim** compile in Times, Charter and Helvetica.
- **B14, B15, C21, C22. The keyboard**: Escape then Tab leaves the LaTeX editor. Menus take the arrows; \replay, \present and the command line keep the focus and give it back. When what you're on is removed, the focus goes to what's next to it. The paper's map is reachable, the editor's boxes have names, `u` presses "undo", and one-letter keys can be turned off on the "?" sheet.
- **C7. Citations**: real APA ("Varga, I."), BibTeX with a month and url, a third one in words, and "cited by n" in the same menu. The date is the same on the page, in the citation and for Google Scholar.
- **C10. Compile errors** name the real culprit: inside a macro, an environment that's never closed (and where it opens), the right line for a package, microtype with T1, an invisible character, an empty paper. `scripts/test-errors.ts` checks them with the real engine.
- **C11. Titles** with `_`, `^`, `$5`, a stray brace, Greek letters or invisible characters compile. What LaTeX can't print at all (Hebrew, emoji) gets an error that says it's the title.
- **C12, C13, C16. Comments**: long words wrap, links can be pressed, deleting says how many replies go with it, and a double click on the bin deletes nothing.
- **C14 (part). Said out loud**: the comment and margin boxes say they're public. A vote or follow that's refused or fails says why.
- **C17 to C20. Phones**: \present has its way out. The editor keeps its height for writing (one tool button, and with the keyboard up or on its side the rest steps aside). A paper opens on its text edge to edge, and zooms to 400%. \menu closes on a tap outside; tooltips don't stick.
- **C23, C26. Loading**: the TeX engine waits until the editor is up, and your words show while it comes. On a phone or a slow line it isn't fetched until you change something or press \compile.
- **C24. Offline** says "you're offline", keeps what you typed, and doesn't take you for signed out.
- **B13. Ideas build on ideas.** The same button as on a paper. It works today: the link is a last line in the idea's own text, taken off before anyone sees it.
- **C14. Margin notes and referee reports can be reported.** Until you run SQL number 9 it reaches you as a report on the paper, with the note named in the reason.
- **C15. Notices** when somebody writes in your margins, and when an author answers your report. No SQL needed.
- **C16. Editing.** A referee can change their report until the author has answered. Comments and ideas get an edit button **once you run `20261226000200_editing_and_threads.sql`** (number 9, needs number 3); until then it stays hidden.
- **C27. Your draft's id can't be used against you**: the site only looks at your own papers now. The same SQL stops the fake row itself.
- **D. The small ones**: no cut-off descenders, nothing under 12px, field names in the phone footer, `/publish` opens on the idea when that's what you pressed (and remembers the field you came from), \publish says to fix the error or shorten the title first, names like "admin" can't be usernames, invisible characters don't count as writing, the "?" sheet knows the editor's keys, `/discover` works, cut-off links and bad document addresses say so, and the top bar no longer jumps.

## 5. friendlier (and C1 to C5 from the ten)

- **`/welcome`**, once, right after a new account's first sign-in: the fields you read, three people to follow, a first paper from a template. Skip goes on to wherever you were headed. The name is asked there too, if the sign-in came without one.
- **Two new templates**, also in `/templates`: a short note, and an essay with a graph you can edit. Every template is now compiled by `scripts/test-papers.ts`.
- **The editor's first open**: "Begin writing…" is already selected, so typing replaces it. One line says where to write and what \publish does, until "got it". Two buttons, list and formula. Each panel's tab says what it's for.
- **Dashes typed as a list** get a "make it a list" button. `2^(n/3)` and `x^10`, which print wrong without an error, are pointed out with the right spelling.
- **Profiles**: name, bio, fields, a big follow, the follower count, then the papers. The numbers, calendar, "who they build on" and honors moved under them; nothing was removed.
- **Papers** say how long they take to read, and end with read later and \buildon (the box opens there, not back at the top).
- **\following** with nobody in it offers three people. A day's papers come before its ideas. The gazette email puts the people you follow first (it's still switched off).
- **ⓘ** on publish, compile, cite and build on, one sentence each.
- **Signed out**, the front page says what locus is in one line, and \about is in the bar.

## 6. findable

- **Search in the bar, on every page.** "/" puts the cursor there. People, papers and ideas show as you type; ↵ opens all of them. On a phone it's a magnifying glass beside \menu.
- **`/search`**: sort (relevance, newest, top), papers or ideas, field with counts, and under \filters a date range, an author, has figures, has code. All of it is in the address, so a search can be sent to someone.
- It reads titles, authors, abstracts, cover keywords, fields, dates ("may 2026") and each paper's whole text. A typo finds the nearest word. Quotes, commas, hyphens, accents and the spaces in a formula don't matter.
- **Field pages**: a line on what the field is, this week's papers, every month with its count, and its ideas.
- **Papers**: a citation box at the end (bibtex, apa, in words), `.tex` beside `.pdf`, "updated" leads to the versions.
- The index is in the server's memory: the newest 1,000 papers and their text. Past that it should move into the database.

## 7. /about, and the legal pages

- **/about** is now one line on what locus is and four things to try: compile, graphs, publish, build on. The last two are new and can be pressed (nothing is sent). The rose is bigger and out of its box. \create at the top and the bottom.
- **Off /about**: the \design demo, the list of rooms, the long foldouts. `components/about/DesignDemo.tsx` (with `app/about/typefaces.ts` and `app/about/fonts`) is still in the repo, unused. Say so and I'll delete it.
- **Legal pages** open with an "in short" box, then the contents and the full text, word for word as it was. **/licenses** is new: what a paper's license lets people do, and what locus is built from. It's in the footer.

**For you to check on the legal pages** (I changed none of it, and I'm not a lawyer):
1. Privacy, "\yourname", says someone signed up by email is shown by the part of their address before the @. That isn't true any more: locus asks for a name instead. Suggested: "On ideas, comments, margin notes and reports it's the name on your profile. If you haven't given one, we ask before you post."
2. Copyright: no agent is registered with the U.S. Copyright Office yet, and the page says it's under way. The protection the page is about depends on that registration.
3. Nothing says who runs locus: no person's or company's name, no country, no postal address.
4. Terms: no governing law, and no word on where a dispute would be heard.
5. Privacy has no part for readers in the EU or UK (legal grounds, where data is stored, how to complain to a regulator).
6. Backups and logs are kept for "a short time". No number.
7. Terms and privacy both mention lists. Reading lists are gone, but the ones people made are still in the database.
8. Terms ask for a parent's agreement under 18. Sign-up only asks if you're 13.

## 8. sparks: one idea leads to another

- **On a feed row**: a thin line of dots. Left of the big dot is what it builds on, right is what it sparked. Press it to see the chain, with \tree under it.
- **Over the feed**: "% just sparked", the \spark button, and one strip of questions nobody has answered.
- **Answer with a paper**: opens a paper that already cites the question. Publish it and the two are joined, and the question leaves the strip. No database change: the link is kept in the column that already holds a paper's citations.
- **\tree** (was \lineage) now follows ideas on ideas, and questions up from the papers that answer them.
- **At the end of a paper**: "% what would you add?" with \buildon, then three papers close to it by topic.
- **Inside a paper**: the number of a cited locus paper is a link, with a preview when you point at it. A paper's own links work now too. They didn't before.
- **An old bug, fixed**: "cite it in a new paper" never compiled, because the citation uses \url and the starter paper doesn't load it. Any BibTeX with \url works now.
- Not built: a tree page for an idea by itself. Its chain opens on Discover.

## 9. small touches

- **Share pictures** redrawn to look like the site: a dot rose for locus itself, and new ones for every field and every person. They still had the old serif type and a colored left bar.
- **Keys**: b builds on the row you're on, s is \spark. Both are on the ? sheet.
- **Titles** in the tab are all lowercase. **Dates** are written one way, on previews and embeds too.
- **Your own empty profile** offers \create and \idea.
- **\settings** no longer jumps as it loads (0.14 before, nothing measurable now). Every other page is under 0.03.
- Toasts, the rose loader and reading times came with items 2 to 6. I checked for stray spinners and found none.

## 10. checked at the end

On the finished code:
- Types, lint and taste are clean, and it builds.
- `test:db` 213, `test:privacy` 14, `test:api` 31, `test:e2e` 26, all pass. So do the real papers, the compile errors and the ten small script tests.
- 63 pages crawled on your data, reads only: no dead link, no console error but the seven columns and functions that wait for SQL 1, 3, 5 and 9.
- 160 pictures in the made-up copy: no page scrolls sideways.
- `test:levels` went with the `\locus` page.
- After the ten went round again I fixed what they found and tested the main fixes with scripts in a browser. Some of the small ones were only checked in the code, and the ten didn't go round a third time.

## decisions for me

From `graphs-simple` (dec 26, not merged):
- **Discover still draws a paper's graph in points**, whatever its style: Discover is not to be restyled. The paper page and the PDF have the new style.
- The "★ on discover" switch went with the rest of the panel. The first graph you insert in a paper is the one shown beside it.
- Your figure ran 15pt past the right margin. Ours is that much narrower, so it fits the text. Everything else matches.
- With 0 to 365 the x axis says 0, 90, 180, 270, 365, as you had it by hand.
- A paper with graphs has a row of names over the preview (figure 1, figure 2, + new). It isn't on your list, but without it there's no way to get back to a figure. No graphs, no row.
- Deleting a graph is deleting its figure in the LaTeX.
- `\download` hands over the PDF on screen, even if you've typed since (publishing waits for the new one). It always did. Want it to wait too?
- `\ref` in a caption shows as ?? in the preview only. It's right in the paper.
- /about's `\graphs` demo and the coffee template now use the new style. /about no longer says "2D or 3D".

From the big pass:
- **Dates are UTC everywhere** (like arXiv), so a paper has one date for everybody. Posting at 8pm in New York shows as the next day.
- In a paper, its own LaTeX now beats \design for type size, paper and margins (it already did for the title). Before, \design won and nothing said so. A draft whose source says `[11pt]` but was set at 12 will come out at 11 next time it compiles; published PDFs don't change.
- Somebody you block can't write anything new on your papers, but a report they'd already filed stays, and only they can withdraw it. Letting an author remove reports would let them hide bad reviews. Say so if you want it anyway.
- `/privacy` now also says this browser keeps what you saved to read later while signed out. That's the one factual change to it, besides the date and "reading lists" going.
- `/api/locus` stays: the switched-off gazette reads from it.
- `20261204000000_garden.sql` is now `…_lists.sql` (same version number, same SQL).
- PRODUCT.md's positioning had "one shared map" as a fourth point. It's gone with the page.
- The archived report had its `\locus` sections cut. The original is in git at `4ae52f9`.
- The half-built rings were never committed. A patch is in `~/Developer/theorem-shots/locus-rings/unfinished-rings.patch`.
- `refs/locus/` (your pictures, not in git) is untouched.
- Follow is a word on a profile and in lists, and still the small icon beside an author's name on their paper.
- Until `user_settings` exists (SQL number 3), the fields picked in the welcome are kept in that browser only.
- An address that doesn't exist shows the 404 page, but answers with status 200 on the pages that are built ahead. Fixing that means giving up the instant first paint, so I left it.
- Discover had its own search box; now that search is in the bar, I took that one out. Old `/?q=` links open `/search`.
- A `\title` written in the LaTeX is now the paper's title on the site too. Before, the box beside the editor won, and the two could differ.
- `\lineage` is called `\tree` now. "More in this field" at the end of a paper became three papers close to it by topic. Look at whether those are really close on your own papers; I could only try it on made-up ones.
- A comment can answer a reply ("to Ada"), one level deep on the page.
- When a paper answers a question, that's kept in the paper's `cites` as `post-<the idea's id>`. No new column.
- People you mute are now gone from field pages, `\tree`, margin notes and reports, not only from Discover.
- Somebody else's title or question is cleaned before it goes into your references: an emoji or a broken formula in it is left out instead of stopping your paper.
- `/seminars` answers 404 now, like the other things switched off in `lib/features.ts`. It was open.
