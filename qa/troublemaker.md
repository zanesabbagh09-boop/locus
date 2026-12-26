# The troublemaker
Two accounts, careless and curious. Pasted HTML, emoji, right-to-left and invisible characters into the title, author, abstract, profile, ideas, comments and a report; double-clicked everything; opened a draft in two tabs; signed out in one of them; broke LaTeX in several ways; then, as the second account and signed out, tried to read and change the first one's things, on the pages and straight at the database. Nobody got at a draft over the network. Two ways of losing your own writing, and one way of leaving it behind for the next person, did turn up.

Pictures are in `../theorem-shots/finetune/personas/troublemaker/`. "By request" means sent straight to the database address with my own sign-in, not possible from the site's buttons.

## Findings

### Privacy and other people's things
1. **Sign out in one tab and the draft open in another is left in the browser for the next person** (broken; high)
   Two tabs, a draft open in one, \signout in the other. Type in the first: it says "saved". It isn't saved to your account; the whole draft (title, abstract, LaTeX) goes into this browser instead. Signed out, `/library` lists it and `/documents/<id>` opens it. When someone else signs in, their library says "1 only in this browser, move into your account". Done twice with two drafts. Pressing "move" failed there because the account already has that draft. What was typed never reached the account either, so it's also lost work.
   Cause: `lib/documents/index.ts:11`, `currentStore()` picks the place to save on each save, and falls to the browser as soon as there's no session. An editor opened from an account should stop and say "you're signed out".
   Pictures: `13-lib.png`, `13-next.png`, `14-next.png`.
2. **Someone else can lock you out of updating or unpublishing your own paper** (broken; medium; by request)
   A published paper's draft id is public. The second account inserted a paper of its own carrying the first one's draft id, and the database took it. From then on the author's \publish bar says "Couldn't check whether this is published", offers "publish now" as if it never was, and that ends in "Publishing failed." No update, no unpublish from the editor until the other row goes. The bar did it twice; I pressed publish once. Removed after.
   Cause: `lib/publications/index.ts:353`, `getPublicationForDocument` asks by draft id alone and expects one row; it needs the author too (`lib/publications/status.ts:131` has it). Nothing in the database makes a draft id one person's.
   Picture: `14-claim.png`.
3. **You can sign an idea with anyone's name** (broken; medium; by request)
   An idea posted as "Terence Tao" was accepted. The account behind it is right, but the name shown is whatever was sent. The rules check `author_id` only (`20261211000000_core_rls.sql`, "ideas: post as yourself"). Papers and margin notes also store the name they're sent (reports have the same column; not tried). A comment also accepts its own date: one went in as 2001.
4. **"admin" and "settings" are offered as free usernames** (confusing; low)
   \settings says "free" for both. I didn't take them.

### Losing work
5. **The same draft in two tabs: the older tab silently wipes the newer one** (broken; high)
   Tab one: rewrote the text, "saved". Tab two, opened earlier: changed only the abstract. Tab one's text was gone from the account, replaced by tab two's old copy. Both tabs say "saved", neither warns. A laptop and a desktop would do the same. Seen once, and the code says it always will.
   Cause: `lib/documents/supabaseStore.ts:60`, every save writes the whole draft without checking whether it changed since it was opened.
6. **An endless loop in the LaTeX kills compiling until you reload, and there's no stop** (broken; high)
   `\loop\iftrue\repeat`: still "compiling" after 80 seconds, \compile greyed out, nothing to press. Deleting the loop doesn't help: 25 s and 60 s after the fix it was still stuck. Typing and saving go on working, and a reload with the fixed text compiles. Done twice.
   Cause: `app/documents/[id]/page.tsx:605` waits for the engine with no time limit, and `lib/compiler/siglum.ts` has no way to end a run.
   Picture: `11-loop.png`.
7. **A double click on a comment's bin deletes it for good** (broken; medium)
   The "Delete permanently" button appears exactly where the bin was, so the second click confirms. Tried once; there's no undo, and its replies go too. `components/Discussion.tsx`, the `confirming` branch. (\unpublish in the editor doesn't do this: a double click there stops at the question.)

### The page breaks
8. **One comment with no spaces makes the whole paper page scroll sideways** (broken; medium)
   A 2,000-character "xxxx…" made the page 13,796 px wider than the window. A long word in a bio does it to a profile (1,531 px) and runs over the counts beside it. Anyone can do this to anyone's paper. Ideas, titles, names and reports wrap properly; comments and bios lack the same `[overflow-wrap:anywhere]` (`components/Discussion.tsx`, `app/u/[id]/ProfilePage.tsx`).
   Pictures: `09-disc.png`, `08-prof.png`.
9. **An underscore or ^ in the title breaks the paper, and the error points at the wrong place** (broken; medium)
   Title "Snake_case names" or "2^n growth": "Math is being used outside math mode", at the line `\maketitle` (or the one after it). Nothing says it's the title. &, % and # are handled. Same for emoji, Hebrew and invisible characters: "The character ^^d7^^a9 (U+05E9) can't be printed as typed", again pointing at the body. Every time.
   Cause: `lib/design/buildCompileInput.ts:32` escapes only & % #.
10. **A title over 500 characters: "Publishing failed."** (confusing; low)
    The box takes any length, the database stops at 500, and the message doesn't say why. `03-longpub.png`; it also fills the project panel with the file name.
11. **Invisible characters count as writing** (confusing; low)
    A zero-width space passes as a display name ("saved", and your name is then blank) and was posted as an empty comment. The idea and publish buttons light up for it too. Plain spaces are refused everywhere.
12. **An empty paper gets a puzzling error** (confusing; low)
    "The document ended too early… in locus's own setup, not your text: try compiling again". Trying again can't help.

### Odd addresses
13. **`/documents/not-an-id` says "loading" forever** (broken; low)
    An empty editor, no message. A well-formed id that doesn't exist gets "document not found". The database's error isn't caught in `app/documents/[id]/page.tsx`, in the loading effect.
14. **`/p/%E0%A4%A` (a cut-off link) shows a bare "Internal Server Error"** (ugly; low)
15. **Pages that don't exist answer 200, not 404** (broken; low)
    `/p/nothing`, `/u/nonsense`, `/f/nonsense`. The first two tell search engines not to keep them; `/f/nonsense` doesn't.
16. **A new author's page can be titled "no one here"** (broken; low)
    If anybody opens `/u/<id>` before that person has a name or a paper, the tab title and link preview stay "no one here", with noindex, after they publish. The page itself is right. `getAuthor` keeps the "nobody" answer for hours (`lib/publications/server.ts:171`).

## Fine
- **Drafts over the network.** As the second account and signed out: `/documents/<id>`, library, profile, dashboard, search, `/feed.xml`, `/feed/<id>`, sitemap, `/p/<id>` with .tex, .pdf and /source, the excerpt and glyph addresses, and the database itself. Nothing came back. Reading, changing, deleting, overwriting and planting a draft were all refused.
- **Other people's papers, comments, profiles and settings**: every change, delete or post in someone else's name was refused, signed in and out. Votes, saves, mutes, blocks and settings didn't show me anyone else's.
- **Unpublishing** removed the row, versions, PDF and source at once. The feed still had it at first and was clean 65 seconds later. For a moment the .pdf address answers 502. Its comments stay readable at the database address.
- **HTML and scripts** showed as plain text on every page I opened: feed, field, search, paper, tree, embed, profile, notifications, contents, report. Also safe in the page's head, its JSON-LD and feed.xml (valid XML). No alert ever fired.
- **javascript: links**: refused as a website, dropped even when written straight to the database, and not live in comments, ideas or titles.
- **Double clicks**: publish, comment, idea and report each sent one. Vote, follow and read later go on and then off again, so an accidental double click leaves nothing.
- **Limits** hold at 1,000 (idea) and 2,000 (comment).
- **Back button while publishing**: it still published, whole.
- **Unclosed braces and no `\begin{document}`**: clear errors, the last good PDF stays. 200 pages compiled in about a second and typing stayed quick.
- `?q=` with 5,000 characters, `?sort=junk`, `/card/999`, `%_%`: no crash.

## Not covered
- Whether the rate limits answer: they start at 20, above the dozen requests I was allowed.
- The .bib from the cite button with an HTML title (I only tried a `.bib` address, which doesn't exist).
- What `\href{javascript:…}` does when pressed in the PDF. I found no links at all over the PDF on the page, the ordinary one included, and didn't chase it.
- A margin note full of HTML went in and nothing ran, but my picture missed it, so I haven't seen how it looks.
- Whether a session that simply runs out does the same as finding 1. The code suggests it would.
- `?next=https://evil.example` on sign-in: the page opened, but I didn't sign in through it.
- Accounts left in the world: both troublemakers and two of their drafts. My papers, ideas, comments and notes are gone.

## Last run
Two new accounts, on the older build at :3130. "By request" as above. Pictures and scripts: `scratchpad/last/troublemaker/`.

Old findings:
- 1 fixed: signed out, the tab says "not saved… sign in again", and nothing is left in the browser. 2 fixed: "That draft isn't yours." 4 fixed.
- 3 names fixed on ideas ("Terence Tao" came out as my own name; margin notes and reports not retried). **Dates not**: by request a comment still went in as 2001, and an idea as 2099.
- 5 fixed: the older tab is stopped and asks which copy to keep. But see new 1.
- 6 fixed with `\stop` (shown after about 9 s). **Partly there**: see new 3.
- 7 **still there**: a real double click on the bin deleted my comment. See new 2.
- 8 fixed for comments (1,500 characters, no sideways scroll). The bio wasn't retried.
- 9 fixed: _ and ^ print, and emoji and Hebrew are named as being in the \title. 10 fixed: "a shorter title (it's 599 characters, and 500 fit)".
- 11 fixed for comments. The idea button still lights up for invisible characters (the code refuses them; I didn't press it). The name wasn't tested.
- 12 **still there**, new words: an empty document says "No such file or directory".
- 13 fixed. 14 fixed: a proper 404 page. 16 fixed: the right title 75 s after naming.
- 15 **still there**: `/p/nothing`, `/u/nonsense`, `/f/nope`, `/p/nothing/tree` and `/embed/p/nothing` answer 200; `/f/nope` and the tree also have no noindex.

New:
1. **Only opening a draft saves it again** (broken; medium). Opened one three times, touched nothing: its saved time moved each time, nothing else did. So "last edited" is wrong, and a copy open elsewhere is told "a newer copy was saved in another tab" at the next key, though nobody wrote anything (twice). Coming back to a tab normally reloads it first (I sent that event by hand and there was no warning), so it bites when the first window never lost focus, such as a second device. Likely cause: `app/documents/[id]/page.tsx`, `lastSavedRef` compares JSON text, and the database hands keys back in another order.
2. **The bin's double-click guard misses** (broken; medium). `components/Discussion.tsx:181`: \edit disappears when the question opens, so "keep it" probably lands where \edit was and the delete button where the bin was.
3. **An endless loop fixed within 20 s stays stuck** (broken; low). Loop, wait 6 s, paste good text: still compiling 70 s later. `handleCompile` only stops the old run if you type again after 20 s; `\stop` works. Timed once.
4. **Muting stops at Discover, search and notifications** (confusing; medium). A muted person's idea still shows on `/f/mathematics`, in a paper's "what links here" and in its `\tree`. The strip, the spark lines and `/?order=top` are clean. `FieldPage.tsx`, `LinksHere.tsx` and `TreePage.tsx` don't ask `useHidden`.
5. **"Answer with a paper" can open on an error you didn't write** (broken; medium). A question with `\href` in its math and an emoji: "nothing to show until this is fixed: \href comes from the hyperref package", without saying it's in \references. One with an unclosed `$\frac{a}{b$` prints [?]. `lib/documents/buildOn.ts` keeps the question's LaTeX when it's under 160 characters. Pictures: `08-q2.png`, `08-q1.png`.
6. **That paper's author is "Your Name"**, though the account has a name (`\create` gets it right) (broken; low). The uncommitted `freshDocument()` looks like the fix.
7. **< and > in a title print as ¡ and ¿** in the PDF (broken; low): "p < 0.05" would too. `09-paper.png`.
8. **An idea can be dated in the future** (broken; medium; by request). 2099 was accepted; newest-first should then keep it on top. Removed at once, so not seen there. Nothing in the database sets `created_at`.
9. **`/seminars` is open though it's switched off** (broken; low). journals and problems have a `layout.tsx` that answers 404; seminars has none.
10. **References list shows "rlhttps://…"** for `\url{…}` (ugly; low). The uncommitted `bibtex.ts` looks like the fix. So does `LinksHere.tsx` for "what links here" leaving out the questions a paper answers.

Fine: no draft came back to the other account or signed out (pages, search, API, database address), and changing, deleting or overwriting one did nothing. No script ran. `javascript:` in BibTeX and `\href` makes no link. `\buildson{…}` typed by hand is dropped. A link to a post that doesn't exist says "that idea isn't here any more". `next=//evil.example` stays on the site, through sign-in and the welcome's skip. Real double clicks on share, answer, publish, post and unpublish each did one thing. Back mid-publish published whole.
Not tested: rate limits, blocking, muted words, a muted person's paper (only ideas and a comment), an invisible name, margin notes and reports, a long bio, phone width, the day theme. Left in the world: three accounts and three drafts; my papers, ideas and comments are gone.
