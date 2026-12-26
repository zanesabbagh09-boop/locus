# latex pro

Ten years of LaTeX, used to Overleaf. Wrote a 17-page paper (own macros, `\DeclareMathOperator`, theorem environments with `\cref`, a booktabs table, a wide table, TikZ, pgfplots, align, 14 footnotes, BibTeX, `\url`, `\texttt`), broke it on purpose, tried every font, exported it, published it, then published a second version with a note. Got there, but not with the preamble I'd normally paste: three of its ordinary lines had to change first, and the published abstract says something my paper doesn't.

Paper: `/p/energy-bounds-for-lorem-operators-3ea1` in the test world. Pictures are in `../theorem-shots/finetune/personas/latex-pro/`. The fonts were tested on the build running on 3130, which doesn't have commit 1ec0343 (the Times, Charter and Helvetica fix) in it.

Compile times, 17 pages, as the editor reports them:

| | |
|---|---|
| first, new browser (fetches packages) | 16 to 18 s, after the engine's own download |
| second and third, nothing changed | 3.8 s, 6.9 s |
| after typing two words | 6.7 s |
| with a bibliography | 6 to 7 s |
| first use of a font | Times 26 s, Fira Sans 19 s, Charter 14 s, the others 7 to 10 s |

## Findings

1. **The published abstract loses my macros, so it states something else** (broken, high)
   The abstract is `$\norm{Au} \le C\,\abs{\tr A}$`. The PDF is right. The paper's page says "We prove that Au ≤ C A": no norms, no absolute value, no trace, and no sign that anything is missing. `\newcommand`s with arguments aren't known outside the PDF. `lib/tex/abstract.ts` `abstractFrom` hands the abstract on without the paper's macros, and unknown commands then vanish. Expected: the macros expanded. Picture: `13-paper.png`.

2. **One unknown `\cite` key, or one BibTeX warning, stops the whole paper** (broken, high)
   `\cite{nokey}` gives "BibTeX failed: check the bibliography file and full log", with no line and no key. Taking `journal` out of an `@article` does the same. The log says only "(There was 1 warning)". Overleaf prints [?] and carries on. BibTeX exits with 1 for a warning, and the engine treats any exit code but 0 as a failure: `node_modules/@siglum/engine/src/worker.js:2052`. The unknown key was tried twice, the missing field once.

3. **`\usepackage[margin=1in]{geometry}` doesn't compile** (broken, high)
   Probably the most common line in anyone's preamble. The answer is "geometry. is loaded twice with different options.", but I loaded it once: locus loads it first, without options, in `theorem-design.sty` (`lib/design/buildCompileInput.ts`, `\RequirePackage{geometry}` in the class/after hook). The message has a stray full stop and points at the line after (see 9). Tried three times. Picture: `2-t9.png`.

4. **`\texttt`, `\url` and `\verb` fail in Times, Charter and Helvetica, and `\mathcal` fails in Libertinus** (broken, high)
   Each in a new browser with a small paper:
   - Times: `Font OT1/ntxtt/m/n/12=txtt not loadable`, as you knew. It does compile if the paper has T1 and lmodern.
   - Charter and Helvetica: `Font ectt1200 not found`. The message blames `\usepackage[T1]{fontenc}`, which the paper doesn't contain; the font's own setup adds it.
   - Libertinus: `Font U/stixcal/m/n/12=stix-mathcal not loadable` for any `\mathcal`. Seen twice, in two papers.
   - Fine: Computer Modern, Latin Modern, Kp-Fonts, EB Garamond, Fira Sans.

   1ec0343 looks like it covers the first two. I didn't test it. Its title doesn't mention Libertinus.

5. **On the paper's page, the contents say "p. 1" for every section** (broken, high)
   Any paper with `\tableofcontents`. All 15 sections say p. 1 (the conclusion says p. 2) and the links go to page 1. `components/PaperPages.tsx:311-338` looks for each title in the pages' text and finds it in the paper's own contents list first. `\proofmap` has the right pages. Picture: `crop1.png`.

6. **"Undefined command" names the wrong command when the mistake is inside a macro** (broken, medium)
   `\newcommand{\foo}[1]{\textbf{\nosuch #1}}` used as `\foo{\today}` answers "\today isn't a command LaTeX knows". With a typo inside my `\abs` it blamed `\tr`, which I define two lines below. The line given is where the macro is used, which is fair. `lib/compiler/texErrors.ts` `unknownCommand` takes the last command on TeX's `l.N` line; inside a macro, the culprit is on an earlier line of the log. Picture: `17-macro.png`.

7. **My `[11pt]` and `\geometry{margin=2in}` are ignored without a word** (confusing, medium)
   `\documentclass[11pt]` comes out at 12pt and `\geometry{margin=2in}` at 1in margins (checked by printing `\f@size` and `\textwidth`). The panel winning is on purpose, but nothing says so, and the source reads as if it were obeyed. Expected: the source wins, or a note.

8. **An environment that's never closed gives a chopped message at the wrong end of the file** (confusing, medium)
   "\begin{lemma} on input line 110 ended by \end{do", pointing at l.412, `\end{document}`. There's a plain sentence for this in `texErrors.ts`, but TeX wraps its log at 79 characters, so the pattern never sees the closing brace. "go to line" should go to 110. Tried twice.

9. **Errors in `\usepackage` lines point one line too low** (confusing, low)
   geometry on line 3 is reported at l.4; a misspelt package on line 10 at l.11. The box then shows an innocent line, `\usepackage{amsmath,…}`, in red.

10. **T1 with microtype gives a raw, cut-off message** (confusing, medium)
    `\usepackage[T1]{fontenc}` alone gets a good answer (add lmodern). With microtype in the full paper it's "pdfTeX error (font expansion): auto expansion is only possibl", at l.106, a line of lorem ipsum. Same cause, same fix; only the message is missing. Tried four times. Picture: `17-expansion.png`.

11. **No warnings: an undefined `\ref` compiles in silence** (missing, medium)
    `\ref{nope}` prints ?? and the bar says "compiles". In 17 pages I'd publish that without noticing. Overleaf counts warnings, and I looked for that here.

12. **My theorem gets no card** (missing, medium)
    The paper has a theorem, a definition and 14 lemmas, but no `\cards` line, and `/card/1` is a 404. From reading the code, not from a test: `lib/publications/extractFragments.ts:45` knows only macros without arguments, so a statement that uses `\norm{…}` is dropped. The same fix as 1 would likely cover it.

13. **Publishing right after a graph goes in is refused, in red** (confusing, medium)
    "The graphs are still being finished. Try again in a moment." I'd opened the paper and pressed "publish now"; the message was still there a minute later, long after the graphs were done. Expected: it waits, then publishes. Picture: `13-published.png`.

14. **Two "update publication" buttons, one above the other** (confusing, medium)
    On a published paper, `\publish` opens a second bar under the "live" one. Both have the same white button, and only the lower one has the "what changed?" box, so the upper one updates with no place for a note. Picture: `14-bar.png`.

15. **The outline shows labels as part of the title** (ugly, low)
    `\section{Introduction}\label{sec:intro}` is listed as "introductionsec:intro". `app/documents/[id]/page.tsx:107`: the pattern's `\{(.*)\}` runs to the last brace on the line. Picture: `5-topdf.png`.

16. **The published page has no link to its source** (missing, low)
    `/p/<slug>/source` works and serves the .tex, but I found no link to it on the page, and its comment mentions a [source] link on Discover that I couldn't find in the code.

17. **Small things in the editor** (ugly, low)
    - The "couldn't find that in the source" note is squeezed into a narrow column at the right edge when the click was near it (`5-tosource.png`).
    - Escape doesn't close `\keys`; it stayed open over the publish bar (`12-publish.png`).
    - Going to `\graphs` and back puts the source at line 1, while the status bar still says ln 414 (`12-src.png`).
    - The page count reads "? pages" for a moment after each compile.
    - One graph of x² adds about 170 lines of coordinates to the source.

## Fine

- Everything else in the paper compiled: cleveref, mathtools, booktabs, resizebox, TikZ libraries, pgfplots, hyperref. So did natbib, siunitx, xcolor with dvipsnames, babel, listings, enumitem, subcaption and algorithm in small tests. References come out right, with `\bibliographystyle{alpha}` too.
- The missing brace, the plain undefined command, the extra & and the misspelt package ("did you mean microtype?") get clear messages; the first three are on the right line. The last good PDF stays up.
- ⌥↵ to the PDF, find and replace over the whole paper, undo in one step, the references panel.
- A graph inserted with the cursor after `\end{document}` still lands inside the document.
- PDF, .tex and .zip all download; the zip has the .bib, the style files and the PDF. I didn't compile the zip elsewhere (no TeX on this machine).
- Version two: the note, the line-by-line change and each version's PDF are all in the history.
- Not checked: the PDF-to-source jump on body text (my one double-click hit a page number in the contents), and the published page on a phone.

## Last run

Dec 26, same 17-page paper plus small ones. Pictures: `/private/tmp/claude-501/s/767016195587/scratchpad/last/latex-pro/`.

1. Abstract loses macros: fixed.
2. Unknown `\cite` or a BibTeX warning stops the paper: fixed, prints [?].
3. `[margin=1in]{geometry}`: fixed.
4. Fonts with `\texttt`, `\url`, `\verb`, `\mathcal`: fixed, all four compile.
5. Contents say p. 1: fixed.
6. Wrong command named inside a macro: fixed, and it points at the macro's line.
7. `[11pt]` and `\geometry` ignored: fixed, the source wins.
8. Unclosed environment: fixed, right line and a plain sentence.
9. One line too low: fixed for a misspelt package.
10. T1 with microtype: **still there in the full paper** (twice): "auto expansion is only possiblThis is pdfTeX, Version…", l.109. A tiny paper gets the good message. The rule in `texErrors.ts:227` wants "possible"; the text is cut at "possibl".
11. Undefined `\ref` in silence: fixed, except in lists (new 5).
12. No card for my theorem: fixed, it has one now (but see new 8).
13. Publishing right after a graph: fixed, it waits (under 18 s) and publishes.
14. Two update buttons: fixed.
15. Labels in the outline: fixed.
16. No link to the source: fixed, `.tex`.
17. Small things: Escape closes `\keys` (fixed). `\graphs` and back **still** shows line 1 while the bar says ln 300. "? pages" **still** flashes after a compile. The squeezed note and the length of a graph's code: not rechecked.

New:

1. **The page number is wrong after every jump to the PDF** (broken; medium). Click a line in the source, or ⌥↵: the bar says "page 17 / 17" on pages 2, 3, 7, 10, 11 and 16, until you scroll by hand. `PdfViewer.tsx:51` counts every child of the panel; probably the highlight, added after the last page, is counted too. `a11-goto.png`
2. **Clicking a preamble line throws the PDF to equation (2) on page 2** (confusing; medium). Lines 2, 5, 12, 14 and 17 all did it. `lineToPdf` (`lib/editor/synctex.ts:58`) takes the nearest mark up to 40 lines away. Expected: the PDF stays put. `a13.png`
3. **`\references` lists `\url{…}` as "rlhttps://locus.pub/…"** (broken; medium). Any entry with `howpublished = {\url{…}}`, so every citation copied from locus. The PDF is right. `bibPlain` (`lib/references/bibtex.ts`) reads `\u` as an accent. Seen once, plus the code. `a3-refs.png`
4. **Without an abstract, the opening loses its citations and references** (ugly; medium). "after [2] and [1, 2], by [2, p. 3]. See Section 2." becomes "after and, by. See Section." on the paper's page and on Discover. `excerptFrom` (`lib/tex/abstract.ts:204`) drops them; `abstractFrom` already numbers `\ref`. `a7-cite.txt-top.png`
5. **An undefined key in a list gets no note** (missing; medium). `\cite{abc,nokey}` and `\cref{a,nope}` print ? and ??, and the bar says "compiles". `lib/compiler/notes.ts:47` looks for `{nokey}` with nothing beside it. `a3-warn.png`
6. **A `\title` in the source isn't the published title** (confusing; medium). The PDF says "Energy Bounds for Lorem Operators", the page's headline what the panel says. A pasted paper leaves the panel at "Untitled Article", with no hint that they differ. Two papers. `a9-title.png`, `a9-pub2.png`
7. **A definition's card has a "read the proof" button** (confusing; low). `CardActions.tsx:26`, always the same words. Seen once. `a8-card1.png`
8. **My theorem's card says "Let A be as in . Then" and cuts the formula off** (broken; medium). `unref` (`extractFragments.ts:56`) drops the `\cref`. The wide equation stops at "‖Au −" at the card's edge; by the code (`TheoremCard.tsx:33`) it scrolls sideways, but nothing shows that. Seen once; the downloaded image wasn't checked. `a8-card2.png`

Works: `\url` in BibTeX with no packages and with hyperref; removing the reference, or the `\cite` too, and recompiling; "or cite it in a new paper"; [2] as a link with its preview, day and night, and by tap at 390; a hyperref paper's contents and `\ref` links, and back. `\href` is there with the right address (not clicked).
