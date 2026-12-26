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
