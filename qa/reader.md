# the reader

Came to read, never to write. Signed out: Discover by newest and top, by field, six searches, papers read down to "next", field pages, one save. Then signed in: three profiles, two follows, \following, saves from Discover, a paper, a profile and a field page, and everything \later does. Night and day at 1440, and a look at a phone (390, night).

Got everywhere except one place: an idea listed under a paper can't be opened.

Pictures are in `../theorem-shots/finetune/personas/reader/`.

## Findings

1. **A link to an idea that builds on a paper goes nowhere** (broken; high)
   On a paper, "what links here", press an idea (tried on Bounds for elliptic curves and Limits of moral judgement, and again by loading the link cold). It opens Discover at the top of the feed with nothing lit up. Expected the idea.
   Cause: Discover folds these ideas under "2 ideas build on it +", so the row isn't on the page until that's opened (checked: folded, not there; opened, there). `pickPost` in `app/page.tsx:328` draws all the rows and clears the filters but never opens the fold. Profiles ("who they build on"), field clouds, \later and notifications use the same `/#post-` links, so they should fail the same way for a folded idea; I only pressed the ones on papers. A saved idea that isn't folded opens fine from \later.
   `idea-link.png`, `idea-link-reload.png`

2. **The contents beside a paper number the sections wrong** (broken; medium)
   Limits of moral judgement: the paper says 1 Vector spaces, 1.1 Subspaces, 2 Linear maps, 3 Graph. The contents say 1, 2 subspaces, 3 linear maps, 4 graph. Toward learned indexes: "4 discussion" is section 3 in the paper. The map at the top of the same page counts them right, so one page says both 3 and 4 sections.
   Cause: `extractSections` (`lib/publications/index.ts:153`) puts subsections and unnumbered headings in one flat list, and `app/p/[slug]/ReadingPage.tsx:414` numbers it 1, 2, 3.
   `sec-limits.png`, `sec-toward.png`

3. **Letters that hang down are cut off in Discover's titles** (ugly; medium)
   The g in "spin glasses" and "coral bleaching" is sliced flat, in both themes. The same titles are whole on the paper page, profiles and \later.
   Cause: `line-clamp-4` hides what overflows (`components/Feed.tsx:149`) and `.locus-title` has a line height of 1.02 (`app/globals.css:478`): the box is 44px, the text needs 48.
   `clip.png`

4. **Pressing a section in the contents only goes to its page** (confusing; medium)
   Toward learned indexes: "introduction" and "conclusion" both stop at exactly the same place, the top of page 1. On these short papers nearly everything is "p. 1", so most of the contents do the same thing.
   Cause: the links are `#page-N` (`ReadingPage.tsx:421`).
   `contents.png`

5. **Following nobody offers \create** (confusing; medium)
   \following with no follows says "nothing from people you follow yet", and the only way on is \create. A reader needs people or papers, not a blank document. `app/page.tsx:713`.
   `following0.png`

6. **On a profile, follow is the faintest button** (confusing; medium)
   Follow is a small grey icon with no word until you point at it. "mute" and "block" are boxed words in the same row. I came to follow and saw those first.
   `u0.png`, `u0-followed.png`

7. **An author's papers are two screens down their profile** (confusing; medium)
   At 1440 by 900 Hana Moreau's list starts about 1,800px down, after the facts, year chart, counts, calendar, "who they build on" and honors. There's also a large empty space on the left under \crest.
   `u0-full.png`

8. **Going back to a field page folds its list again** (confusing; low)
   /f/physics, "3 more", open a paper, back: the scroll position is kept but the extra rows are gone. The count of rows is only in the page's memory (`app/f/[field]/FieldPage.tsx:57`).

9. **Going back to a field page throws an error in the console** (broken; low)
   Same steps without "3 more", twice out of twice: "Cannot read properties of undefined (reading 'toLowerCase')". The page still shows properly. It comes from `fieldFromSlug` (`lib/fields.ts:14`); most likely `useParams()` has no field for a moment (`FieldPage.tsx:45`), which I didn't prove.

10. **Preview frames change after they're drawn** (ugly; low)
    On Discover, a frame first says "5 sections" with names, then "2 pp, 4 sections" without them. On a phone the frame is in the row, so rows change height as they fill in (478 to 646px for one). Chrome recorded no jump of what was on screen; I couldn't check Safari.

11. **"1 pp"** (ugly; low)
    One-page papers say "1 pp, 3 sections". `components/Feed.tsx:114`, `components/dots/DotGlyph.tsx:124`.
    `w-home.png`

## Fine

- Maths is typeset everywhere I looked: abstracts, ideas, comments, "what links here", \later. No title in this world has maths in it, so titles are untested.
- Lines are a good length, and the pdf reads well in the page: its bar and the contents stay with you.
- Back to Discover from deep in the feed (7,200px) lands on the same spot. Order, field and search are in the address and order and field survive a reload.
- Search finds papers, people and words in abstracts, and says plainly when there's nothing.
- \following showed only the two people I followed.
- \later did all of it: grey once opened, mark unread, filter, remove, undo, and the empty line. A save made signed out was still there after signing in, in the same browser.
- Pressing upvote signed out brings you back to the paper after signing in.
- Almost nothing moves as desktop pages load (0.0003 at most, on Discover and /f/physics). No sideways scroll on a phone.
- Day looks as finished as night on the feed, a paper, a profile and a field page.

## Last run

Dec 26, signed out and as two new accounts, 1440 both themes, a look at 390 in white. Pictures: `/private/tmp/claude-501/s/767016195587/scratchpad/last/reader/`.

Old findings:
1. Links to folded ideas: fixed (three from one paper, pressed and loaded cold; the fold opens and the idea is on screen).
2. Section numbers in the contents: fixed (1, 1.1, 2, 3, and an unnumbered one has none).
3. Cut-off letters in titles: fixed.
4. Contents only going to the page: fixed, each section has its own stop.
5. Following nobody: fixed, three people to follow.
6. Faint follow button: fixed.
7. Papers far down a profile: fixed, they come first.
8. Field page forgets its list on back: **still there**, now with months. /f/psychology, "nov 2026", open a paper, back: "new this week" again, at the top. Twice of twice. The month is only in memory (`FieldPage.tsx:58`), not in the address.
9. Console error going back to a field page: **still there**, every time (`fieldFromSlug`, `lib/fields.ts`: the slug is undefined).
10. Frames changing after they're drawn: not seen (first eight rows on a phone kept their height from 0.5s to 4.5s). Rows further down not measured.
11. "1 pp": fixed, "1 page".

New:
1. **A profile's field counts don't match its papers** (confusing; medium)
   Priya Yilmaz, papers 6: the fields say biology 2, but press it and it's "% no papers in biology yet". The numbers count papers and ideas together (10 in all) on every tab. `ProfilePage.tsx:289`. `u.png`, `u-biology.png`
2. **Openings have holes where references were** (ugly; medium)
   With no abstract, "it opens" and Discover show "See Theorem,." and "after and, by. See Section. Done." Graph Then Publish, A Plain Citing Paper. `feed.png`, `ph-cite.png`
3. **Search results show raw table and bibliography code** (ugly; low)
   "spin gl" and "spin glasses", last result: "ccc L (m) & T (s) & T²" and "9 ref0 Ivo Varga…". `wordsOf` in `lib/searchIndex.ts` drops `\begin{tabular}` but not its `{ccc}`, nor `&`, nor the keys of `\bibitem`.
4. **\tree's list disagrees with its drawing** (confusing; low)
   The drawing puts what a paper stands on above it and draws ideas as rings, and says so. The list under it is newest first, so what it stands on is below, and ideas are full dots. `ArcList` can draw rings; the tree's list shows none. `tree-directed-graphs-0a90.png`
5. **An empty \tree still draws everything** (ugly; low)
   Graph Then Publish: "0 ancestors, 0 descendants", one dot in a box, a key to rings and lines that aren't there, and "all of it, newest first" over nothing. `tree-graph-then-publish-80c3.png`
6. **Console error when leaving a paper by a [2]** (broken; low)
   A Plain Citing Paper, press [2], back: "[PaperPages] page 1 … reading 'sendWithPromise'", four of four. Nothing looks wrong; the page comes back where it was. Not traced.

Can't judge here: "close to this one" is often the same author on another subject (49 of 90 over 30 papers), and "Toward learned indexes" doesn't list either "Remarks on learned indexes". The seed gives papers the same template text, and by its numbering that goes with the author, so it may only be this world. Worth a look with real papers: body words can outweigh the title (`weights`, `lib/searchIndex.ts`).

Fine: search from the bar with the keyboard, the [2] preview by mouse and by Tab, spark lines, following, /later (read, mark unread, remove, undo), no sideways scroll at 390.
