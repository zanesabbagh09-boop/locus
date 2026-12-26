# Ten personas, one list

What ten people hit using the whole site in the test world (26 Dec 2026), worst first: how bad it is, then how many of them hit it. Each one's own report is beside this file, with the steps, the cause and the pictures. Same thing found twice is one line here. `sql` needs a change to the database.

Everyone got where they were going in the end: papers and ideas were written, published, found, answered and saved, by mouse, by tap and by keyboard. Nobody got at a draft over the network, no pasted script ran, and no page measured on a phone scrolled sideways until somebody posted a 2,000-letter word.

## A. Wrong, and it hurts somebody

| | what | kind | who |
|---|---|---|---|
| A1 | Ideas, margin notes and referee reports are publicly signed with the first half of the writer's email, even after they set a name. The author box of a new paper starts with it too | broken | idea person, phone, referee, first-timer |
| A2 | Sign out in one tab with a draft open in another: the next edit leaves the whole draft in that browser, for whoever uses it next | broken | troublemaker |
| A3 | The same draft in two tabs: the older one silently overwrites the newer | broken | troublemaker |
| A4 | Lose the connection while writing: the bar says "saving" forever, nothing is tried again when it's back, nothing warns on leaving, and what was typed is lost | broken | slow network |
| A5 | Pressing "comment" or "reply" doesn't put you in the box, so typing fires the shortcuts: a "c" throws you out to a new paper and leaves an empty draft | broken | referee, keyboard |
| A6 | Somebody you blocked can still file a public report on your paper and write in its margins, and you can't take the report down. `sql` | broken | referee |
| A7 | `%` in ordinary writing deletes the rest of the paragraph, and the bar says it compiles | broken | first-timer |
| A8 | Enter takes a suggested word instead of starting a line | broken | first-timer |
| A9 | The published abstract drops macros that take arguments, so the maths says something else | broken | LaTeX pro |
| A10 | An endless loop compiles forever: no stop, and fixing the text doesn't help until you reload | broken | troublemaker |

## B. Broken or lost on a main path

| | what | kind | who |
|---|---|---|---|
| B1 | A link to an idea folded under its paper opens the top of Discover: from papers, profiles, \lineage and notifications | broken | reader, idea person, referee |
| B2 | A notification or a `#discussion` link lands thousands of pixels from the comment, with an idea's comments closed | broken | referee, idea person |
| B3 | "update publication" right after an edit says to try again and never does it. The message stays when it's no longer true. Two buttons with the same name | confusing | first-timer, LaTeX pro |
| B4 | Publishing, posting and sharing barely say that they worked: the box closes, or the line lands under the top bar, and a screen reader is told nothing | broken | idea person, phone, keyboard |
| B5 | Search: a typo, a comma, a hyphen or quotes find nothing; maths only matches the author's spacing; most of a paper's body isn't searched and nothing says so | broken | hunter |
| B6 | `\usepackage[margin=1in]{geometry}` never compiles, and `[11pt]` and `\geometry{…}` are ignored without a word | broken | LaTeX pro |
| B7 | One unknown `\cite`, or any BibTeX warning, stops the whole paper without a line or a key | broken | LaTeX pro |
| B8 | Fonts: `\texttt` and `\url` in Times, Charter and Helvetica (fixed, 1ec0343); `\mathcal` in Libertinus | broken | LaTeX pro |
| B9 | A paper's contents: sections numbered wrong; "p. 1" for all of them when it has a table of contents; pressing one only goes to its page | broken | reader, LaTeX pro |
| B10 | On a slow line every page shows at about 1.5 s and reacts to nothing until 11 or 12: 27 fonts (1.7 MB) are fetched ahead of the JavaScript | slow | slow network |
| B11 | What's typed before a page wakes is lost: Discover's search is wiped, and sign-in stays gray with its box ticked | broken | slow network |
| B12 | A new idea on an older paper never shows as new: it folds under the old paper | confusing | idea person |
| B13 | You can't build on an idea, only on a paper. `sql` | missing | idea person |
| B14 | No way out of the LaTeX editor by keyboard that anyone is told about | broken | keyboard |
| B15 | Focus falls to the top of the page when a menu, panel or row goes; \replay and \present let it out behind them | broken | keyboard |

## C. In the way

| | what | kind | who |
|---|---|---|---|
| C1 | \create opens on a screen of code with nothing saying where to type; a list typed with dashes comes out as one line; the formula advice gives a wrong formula | confusing | first-timer |
| C2 | The front page doesn't say what locus is, and \about isn't in the bar | confusing | first-timer |
| C3 | Profiles: follow is the faintest button, papers start two screens down, "% no a bio…" | confusing | reader, first-timer, idea person |
| C4 | A name is asked for, then you're sent to \settings and left there; having published under one doesn't count | confusing | first-timer, idea person |
| C5 | \following with nobody followed offers only \create | confusing | reader |
| C6 | `/p/<slug>/source` works and nothing links to it | missing | hunter, LaTeX pro |
| C7 | The APA citation isn't APA; the citation date can be a day off; BibTeX has no month or url; the number by cite isn't what pressing it does | broken | hunter |
| C8 | No way to go by month or year, and Discover's counts are of what's loaded | missing | hunter |
| C9 | Field pages count ideas but don't list them, and "share an idea in it" forgets the field | missing | idea person |
| C10 | Compile errors: the wrong command named inside a macro, an unclosed environment blamed on the last line, `\usepackage` lines one off, an undefined `\ref` in silence, a raw microtype message, an empty paper blamed on locus | confusing | LaTeX pro, troublemaker |
| C11 | `_`, `^`, Hebrew, emoji or invisible characters in a title break the paper, and the error points at the body | broken | troublemaker |
| C12 | A long word in a comment or a bio makes the whole page scroll sideways | broken | troublemaker |
| C13 | Deleting a comment deletes other people's replies without saying so; a double click on its bin is enough | confusing | referee, troublemaker |
| C14 | Nothing says a comment or margin note is public; reports and margin notes can't be reported; a blocked person's vote or follow fails in silence | missing | referee |
| C15 | Nobody is told about a margin note, nor the referee about the author's answer. `sql` | missing | referee |
| C16 | Links in comments and reports are plain text; comments, reports and ideas can't be edited. editing: `sql` | missing | referee, idea person |
| C17 | \present on a phone: the way out is off the screen | broken | phone |
| C18 | The editor on a phone leaves two to four lines for code | broken | phone |
| C19 | A paper opens at about 6px on a phone, and zoom stops at 200% | confusing | phone |
| C20 | \menu doesn't close on a tap outside; tooltips stick after a tap | ugly | phone |
| C21 | Menus don't take the arrows or the focus; the paper's map can't be reached; the command line doesn't say what's chosen; undo goes in 4 seconds | broken | keyboard |
| C22 | No names on commenters' avatars, the editor's title, author, abstract and field, or which tab is open | broken | keyboard |
| C23 | \create starts downloading the TeX engine (43 MB or more) before anything is typed | slow | phone |
| C24 | Offline, the site says the wrong thing: "Sign in to publish", "set your public name first", "TypeError: Failed to fetch", a "sign in" button for somebody signed in, or nothing at all for a vote | confusing | slow network |
| C25 | Discover stutters under the pointer: every row crossed rebuilds the whole cloud | slow | slow network |
| C26 | A draft's own text takes 30 s cold, behind the TeX download, under Monaco's own "Loading..."; a paper's first page waits 15 s to be asked for | slow | slow network |
| C27 | Someone can publish a row with your draft's id and lock you out of updating your paper; an idea can be signed with any name. By request only, not from the site. `sql` | broken | troublemaker |
| C28 | A theorem in a paper with its own macros gets no card | missing | LaTeX pro |

## D. Small

- Discover: descenders cut off in titles, "1 pp", preview frames that change after they're drawn, the search box's focus ring off the edge. (reader, phone)
- /f/<field>: going back folds the list and throws an error in the console. (reader)
- /publish: a rule through a label (phone, idea person); "publish now" looks ready with an error in the paper (first-timer); a title over 500 letters only says "Publishing failed." (troublemaker)
- Sign-in's grey buttons don't say it's the age box. (first-timer)
- /later says "press \readlater", which a phone never shows. (phone)
- Text under 12px, small targets, one 13px input, the footer's unnamed squares. (phone)
- Margin notes: grey too faint, note not tied to its button. (keyboard)
- The "?" sheet lacks the editor's keys; \keys ignores Escape. (keyboard, LaTeX pro)
- The outline shows labels as titles. (LaTeX pro)
- A gap before a comma in a report's signature; a hover label over the comment it's about; hidden comments still counted. (referee)
- "admin" and "settings" are offered as usernames; invisible characters pass as writing. (troublemaker)
- Jumps while loading: the header when "sign in" appears, a paper's date, the footer on /f/<field>, a draft's text. (slow network)
- Addresses: /discover is a 404, /documents/not-an-id loads forever, a cut-off link shows a bare 500, missing pages answer 200, a new author's page can stay titled "no one here". (hunter, troublemaker)

## The last run

The same ten, once more, on the finished site (26 Dec). Each report ends with its own "Last run". "Then" is what happened to what they found this time.

| who | of the first findings | new this time | then |
|---|---|---|---|
| first-timer | 11 of 13 fixed | a starter's abstract got published as theirs; "answer with a paper" was signed "Your Name" | fixed |
| LaTeX pro | 15 of 17 | a preamble click moved the PDF; cards quoted `\ref`s to nothing | fixed |
| reader | 8 of 11 | a field page forgot its month on the way back | fixed |
| hunter | 10 of 12 | ideas ranked over the paper they're about; a date typed as 2026-05-15 found nothing | fixed |
| idea person | all but 2 | whoever asked a question wasn't told of the paper answering it; what you'd typed was lost when the box closed | fixed |
| referee | most | a reply couldn't answer a reply; muted people's notes and reports still showed | fixed |
| phone | most | hidden tooltips widened the page; the margin strip was off the screen | fixed |
| keyboard | 14 of 19 | a question opened by keys left the focus behind; \publish didn't say aloud what was missing | fixed |
| troublemaker | most | opening a draft saved it again; some questions couldn't be cited without breaking the paper; muted people on field pages and in trees; dates set by request | fixed, the last one by `sql` 10 |
| slow network | 11 of 14 | a save whose answer was lost looked like somebody else's newer copy; losing the line in a first compile blamed the paper; words typed before a draft arrived were wiped | fixed, and the stutter on Discover |

Still there, on purpose or for later: a missing page answers 200 (it says so, and isn't indexed); a paper read aloud is one run of words; the editor's panel labels look like code; the paper's own type is small on a phone until you zoom; an endless loop, once fixed, waits for the next key or \stop.

## What nobody covered

A real phone, Safari, a real screen reader, Google sign-in, two-factor and email. Those need him.
