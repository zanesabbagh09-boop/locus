# phone-only user

Everything at 375 by 812 with taps, no hover and no shortcuts, signed out and then as phone.user@example.test. This is **Chrome imitating a phone, not a real one**: there was no real keyboard, no Safari and no real finger. "With the keyboard up" means I cut the window to 476px tall.

I tried Discover (orders, fields, search), a paper to its end, a profile, a field page, the menu, saving and `/later`, following, voting, commenting, an idea, notifications, settings, `/about` and the legal pages. Then I wrote a short paper, compiled it, looked at it and published it. All of it can be done on a phone. The published paper is `/p/a-small-sum-7124`.

Pictures are in `../theorem-shots/finetune/personas/phone/`.

## Findings

1. **Ideas are signed with the first half of your email, even after you set a name** (broken, high)
   I set the display name to "Phone User" in `\settings` and it saved: comments and the paper use it. Both ideas I shared, and the preview under the box, say "phone.user". A fresh sign-in in a new browser didn't change it. Not only on phones. Cause: `lib/ideas/index.ts:128` and `app/publish/page.tsx:60` read the Google name or the email, never the saved display name. `lib/social/margin.ts:73` and `lib/social/referee.ts:76` have the same line (read in the code; the.referee's margin note is signed that way, but I didn't check whether they had set a name). Pictures: `idea3.png`, `idea_off.png`.

2. **`\present` has no way out on a phone** (broken, medium)
   Paper, `\present`. The bar is 402px wide on a 375px screen, so the ✕ sits at x 384, off the edge, and there's no Esc key. The browser's back button does get you out, but it leaves the paper too. Tried signed out and signed in. In landscape the ✕ fits. The bar also covers the top of the page. `components/PaperPresent.tsx:289`. Picture: `present2.png`.

3. **In landscape the editor shows about two lines of code** (broken, medium)
   Editor at 812 by 375 with a published paper: the top bar, the "live" strip, the tabs and two tool rows leave 66px for the text, before any keyboard. The project panel takes a third of the width as well. Picture: `ed_land.png`.

4. **In portrait, with the keyboard up, about four lines of code are left** (confusing, medium)
   Same paper at 375 by 476: the text gets 105px. The "live" strip and two rows of design buttons stay put while you type. A paper that isn't published has no strip, so it gets more. A real iPhone lays the keyboard over the page instead of shrinking it, so this needs a look on one. Picture: `ed_kb.png`.

5. **Opening the editor starts a very big download without asking** (slow, medium)
   `/create` says "downloading TeX … / 60.4 MB" before you've typed anything. I counted at least 43 MB over the network the first time and about 3 MB the second. On mobile data that's a lot for tapping `\create` to look. It took about 10 seconds here, on a fast line.

6. **A paper can't be read at the size it opens** (confusing, medium)
   The page is fitted to 327px, so 12pt text comes out around 6px. `+` stops at 200% after three taps, which is about 13px, and then every line has to be dragged sideways. Zooming also opens on the page's blank left margin, not on the text. Turning the phone sideways is much better, and nothing says so. `components/PaperPages.tsx:22`. Pictures: `cont2.png`, `zoom.png`, `land2.png`.

7. **Tooltips stick after a tap and cover text** (ugly, medium)
   Tapping read later leaves a `\readlater` tag hanging there, still up 3.5 seconds later. Tapping reply on a comment leaves "reply" on top of the comment's last line. `app/globals.css:407` shows them on hover, and a tap counts as one. Pictures: `voted.png`, `tip.png`, `comment2.png`.

8. **`\menu` doesn't close when you tap outside it or scroll** (confusing, medium)
   Open it on Discover, tap the page below: still open. Scroll: still open, over the page. Only `\menu` itself closes it. It's a plain `<details>`, `components/SiteHeader.tsx:114`. Picture: `menu.png`.

9. **After sharing an idea, the "shared" line is under the top bar** (confusing, low)
   "shared. it's on discover now." ends up between 16 and 74px from the top, behind the 64px bar. Both times I shared. Picture: `idea5.png`.

10. **"share an idea" in the menu opens on a choice, with the box below it** (confusing, low)
    You land on "what are you sharing?" with idea and paper to pick from. The box starts at about 755px, so you see its top edge and have to scroll. With the keyboard up it isn't on screen at all. Pictures: `idea1.png`, `idea_kb.png`.

11. **The arXiv box on `/library` has 13px text** (confusing, low)
    iPhones zoom the page in when you tap a box under 16px. It's the only one I found; every other box is 16px. The placeholder is cut off too ("arxiv.org/abs/23"). `app/library/page.tsx:527`.

12. **The footer's eight colored squares say what they are only on hover** (confusing, low)
    On nearly every page. They go to the field pages, but on a phone they're bare colors, each 24px wide and touching the next. Picture: `p_later.png`.

13. **Small or crowded targets** (confusing, low)
    - The map on a paper: marks are 12 by 25px, and two in the same section are 12px apart, so I couldn't be sure of hitting the right one.
    - Field colors in `\settings`: twelve 20px squares a field, 6px apart.
    - Editor: "⋯" (which holds `\publish`) and the design buttons are 32px; the outline rows are 26px tall.
    - Publish strip: "cancel" is 43 by 17px. `/publish`: "clear" is 38 by 18px.
    - Links to the contents on the legal pages are 20px tall and 26px apart.

14. **Text under 12px** (ugly, low)
    11px on the paper's map (section names and key) and the profile's calendar; 11.5px on comment times, the terms line on `/sign-in` and the notes in `\settings`.

15. **Search: the white focus box runs off the right edge** (ugly, low)
    Tap the search box on Discover and type: the box round it starts at the left margin and has no right side. Picture: `search.png`.

16. **On `/publish`, a line runs through "how it will look on discover"** (ugly, low)
    The rule above the preview is drawn at the same height as its label. Pictures: `idea3.png`, `idea_off.png`.

17. **`/later` says "press \readlater", but on a phone nothing is called that** (confusing, low)
    It's a bookmark icon, and its name shows only on hover or after you've already tapped it. Picture: `p_later.png`.

## Fine

No sideways scroll on any page I measured, in portrait or in landscape. Discover, fields, search, contents, jumping to a section, following, voting, saving, comments with math, margin notes, settings that save themselves, and publishing all worked by tap. The share button says "next: choose its field" when it's off. Both themes look finished on Discover, a paper, `/about` and the editor. A second visit to the editor compiled in about a second.

Not covered: a real phone, Safari, a real keyboard, pinch zoom, a long paper (the one I read has 2 pages), notifications with anything in them (mine was empty), sign out, and unpublishing. `/about` and the legal pages were measured from top to bottom, but I only looked at pictures of the top of `/about`.
