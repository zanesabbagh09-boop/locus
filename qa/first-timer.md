# first-timer

Never seen locus, no LaTeX. Landed on the front page signed out, read /about, signed up with an email code, pressed \create, typed a few plain paragraphs about bread with a list and a guessed formula, published it, found it on Discover and on the profile, changed a sentence and published the change. 1440 wide, night theme only.

Got there: "Why bread rises" is published at /p/why-bread-rises-3d7e and the update went live. But what was published isn't what was typed: most of the first paragraph is missing, the list is one line, and the formula is wrong. Nothing on the site said so.

Pictures are in ../theorem-shots/finetune/personas/first-timer/.

## Findings

1. **A % in ordinary writing silently deletes the rest of the paragraph** (broken; high)
   Typed "it rises about 50% of the time. Here is what I learned." The pdf, the Discover row, the paper page and the profile all say "it rises about 50" and then run into the next sentence. No error, no warning: the status says "compiles". The only sign is that the words turn grey in the source. An & in the same sentence does get a clear error; the % that loses text gets nothing. This is how LaTeX works, but a newcomer expects at least the kind of help the & got. `7-compiled.png`, `8-disc-row.png`

2. **Enter accepts a suggested word instead of starting a new line** (broken; high)
   Typed a list, one word a line. After "- yeast" a small box offers "Yeast" (a word used earlier). Pressing Enter changed the word to "Yeast" and didn't make a new line. Typed quickly, "- flour, - water, - yeast, - salt" came out as "- flour- water" and "- Yeast- salt". The yeast case happened three times out of three, twice at a human pace. The flour case only happened when typing fast. `4-typed.png`, `11-popup.png`

3. **After "update publication", it says to try again and keeps saying it when it's ready** (confusing; high)
   Changed a sentence and pressed "update publication" straight away. A red "The preview is still updating. Try again in a moment." appeared and was still there 20 seconds later, with the preview long finished ("compiled in 0.8s"). Nothing was published. Both update buttons do it, one try each. Someone new either thinks it's stuck or leaves believing it was sent. Expected it to wait and then publish. `9-updated.png`
   Cause: components/LiveBar.tsx:72 can wait for the preview, but its button calls `update(false)`. The message comes from app/documents/[id]/page.tsx:567.

4. **A list typed with dashes comes out as one run-on line** (confusing; medium)
   "What you need:" and then "- flour" and "- Yeast" on their own lines became "What you need: - flour - Yeast" in the pdf. Looked for a list button: the toolbar has font, size, colour, spacing, margins, paper, page numbers and graph, but nothing for a list, bold or a formula. `7-compiled.png`

5. **The formula advice leads to a wrong formula that says it's fine** (confusing; medium)
   Typed "size = start x 2^(hours/1.5)". The error said to wrap it in $…$, which was clear enough to follow. The result reads "size = startx2" with only the bracket raised and "hours/1.5)" back on the line. The status says "compiles", so it looked done. `7-compiled.png`

6. **The first screen of \create is all code, with nothing saying where to type** (confusing; medium)
   It opens with \documentclass, \usepackage and \begin{document}, and the cursor is on line 1, not on "Begin writing your article here." at line 14. The side panel's labels are code too: "% fills \maketitle", "\begin{abstract}". \keys looked like the help, but it lists shortcuts and never says how to make a paragraph, a list or a formula. `3-create-later.png`, `10-keys.png`

7. **The front page doesn't say what locus is, and \about isn't in the top bar** (confusing; medium)
   Signed out, the first screen is "new papers today" and a cloud of dots. The top bar's visible items are \discover, \later, \write, \create and sign in. \about is in the footer, and in a menu under \discover that isn't showing until you use it. Once found, /about explains it well, though its first sentence relies on "LaTeX" and "typesets". `1-front.png`

8. **The author name starts as the front half of your email address** (confusing; medium)
   \author was already filled with "first.timer", from first.timer@example.test, and it was printed on the pdf. It's easy to publish without noticing. Changed it by hand. `3-create-later.png`

9. **"publish now" looks ready when the paper has an error** (confusing; low)
   With the & error showing, the button was bright and could be pressed; only then did it say "Fix the LaTeX errors shown in the preview first." With no title, the same bar greys the button and says what's next, which was much clearer. `4-typed.png`, `5-pub1.png`

10. **The publish bar and the live bar show the same button twice** (confusing; low)
    With a change waiting and \publish open, there are two "update publication" buttons, one above the other. Only the lower one asks what changed. `9-bar.png`

11. **The greyed-out sign-in buttons don't say why** (confusing; low)
    Filled in the email and "send me a code" stayed grey. The reason is the unticked "I'm 13 or older" box above; nothing points to it. `2-notick.png`

12. **Having published under a name, you still can't comment** (confusing; low)
    The paper and profile say "Fern Timer", but the comment box says "set your public name in \settings first". `components/Discussion.tsx:173`

13. **The profile's empty line isn't English** (ugly; low)
    "% no a bio, where you work or study, a website, a photo yet." On the same page "\prime 37,549" and "\crest" mean nothing to a newcomer. app/u/[id]/ProfilePage.tsx:357. `10-profile.png`

## Fine

Signing up took a minute, and the code step is clear. Errors name the line in plain words, and the advice for & worked. The missing-title hint is good. "published. it's on discover now." was true: the paper was first on Discover, and it was on the profile. The update, once it went through, said so plainly. No console errors or failed requests in the runs that finished.
