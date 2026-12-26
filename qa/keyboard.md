# the keyboard and screen-reader user

No mouse. Signed in by keyboard (and again from the saved session), then Discover, a paper, a profile, a field page, \later, \publish, \write, the editor, settings, notifications, the command line, the "?" sheet and the legal pages, with Tab, arrows, Enter, Escape and the site's own keys. Night at 1440 for everything; day for contrast on every page and for a handful of focus rings; 390 for the first stops of Discover only.

Got through nearly all of it: published a paper and an idea, commented, voted, followed, wrote a margin note, blocked and unblocked. The way in is good. What fails is afterwards: things close, send or vanish and the keyboard is dropped, usually without a word.

No real screen reader was used. "Not said" means the page gave one nothing to say (no live region changed, focus didn't move to the news). Names and roles come from the browser's accessibility tree.

Pictures and scripts: `../theorem-shots/finetune/personas/keyboard/`

## Findings

1. **You can't Tab out of the LaTeX editor, and nothing says how** (broken; high)
   Editor, Tab into the source. Tab types spaces from then on (it indented `\documentclass`), Shift+Tab and Escape then Tab stay in. The way out is ctrl+shift+M on a Mac, Monaco's own key, which works and is announced once pressed. It isn't in the editor's \keys, in "?" or in the box's name ("Editor content"). \keys is the list at `app/documents/[id]/page.tsx:151`.

2. **"comment" on a paper scrolls away and leaves you behind** (broken; high)
   Press comment under the title: the page scrolls 4,800px to the discussion, but focus stays on the button, now off screen. The next Tab goes to "cite" and throws you back to the top. Done twice. From there the comment box is about 75 stops away. `app/p/[slug]/ReadingPage.tsx:584` only scrolls.
   On Discover "comment" opens the thread but focus stays put too, with cite, read later, build on and every comment before the box. "build on" does it right: straight into its box.

3. **Typing after pressing "comment" throws you out to a new document** (broken; high)
   Because focus isn't in the box, the letters are taken as shortcuts: the first "c" opened \create and made an untitled document. It happened to me on Discover, and also with focus on an ordinary button ("newest"). Single-letter keys can't be switched off anywhere I found, which matters for speech input too. `components/Shortcuts.tsx:86`.

4. **Publishing says nothing and drops the keyboard** (broken; high)
   "publish now": the button goes, focus falls to the page, and "published. it's on discover now." is plain text (`components/PublishBar.tsx:238`; its errors are in the same silent paragraph). Sharing an idea does the same (`app/publish/page.tsx:190`). Tried once each; the source agrees. `published.png`, `idea.png`

5. **Focus is lost whenever something closes or is removed** (broken; high)
   Each of these leaves focus on the page's body:
   - the ⋯ menu, Escape from inside it; sending a report ("reported. thank you." isn't said either)
   - cite: after copying, and on Escape from its list
   - the editor's Font list and \download, on Escape
   - the command line, on Escape
   - \replay and \present, on Escape
   - remove on \later, and `l` on its rows (three times over)
   - posting a comment, writing a margin note, and Delete on your own comment (its two new buttons don't get the focus)
   - Escape in Discover's search and in the top bar's menus
   Chrome usually carries on from nearby at the next Tab, so sighted keyboard use survives. A screen reader has no such promise. The "?" sheet is built to give focus back, but opened with nothing focused I couldn't see that.

6. **Comments, replies, reports and margin notes aren't confirmed** (confusing; medium)
   Nothing said after posting a comment, starting a reply, asking to delete, sending a report or writing a margin note. "replying to …" appears far below and focus stays on the reply button (`components/Discussion.tsx:127`). Saving, \later, settings and the sign-in code do all speak.

7. **\replay and \present don't hold the focus** (broken; medium)
   Both say they're modal. Tab past the last control (or, tried on \replay, Shift+Tab from the start) and you're on links hidden behind them. Escape then leaves you there. `components/PaperReplay.tsx:239`, `components/PaperPresent.tsx:258`

8. **The ⋯ and \download menus are menus in name only** (broken; medium)
   Both are announced as menus, but opening them doesn't move focus in, and arrows do nothing in either. With ⋯ open, the arrows, Home and End scroll the page. Tabbing out leaves ⋯ open. `components/PostMenu.tsx:62`

9. **The map on a paper can't be reached** (broken; medium)
   "the map: press a mark" has buttons ("statement in Setup, p. 1") that Tab skips. All have tabindex -1 and there are no arrow keys. `components/dots/DotGlyph.tsx:88`

10. **The command line doesn't say what's chosen or what it answered** (broken; medium)
    Arrows move the highlight, but the box isn't tied to the list (no combobox role, no aria-activedescendant), so a screen reader hears nothing. Replies such as \whoami's or "no such place" are silent too. `components/CommandLine.tsx:189`

11. **"undo" can't be reached in time** (broken; medium)
    After removing from \later, "undo" shows for 4.2 seconds at the very end of the page. 60 Tabs didn't find it. It would wait if it had focus, but there's no key that gets there. `components/Toast.tsx:9`

12. **Every commenter has a nameless link** (broken; medium)
    The avatar is a link with nothing to say, right before the same person's name. Nine or so on one paper, each an extra stop. `components/Discussion.tsx:114`

13. **The editor's title, author, abstract and field have no labels** (broken; medium)
    \title, \author and the rest are loose text above the boxes. The boxes have only a placeholder, so title is "Untitled Article" and the field list has no name at all. `app/documents/[id]/page.tsx:1164` on.

14. **The editor's tabs don't say which is open** (broken; medium)
    \latex, \graphs, \cover, \images, \references are plain buttons with only an underline to tell. Same file, line 1216. The divider to the PDF is mouse only as well (line 1460).

15. **A paper is read as one run of words** (confusing; medium)
    The good part: the PDF's text is there, in order, and the canvas is hidden. But it has no headings, the pages aren't named, and maths is loose characters ("√ 2", "| a n − L | < ε"). On the rest of the site maths is real MathML.

16. **Grey text on margin notes is too faint** (ugly; low)
    Worked out from the colors in the source, on the note's white card: author and date 3.16:1, the counter, "cancel" and "erase" 2.67:1, the placeholder 2.25:1, "write it" (white on gold) 3.21:1. 4.5:1 is the mark. `components/MarginNotes.tsx:15` on.

17. **An opened margin note isn't connected to its button** (confusing; low)
    The button says expanded, but the note's text comes after "write a note in the margin", and nothing is said. Its hint also only tells you to "press a page's right edge".

18. **Small wrong words** (confusing; low)
    comment, cite and build on say "pressed" where they open something. Follow becomes "Unfollow, pressed", which says two opposite things. Discover's rows have no name of their own when `j` lands on them.

19. **"?" is nearly right** (confusing; low)
    Every key it lists worked. Missing: the editor's way out (1). j and k do nothing on a paper page. The \keys panel in the editor doesn't close on Escape.

## Fine

- A focus ring or a lit border at every stop I looked at, crisp in both themes. The order of stops follows the page.
- Skip links on every page but the editor; Discover has a second one past the feed. One h1 a page, headings in order.
- Grey text passes 4.5:1 on every page listed, day and night. What fell under was disabled buttons (they don't count) and the "% drag to turn it" hint on /about, which fades, so I don't trust that reading.
- Orders, fields and votes say their state; result counts and "nothing matches" are spoken. Sign-in's code box is spoken digit by digit, and so is a wrong code.
- Reduced motion: Discover and /about are still from the first frame with it on, and moving with it off.
- The clouds and charts have names, or are hidden.

## Not covered

- Notifications with something in them (this account had none), two-factor and Google sign-in.
- Building a graph, images, references and \focus in the editor: only opened or tabbed past.
- Settings past the color swatches, apart from \blocked: not every control pressed.
- Rings in the day theme on every page; phone width past the first 14 stops.

Left in the test world: a paper ("Keys Only"), an idea, a comment and a margin note on Bounds for elliptic curves, one report on a paper and perhaps one on a comment (my script pressed the wrong button), and several untitled documents.
