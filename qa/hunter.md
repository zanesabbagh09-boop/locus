# researcher hunting a paper

Used to arXiv and Google Scholar. Signed out throughout, 1440 wide, black theme; one look at 390. Five targets, each looked for again from one remembered thing:

| target | remembered | steps | found? |
|---|---|---|---|
| Remarks on gene regulatory networks, Noor Petrov, biology, dec 15 | part of the title, "gene regulatory" | 1: type | yes, 2 results |
| The geometry of elliptic curves, Rosa Fontaine, mathematics, jul 14 | the surname ("Fontaine", "Fontainé") | 1: type | yes |
| Limits of matching markets, Mateo Jansen, economics, apr 21 | field and rough date | \discover, economics, scroll to the end, "older"; or /f/economics, "2 more" | yes, by reading dates down a list; typing the date finds nothing |
| Counting spin glasses, Ivo Varga, physics, oct 8 | words of the abstract, "numerically up to" | type, then read through the 10 or more papers it matches (the made-up abstracts repeat) | on the list, not singled out |
| Toward sphere packings, Kofi Castillo, mathematics, may 15 | a phrase in its body, "share no common factor" | none works | no. I'd have given up and gone to Google |

Then on a paper: copied both citations, tried the PDF and the source, looked for its date, versions and citers, and went to the author's other papers. All done except the source (no way to it) and versions (no paper in the test world has more than one, so not tested).

## Findings

1. **One typo and search finds nothing, with no suggestion** (missing; high)
   Discover, search "sphere pakcings" or "eliptic": "% nothing matches". Tried the first twice. Expected the near match, or "did you mean". `lib/search.ts:28` wants each word to be in the post exactly as typed.

2. **Punctuation in the query breaks search** (broken; high)
   `sphere packings` finds 3. `"sphere packings"` in quotes, `packings, sphere`, `sphere, packings` and `sphere-packings` all find nothing. Quotes are the first thing a Scholar user types. `searchTerms` (`lib/search.ts:8`) splits on spaces only, so the quote or comma is part of the word.

3. **Maths only matches with the author's own spacing** (broken; medium)
   `d = 40` finds 12, `d=40` finds nothing. `p^2 + 1` finds 14, `p^2+1` finds nothing. Both twice. Same cause as 2: spaces in formulas aren't evened out on either side.

4. **Some of a paper's body can't be searched, and nothing says so** (missing; medium)
   "share no common factor" is in the proof in Toward sphere packings (it's in the .tex and on the page): 0 results, twice. "54-year-old woman" and "n^2 is even", also body text, do find papers. Only the abstract, the excerpt, section names and the picked-out pieces (statements, equations) are searched (`app/page.tsx`, the `index` memo), so whether a phrase works is luck.

5. **No link to the source anywhere** (missing; medium)
   /p/<slug>/source works and gives the .tex, but nothing on the site points to it: not the paper page, its ⋯ menu (signed out it holds only "sign in to report"), or the feed. The comment in `app/p/[slug]/source/route.ts` still speaks of "the [source] link on Discover"; there is none. I only got it by typing the address. On arXiv it sits next to the PDF.

6. **The APA citation isn't APA** (broken; medium)
   Copied: `Ivo Varga. (2026, October 8). Counting spin glasses. locus, no. 25. http://…`. APA wants `Varga, I. (2026, October 8).` It would be sent back by a journal. `apa()` in `lib/social/cite.ts` uses the name as it's written.

7. **The date in the citation tags can be a day off the page's** (broken; medium)
   Counting spin glasses: the page and the copied APA say oct 8, `citation_publication_date` says 2026/10/09. Same for A new look at spin glasses (dec 4 against 2026/12/05). `scholarDate` (`app/p/[slug]/page.tsx:16`) is in UTC, the page and `cite.ts` use the reader's own clock. So the APA date depends on who copies it, and around new year the BibTeX year and key would too.

8. **No way to go by month or year** (missing; medium)
   Field pages are a flat list: 5 papers, then "3 more ↓". Discover groups by day, but nothing jumps to a month, and "may 2026", "mathematics may" and "2026" all find nothing. Reaching may 2026 on the whole feed took 33 turns of the wheel and a press on "older". Fine at 55 papers, not at 5,000.

9. **Discover's counts are of what's loaded, not of what there is** (confusing; medium)
   Discover says "50 papers, 41 ideas"; press "older" at the bottom and it becomes 55. With economics chosen it says 6 papers where /f/economics says 7, and the missing one is the one I was after. "top" has the same limit: its headline says "top papers all time", but it ranks only what's loaded (from the code: `loadOlder` in `app/page.tsx`; I didn't see a wrong order).

10. **The number beside cite is how many cite it, but pressing it only copies** (confusing; low)
    Toward sphere packings shows cite "1". I pressed it to see who; it offers "copy bibtex" and "copy apa". The citing paper is far down, under "what links here". `components/PostActions.tsx:230`. Picture: ../theorem-shots/finetune/personas/hunter/ph-cite.png

11. **BibTeX is correct but thin** (missing; low)
    `@misc` with author, title, year, howpublished, number, note. It has no month, and the address is only inside `howpublished = {\url{…}}`, which needs the url package and which reference managers may not read as a link; a `url` field would do. (The localhost address in it is only the test world.)

12. **/discover is a 404** (confusing; low)
    The top bar calls the page \discover, so I typed it. It lives at /. The other names I followed match their addresses.

Read in the code, not seen: for papers past the first 50, the accents are taken off what you type but not off what the database compares it with (`serverTerm`, then `ilike` in `searchPublications`). An older paper by a "Müller" would probably not be found by "Müller" or "Muller". No one in the test world has an accent in their name.

Not counted: "↓ .pdf" opened the file in the tab instead of saving it. The test world's storage has no handling for `&download=`, which the button relies on.

## Fine

Titles, words in any order, surnames, and author plus title ("limits of matching markets jansen") work at once, older papers included; accents typed by mistake don't matter; "/" goes to the search box; people show above the results. Every paper has its date, number and page count at the top. /p/<slug>.pdf works, and citation_title, author, date, pdf_url and the rest are all there: in the `<head>` for Googlebot and Zotero, later in the page for an ordinary browser. Who cites it, \lineage, "more by" the author and the author's page are each one press once you've scrolled to them. The search page and cite menu hold up on a phone.

## Last run

Signed out, 1440 in both themes, search, field and cite also at 390. All five targets found, each in one search. "In the repo" means the code there now already differs from the build I used; I read those changes, I didn't run them.
Old findings:
1. typo finds nothing: fixed ("sphere pakcings" and "eliptic" show the near match and say so).
2. quotes, commas, hyphens: fixed.
3. maths spacing: fixed.
4. body text not searched: fixed ("share no common factor" and "contradicts how they were chosen" both find it).
5. no link to the source: fixed (.tex beside ↓ .pdf).
6. APA: fixed ("Varga, I. (2026, October 9).").
7. dates a day apart: fixed (page, APA and tag all say oct 9).
8. no way to a month: fixed (months on /f/<field>, dates on /search; "may 2026" and "may 15" work).
9. Discover counts only what's loaded: **still there**. /?field=economics says "5 papers, 6 ideas", /f/economics "7 papers, 8 ideas"; all of Discover says 50 papers. `tally` in `app/page.tsx` counts the loaded feed.
10. cite's number only copies: fixed (its menu ends in "cited by 1", which goes there).
11. thin BibTeX: fixed (month and url).
12. /discover: fixed (goes to /).

New, still in the repo:
1. **The search page's headline has its descenders cut off** (ugly; medium)
   /search?q=sphere+packings: the p and g end in a flat edge, at 1440 and 390, both themes. The h1 is `locus-head line-clamp-2`, 63px tall for 69px of text; `globals.css` gives a clamped `.locus-title` room below, not a clamped `.locus-head`.
2. **An author's ideas come before their papers** (confusing; low)
   Search "Fontaine": three identical questions, then the two papers. An author match scores the same for both, and the newer goes first. "papers" fixes it, once you think of it.
3. **A paper can't be found by its number** (missing; low)
   Every citation says "locus, no. 4", but "no. 4" gives 48 results and "locus no. 4" 13, with that paper first in neither. The number isn't among the words indexed (`lib/searchIndex.ts`).
4. **"2026-05-15" finds nothing**, though "may 15" does (missing; low). Only the date in words is indexed (`when`, same file).
5. **Every search has the same tab title, "search | locus"** (confusing; low). Several open, or in history, can't be told apart. Fixed `metadata` in `app/search/page.tsx`.
New in this build, already changed in the repo (worth one look after the next build):
6. **Back from a paper to /f/<field> loses the month** (broken; medium). All four times I went back to a field page, the console also had a TypeError from `fieldFromSlug(undefined)`. The month now goes in the address, and the slug may be undefined.
7. **LaTeX leftovers in a result's line** (ugly; medium): "q² &= 2r²", "chosen. 9 ref0 Priya Yilmaz", "See Theorem~,.", "water \& salt".
Not tested: "↓ .pdf" saving a file (I fetched /p/<slug>.pdf, which works), names with accents (nobody has one), "has code" with a match (no paper has any), a field or a search with thousands of papers, anything signed in.
