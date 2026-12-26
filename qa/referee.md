# the referee

Came to read closely and answer. Signed in new, commented on two papers (maths, a link) and an idea (long), replied, deleted, left margin notes by mouse and by keyboard, filed four reports, voted up, down and back. Then signed in as Hana Moreau and Sven Lindqvist: the bell, the notifications page, opening one of each kind, answering a comment and a report, removing a comment, blocking. Then tried everything as the person blocked. Night at 1440, a short look on a phone.

Everything can be written and answered. Three things go wrong: names on reports and notes, where notifications land, and what a block stops.

Pictures are in `../theorem-shots/finetune/personas/referee/`. I looked up button labels in the source before I began, and causes after.

## Findings

1. **Reports and margin notes are signed with the start of your email** (broken; high)
   With no name set, the comment box says "set your public name in \settings first", but a margin note and a report go straight out, publicly, as "the.referee" (from the.referee@example.test). After saving the name "Ada Referee", comments say Ada Referee, but new reports and notes still say the.referee. Signed-out visitors see it too. The notification says "Ada Referee refereed", the report it's about says "the.referee".
   Cause, the site: `lib/social/referee.ts:76` and `lib/social/margin.ts:73` read the sign-in's `full_name`, then the email, never the public name from settings. `lib/ideas/index.ts:129` has the same line; I didn't publish an idea to see.
   `4-report-noname.png`, `7-report.png`, `8-note-open.png`

2. **Somebody you've blocked can still referee your papers and write in their margins** (broken; high)
   Hana blocked the referee (checked it held after a reload). Comments, replies, votes and follows were refused. A margin note went through, and so did a signed public REJECT on Remarks on learned indexes. Hana can erase the note, but can't take the report down, only reply to it. Hana also still sees the blocked person's reports and notes on the paper, though \settings says "you don't see them".
   Cause, the site: the block rules in `supabase/migrations/20261213000000_settings.sql` cover comments, votes, follows and ideas. The insert rules for `referee_reports` (`20261203000000_academy.sql:79`) and `margin_notes` (`20261202000000_rooms.sql:46`) don't ask about blocks.
   `14-b-report.png`, `14-b-note.png`

3. **A comment or report notification opens the top of the paper** (broken; high)
   Pressed "commented on your paper" three times (once as Sven, twice as Hana) and "refereed" twice. It stays at or near the top; the discussion is about 4,900px further down, even after 7 seconds. Opening `/p/…#discussion` cold misses too: it stopped about 1,900px short. And the link is to the discussion, never to the comment.
   Likely cause: the browser jumps before the paper has loaded, and nothing jumps again after. `PaperPages.tsx:307` does that for `#page-N` only.
   `11-land-1.png`

4. **Press reply, start typing, and you're in a new paper** (broken; high)
   Reply doesn't put the cursor in the box. The box is at the bottom of the thread, off the screen in a long one. So the keys go to the site's shortcuts: typing "Does induction on…" hit c, which opened \create and left an "Untitled Article" in my library, and the \ in my maths opened the command line. The l key would save the paper to \later. I saw the whole thing once; the focus staying on the button I saw twice.
   Cause: `components/Discussion.tsx`, `onClick={() => setReplyTo(parent)}`, focuses nothing.
   `6-replying.png`, `6-replied.png`

5. **"Commented on your idea" and "built on" can open nothing** (broken; high)
   As Sven, both opened Discover with the idea nowhere on the page. Same cause as the reader's finding 1 (ideas folded under a paper); this confirms notifications have it.
   `10-open-idea-comment.png`, `10-open-build.png`

6. **Nobody is told about a margin note** (missing; medium)
   I left one on Hana's paper and one on Sven's. Neither had a notification, and \notifications in settings has no line for them. The only sign is a small "✎ 1" over the pages. There's no replying to one either, only erase.

7. **The referee isn't told when the author answers their report** (missing; medium)
   Hana replied to my report. My notifications had their reply to my comment and nothing about the report.

8. **Deleting a comment deletes other people's answers without saying so** (confusing; medium)
   I deleted a comment Hana had answered: 10 comments became 8. The button only says "delete permanently".
   Cause: `Discussion.tsx`, `remove` ("its replies go too"); the words don't change when there are replies.
   `16-del-thread.png`

9. **Links aren't links** (missing; medium)
   An arXiv address in a comment or a report is plain text, so it can't be pressed. A referee points at other papers all the time.
   `6-link.png`, `7-report.png`

10. **You can't edit a comment or a report** (missing; medium)
    Only delete, or withdraw. A typo in a formula means posting again, and by finding 8 losing the answers. The author can change their reply to a report, so the referee is the one who can't.

11. **A blocked person's vote or follow does nothing and says nothing** (confusing; medium)
    The count stays, no message. Comments do say "You can't comment on this post." That message also stays on the page afterwards, while a margin note and a report go through.
    `14-b-vote.png`

12. **Nothing says a comment or a margin note is public before you post it** (confusing; medium)
    The report form does ("signed and public"). The margin box says only "a note in the margin…", which reads like a private note.
    `4-note-draft.png`

13. **A report or a margin note can't be reported** (missing; medium)
    Papers and comments have the control. Reports and notes don't, not even for the paper's author. With finding 2 that leaves the author with no way to act on a report.

14. **The comment count includes comments you can't see** (confusing; low)
    With me blocked, Hana's page still said 10 comments and showed fewer.
    Cause: `Discussion.tsx` counts the whole list and hides people afterwards.

15. **Enter doesn't send a comment's report** (confusing; low)
    It does on a paper's report. On a comment you have to press the paper plane. After a reload the control is back as if you'd never reported it.

16. **A gap before the comma in a report's signature** (ugly; low)
    "the.referee , dec 25, 2026", at 1440 and on a phone. `7-report.png`

17. **The hover label covers the comment it's about** (ugly; low)
    "delete permanently" sits on the start of the words you're deciding about. `7-confirm.png`

## Fine

Maths in comments, notes and reports. Long comments keep their paragraphs, and HTML typed into one stays text. Votes: up, down, switching and taking back all showed at once, and the vote I left was there after a reload. The paper and Discover agreed on votes and comments. The bell showed 2 after two comments, and 0 after looking, on the page and elsewhere. Upvote and follow notifications open the right page. Replying to a report, removing a comment from your own paper, unblocking.

Not findings: the ten seeded authors start with nothing unread because their "last looked" clock starts at their first sign-in, which only matters for made-up people. Once Hana's bell still said 1 after looking; it didn't happen again in a clean run, and others were using the world.

Not tried: votes on comments (the site has none), "cites your paper" notifications, the daily email (not in the test world), building on a paper while blocked, muting, day mode. The field page's counts: my script didn't find the row.

Left in the test world: an empty draft, comments, notes, and four reports by the.referee, two of them REJECTs on Hana's papers.
