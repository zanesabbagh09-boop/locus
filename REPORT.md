# finetune: report (in progress)

Branch `finetune`. Nothing pushed, `main` untouched, no database written to.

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
- Not tried signed in yet: that waits for the test world (item 3).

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

## decisions for me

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
