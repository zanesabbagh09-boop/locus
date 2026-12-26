# the idea person

Posts short ideas, wants to see one thought lead to another. Posted four ideas of their own (plain, with maths, in psychology, and a question), built on three papers (Bounds for elliptic curves, Why bread rises, Limits of sphere packings), voted, replied, deleted one, and followed threads through Discover, the paper page, \lineage, the profile and two field pages. A second person, Idea Friend, upvoted and commented on two of the ideas. 1440 at night, and a look at 390.

Posting and building on papers works. The thread doesn't go far: an idea can't be built on, and a new idea on a paper is folded out of sight, also from the person who just wrote it.

Pictures are in `../theorem-shots/finetune/personas/idea-person/`.

## Findings

1. **Ideas are signed with the first half of your email, even after you set your name** (broken; high)
   Posted as "idea.person" without being asked for a name. Then set the display name to "Ida Person" in \settings ("saved to your account"): the profile and a new comment say Ida Person, but the old ideas and an idea posted after that still say "idea.person". A comment won't post until you have a public name; an idea goes out under your address.
   Cause: `postIdea` (`lib/ideas/index.ts:128`) takes the name from the sign-in account or the email, never from the profile, and stores it on the idea. `myPublicName` (`lib/publications/index.ts:119`) reads the profile first. The preview on /publish does the same as `postIdea` (`app/publish/page.tsx:60`). Someone signed in with Google would get their Google name instead; I couldn't try that here.
   `14-see.png`

2. **After building on a paper, you can't see that it worked** (confusing; high)
   On Discover the box closes, and all that changes is a count: "2 ideas build on it +" becomes 3. Your idea is inside the fold, closed. On the paper's page it's the same: the box closes, the count goes up, and the idea is about 4,000px further down. No message either way. Three times out of three. /publish does this well ("shared. it's on discover now."), so I expected the same.
   Cause: `onPosted` only closes the box (`app/page.tsx:529`, `app/p/[slug]/ReadingPage.tsx:320`).
   `06-b-t1.png`, `12-paper-t1.png`

3. **A new idea on an older paper never shows up as new** (confusing; high)
   Built on Limits of sphere packings (nov 14) today. In "newest" it isn't under today, and today's count doesn't include it. It's folded under row 32, about 15,400px down. So the freshest thought on the site is where nobody looks, and building on something gets you less notice than posting the same words alone.
   Cause: an idea goes under its paper whenever that paper is loaded, whatever the idea's date (`under`, `components/Feed.tsx:275`).

4. **You can't build on an idea** (missing; high)
   Ideas have upvote, downvote, comment and read later, but no "build on". That's the thing I came for: Idea Friend's answer to my idea could only be a comment, and a comment can't be built on either. Every thread of ideas stops one step from a paper, and a plain idea never starts one.
   Cause: `builds_on` holds a paper only (`lib/ideas/index.ts:12`), and `ideaActions` (`app/page.tsx:535`) has no `buildOn`. This is how it's designed, not a slip.
   `07-open.png`

5. **The known folded-idea link also breaks notifications and your own profile** (broken; high; confirms the reader's finding 1)
   "Idea Friend commented on your idea" opened Discover without the idea when it builds on a paper. So did "see it in the feed" on my own profile, and an idea pressed in \lineage. The profile has no comments of its own, so that link is the only way from there to the comment. Ideas that build on nothing open fine.

6. **A comment notification doesn't show the comment** (confusing; medium)
   For a plain idea it lands on the right idea, but the comments are closed. You have to know to press the bubble.
   Cause: `pickPost` (`app/page.tsx:328`) scrolls and lights the row, and never opens its thread.
   `10-press-2.png`

7. **Field pages count ideas but don't list them** (missing; medium)
   /f/biology says "6 ideas" and lists only papers: newest, most upvoted, most cited. The count can't be pressed. The ideas are only small dots with no names in the cloud (from the source, `app/f/[field]/FieldPage.tsx:111`; I didn't press one), and their links are the kind in 5. The other way to them is "in \discover", where the ones built on papers are folded.
   `11-field.png`

8. **"share an idea in it" forgets the field** (broken; medium)
   From /f/biology it opens /publish with no field chosen, and the button stays off until you pick biology again. The link is a bare `/publish` (`app/f/[field]/FieldPage.tsx:216`).

9. **Where to post an idea is hidden** (confusing; medium)
   Discover has no visible way to do it. "share an idea" is only in the menu that opens when you point at \write. The obvious button, \create, starts a LaTeX paper and leaves an "Untitled Article" in your library.
   `03-menu.png`, `01-home.png`

10. **To comment you're sent to \settings and left there** (confusing; low)
    With no name set, the comment box is replaced by "set your public name in \settings first". The box there is called "display name", nothing points at it, and there's no way back to the idea.
    `09-thread.png`, `09-settings.png`

11. **An idea can't be edited** (missing; low)
    Its ⋯ menu has only delete. A typo in the maths means deleting it and starting again.

12. **The box for building on a paper doesn't preview maths** (confusing; low)
    It says "$math$ works" and shows raw `$2\sqrt{2}$` until it's posted. /publish typesets as you type.
    `05-box-typed.png`

13. **Small things that look off** (ugly; low)
    - /publish: a hairline runs through the words "how it will look on discover" (the preview is pulled up by `-mt-6`). `03-typed.png`
    - Text after display maths starts a space too far right: " Greedy choice seems to work." On Discover, the profile and after posting. `04-b-t1.png`
    - An empty profile says "% no a bio, where you work or study, a website, a photo yet." `08-profile.png`

## What an idea builds on

Where it's told: under its paper on Discover, "builds on" in search, "↳ builds on" on the profile, and the whole family in \lineage. I never saw a built-on idea without its paper. Going back from an idea to its paper is one press on the profile and in search. An idea has no link to \lineage; you go through the paper.

Where it goes cold: at any idea (4), at any link to a folded one (5), and in "newest" (3).

## Fine

- \lineage is the best place on the site for this: Limits of sphere packings shows two papers above, a paper and ideas below, and ideas on that paper below again. Clear at a glance, and new ideas are in it straight away.
- /publish: live preview, maths buttons, ⌘↵, "next: choose its field", and a clear "shared." with a link that lands on the idea.
- Maths is typeset in ideas, comments, \lineage and the profile. Notifications flatten it to plain text ("𝔽_p").
- Votes, replies and delete (it asks first) all work. You can't vote on your own idea, and it says so.
- The bell counted 4 for two comments and two upvotes, and cleared once read.
- At 390 the open fold reads well and nothing runs off the side.

## Not covered

- What a paper's author is told when someone builds on their paper: neither of my people had published one.
- The day theme: my day screenshots came out at night, because my script brought the saved theme along.
- Following, Google sign-in and email (the last two aren't in the test world).
