# slow

An old laptop on a bad line: 1.6 Mbps down, 750 kbps up, 150 ms, processor slowed 4 times (checked: the same loop took 96 ms instead of 23). Loaded every main page cold and again warm, scrolled Discover to the end, searched, opened a paper and went back, wrote, compiled and published a short paper, and cut the line while reading, commenting, typing and publishing. Got there, but every first visit is a picture of a page for ten seconds, and a sentence typed offline was lost.

## The numbers

Better of two or more runs, except /create, which ran once. Times in seconds. "reacts" is when React takes hold of the page's buttons; on Discover the theme button, pressed over and over, first answered at 12.1.

| page | first paint | largest paint | shift | reacts | tasks over 200 ms | requests | KB | JavaScript | fonts |
|---|---|---|---|---|---|---|---|---|---|
| / cold | 1.2 | 1.2 | 0.002 | **11.6** | 0 | 100 | 2474 | 35 files, 547 KB | 31 files, 1751 KB |
| paper cold | 1.6 | 1.6 | 0.003 | **11.8** | 0 | 153 | 3127 | 42, 732 KB | 27, 1696 KB |
| profile cold | 1.6 | 1.6 | 0.002 | **11.5** | 0 | 111 | 2434 | 38, 594 KB | 27, 1696 KB |
| /f/physics cold | 1.5 | 1.5 | 0.001 | **11.5** | 0 | 95 | 2450 | 41, 614 KB | 27, 1696 KB |
| /about cold | 1.6 | 1.6 | 0.001 | **11.7** | 0 | 83 | 2378 | 32, 510 KB | 32, 1760 KB |
| /later cold | 1.2 | 1.2 | 0.017 | **11.3** | 0 | 91 | 2351 | 34, 523 KB | 27, 1696 KB |
| /sign-in cold | 1.2 | 1.2 | 0.001 | **11.0** | 0 | 91 | 2351 | 34, 523 KB | 27, 1696 KB |
| /create cold | 1.2 | 14.3 | 0.002 | **11.0** | 0 | 198 | 3214 and the engine | 54, 746 KB | 27, 1696 KB |
| a draft cold | 1.3 | 12.3 (its text: 29.6) | 0.04 | **12.0** | 1 (409 ms) | 116 | 3828 and the engine | 45, 1403 KB | 27, 1696 KB |
| / warm | 0.3 | 0.3 | 0 | 0.4 | 0 | 30 | 146 | 0 | 0 |
| paper warm | 0.3 | 0.6 | 0.003 | 0.6 | 0 | 83 | 670 | 0 | 0 |
| /f/physics warm | 0.3 | 0.6 | 0.104 | 0.6 | 0 | 29 | 127 | 0 | 0 |
| /about warm | 0.3 | 0.3 | 0 | 0.5 | 0 | 17 | 81 | 0 | 0 |
| /later warm | 0.3 | 0.3 | 0.017 | 0.4 | 0 | 28 | 104 | 0 | 0 |
| /sign-in warm | 0.3 | 0.3 | 0 | 0.4 | 0 | 28 | 104 | 0 | 0 |
| a draft warm | 0.6 | 2.4 | 0.172 | 0.6 | 0 | 27 | 66 | 0 | 0 |

Scrolling Discover to the end (about 20 s, 34,400 px): 14.5 to 15.3% of frames over 50 ms, worst 133 to 162 ms, the same the second time with nothing left to load. No task over 200 ms.

Biggest JavaScript, compressed: KaTeX 84 KB on every page, sign-in and /about too; React and Next 72 + 32 KB; Supabase 61 KB; pdf.js 131 KB on a paper, and its worker (380 KB) on top; Monaco 721 KB in the editor, from cdn.jsdelivr.net.

How far to trust it. "Warm" is a stand-in: the test browser turns its own cache off, so files marked immutable were answered from memory. Real warm loads read the disk and will be a little slower. The /create warm run came before Monaco was in that stand-in, so it's left out; profile warm wasn't measured with it either. pdf.js's worker and the engine's worker aren't in the KB. The site here speaks HTTP/1.1; a live host with HTTP/2 will order files differently, but the bytes are the same.

## Findings

1. **What you type offline in a draft is lost, and the bar says "saving" the whole time** (broken; high)
   Signed in, open a draft, lose the line, type a sentence, get the line back, stop typing. Twelve seconds later: still "saving", and no try to save was made. Reload: the sentence is gone, with no warning on leaving. Twice out of twice. One more keystroke after the line is back saves everything, so it only bites when you stop. Expected: it says it's offline, tries again by itself, and warns before leaving.
   Cause: `app/documents/[id]/page.tsx` 315 to 324, the autosave awaits `documentStore.save` with no catch and no retry; nothing in the repo listens for `online` or `beforeunload`.
   Pictures: `../theorem-shots/finetune/personas/slow/oe-1.png`, `oe-2.png`, `oe-3.png` (same folder)

2. **For ten seconds after a page shows up, nothing on it works** (slow; high)
   Every page, first visit. It's painted at 1.2 to 1.6 s and looks finished; buttons answer at 11 to 12 s. Nothing says so. 27 fonts (1.7 MB) are preloaded on every page and arrive ahead of the 520 KB of JavaScript. Discover had used 7 of them. Tried with fonts blocked in the browser: without the seven Computer Modern files it reacts at 5.2 s, without any at 2.9 s.
   Cause: `app/layout.tsx` 20 to 54: four families, all weights and both latin and latin-ext, with preload left on. `app/about/typefaces.ts` already turns it off for its own.

3. **Sign-in filled in early gets stuck** (broken; high)
   Cold /sign-in, tick "I'm 13 or older", type the email, press Enter before 11 s. Nothing happens. Once the page wakes up, the box is still ticked and the email still there, but both buttons are gray and stay gray. Typing in the email again doesn't help; only unticking and ticking does. Twice out of twice.
   Cause: `app/sign-in/page.tsx` 174, 191, 210: the tick made before React took over never reaches `agreed`.
   Picture: `press-signin-late.png`

4. **Search typed early is wiped** (broken; medium)
   Cold Discover, type "bread" at 2 s. At about 12 s the box empties itself and the feed never searched. Twice out of twice ("spin glasses" too). Same cause as 3: a box React controls, in `components/SearchBox.tsx`.
   Picture: `press-search-early.png`

5. **Discover stutters when the pointer is over the feed** (slow; medium)
   With the mouse over the posts, 13 to 13.6% of frames go over 50 ms and there are 29 long tasks in 6 s, about 90 ms each, one for each row the pointer crosses. With the mouse at the edge of the window: 0.6 to 0.9%, and none. Twice each.
   Cause: crossing a row changes `hot`, and the whole cloud (26,000 points) is built again, even far off screen. `app/page.tsx` 575 makes a new `things` on every render, 113 lets it through when `hot` changes, and `components/dots/Field.tsx` 68 to 71 rebuilds on a new `points`.

6. **A draft's own text takes 30 s to show up** (slow; high)
   Cold, a 20-line draft: the side panel is there at 1.3 s, the text at 29.6 s. Monaco (721 KB) alone took 16 s because the TeX engine was downloading beside it. That the engine starts early is known; that it holds back your words is the new part. The words are there long before the editor is and could be shown as plain text.

7. **Publishing offline says "Sign in to publish."** (confusing; medium)
   Signed in, press "publish now" with the line cut. Nothing is lost, and pressing again once it's back published in 3.4 s. But the message is wrong, and it sends you off to sign in.
   Cause: `lib/publications/index.ts` 495 to 497 takes a failed `getUser()` for signed out. Seen once: a second try, updating the paper, was stopped earlier by "The preview is still updating", so it never got that far.
   Picture: `pb-2.png`

8. **The top bar says "sign in" after one page opened offline, and keeps saying it** (confusing; medium)
   Signed in, line cut, press \later: your photo turns into "sign in". Six seconds after the line is back it's still there. Seen twice. Same mix-up as 7, in `components/BarAccount.tsx` 19 to 20.
   Pictures: `ol-1.png`, `ol-2.png`

9. **An upvote that fails takes itself back without a word** (confusing; medium)
   Offline, press upvote on a paper or in the feed: it's 0 again before you've looked, and no line at the bottom says why. `app/page.tsx` 316 and `app/p/[slug]/ReadingPage.tsx` 145 catch the error and drop it; `say()` is there for this.

10. **A discussion opened offline tells you to set your public name** (confusing; medium)
    In the feed, offline, press the comment button on a paper with one comment, with a name already set. It says "set your public name in \settings first" under a loader that was still going 6 s later. Done once; the cause is plain in `components/Discussion.tsx` 70, where a failed name is the same as no name. By the code (69) a list that fails would also end as an empty discussion; I didn't see that happen.
    Picture: `ol-3.png`

11. **A comment sent offline says "TypeError: Failed to fetch"** (confusing; low)
    The words stay in the box and send fine afterwards, which is right. The message is the browser's own, not the site's. `components/Discussion.tsx` 93 to 94.
    Picture: `oc-3.png`

12. **A paper's first page takes more than 19 s** (slow; medium)
    Cold, the title is there at 1.6 s, but no page of the PDF was drawn at 19 s; it was at 24 s. The PDF (440 KB) isn't asked for until 15 s, once everything else is done. Before that the page also asks for the paper's whole source (78 KB), and for what's built on it twice.

13. **The editor's loader is Monaco's own "Loading..."** (ugly; low)
    In the middle of the editor, for up to 28 s, in white with a capital, beside a rose that is drawing itself in the pane next to it. The `<Editor>` in `app/documents/[id]/page.tsx` 1314 has no `loading`.
    Picture: `draft-16000.png`

14. **Small jumps when a page wakes up** (ugly; low)
    "sign in" appears at 11 to 12 s and pushes \create and the rest 33 px left, away from where you were about to press. A paper's date changes from dec 26 to dec 25 (the server's day, then yours: `app/p/[slug]/ReadingPage.tsx` 70). On a warm /f/physics the footer jumps (0.10), and on a warm draft the text does (0.13).

## Fine

Titles paint fast everywhere, even cold. Search answers in 0.7 s once the page is awake. Opening a paper from the feed and going back lands on the same spot. A paper already loaded can be read offline. \later keeps its list offline. Publishing shows a rose and then says it's done. A paper opened from the feed offline is the browser's own error page, and it came back by itself with the line. Not tried: the whole engine download at this speed (it was at 8 of 60 MB after 45 s, so about five minutes); compiling and publishing were done with the download at full speed, and the publish itself on the slow line.

## Last run

Dec 26, the finished branch, same line and processor (the loop took 97 ms instead of 22). Seconds; two runs each unless it says once. The old paper is gone from the test world: the new one's PDF is 233 KB, not 440, so its row flatters a little.

| | old | new |
|---|---|---|
| reacts, cold: / · paper · sign-in · /later · /about · /f/physics · profile | 11.6 · 11.8 · 11.0 · 11.3 · 11.7 · 11.5 · 11.5 | 3.8 · 4.4 · 3.1 · 3.6 · 3.7 · 4.0 · 3.9 |
| theme button first answers | 12.1 | 4.0 |
| KB on /, fonts in it | 2474, 1751 | 970, 210 |
| a paper's first page drawn | 19 to 24 | 10.9, 11.0 |
| a draft: reacts, its words, the editor | 12.0, 29.6, 29.6 | 5.1, 5.5, 10.7 |
| first PDF, engine downloaded on this line (once) | not tried | 217; 262 in a private window |
| frames over 50 ms, pointer on the feed; at the edge | 13 to 13.6%; 0.6 to 0.9% | 13 to 13.8%; 0.6% |

**Fixed:** 1 (says "no connection", saved 0.2 s after the line was back, asks before leaving), 2 (4 s, not 11), 3, 6, 7 (published 3.5 s after), 8, 9, 10, 11, 12, 13.
**Partly:** 4: the words stay, but nothing is searched and an early Enter is lost; you have to type again. `BarSearch.tsx`: the early words are taken, `open` stays false. 14: the date and "sign in" hold still; \create still moves 13 px as a paper wakes, and the footer jumps on a cold /f/physics (0.13).
**Still there:** 5, unchanged: 30 long tasks in 6 s. `app/page.tsx` 534 still makes a new `things` on every render, so each row crossed rebuilds the cloud.

New, worst first:
1. **A save whose answer gets lost turns into "a newer copy of this draft was saved in another tab"** (broken; high). There is no other tab. Saving stops until you choose, and "open the newer one" throws away what you typed since. Four of four, by letting the save through and dropping its answer in the browser. Cutting the throttled line just after a save (eight tries) didn't do it: the answer still got in. Cause: `lib/documents/openDraft.ts`, `write()`: the retry looks for the old stamp, finds its own save, calls it a conflict.
2. **A title or abstract typed before the draft arrives is wiped** (broken; medium). Cold draft, type in the side panel at 2 to 3 s; at 5.5 s it's "Untitled Article" and empty again. Twice. `app/documents/[id]/page.tsx` 297 to 299.
3. **Lose the line during the first compile and the paper gets the blame** (confusing; medium). "Package xcolor Error: No dThis is pdfTeX…", still there 10 s after the line is back. Twice. \compile clears it.
4. **The preview can stay empty under "compiles"** (broken; medium). If pdf.js can't be fetched for the first draw, the pane is blank and stays so 10 s after the line is back. Twice. \compile fixes it. `components/PdfViewer.tsx` 125 only logs it.
5. Small: your photo is a blue "Y" for 0.3 to 2.2 s on most pages, and the whole time offline. A draft's words vanish for 0.8 s as the editor takes over. \later opened offline for the first time doesn't try again by itself (it has \retry). A paper still asks for most of its lists twice, and who you are 8 times.

Fine: search as you type (0.55 s), /search (0.9 s), a comment and an upvote sent again once back, going back to Discover (same spot, within 26 px), reading a loaded paper offline, \later offline once visited.

Not tested: a real phone or a real bad line, day theme, 390 px, Safari or Firefox, a long paper or a long draft, pictures and \cover, a publish whose answer is lost, an upvote or a comment whose answer is lost, HTTP/2.
