# final: report

Branch `final`, 26 December 2026, off `ship-1226` (main plus softer-night, graphs, covers and panels: the presets and most of what's finished here aren't in main yet). Not pushed. No Supabase writes. The report before this one is `docs/archive/REPORT-2026-12-26.md`.

## A. \design

![design](../theorem-shots/final/design/design-1440-black.png)
![a pair that's hard to read, and the resets](../theorem-shots/final/design/design-warning.png)
![a navy page: graphs and covers follow](../theorem-shots/final/design/navy.png)

- The four looks are pictures of the paper you're writing. Spacing came out of "more". The sketch in the middle is gone: the PDF is right there.
- Every option was compiled and the PDF measured (`scripts/test-design-pdf.ts`): the letters' size and font, the gaps, the edges, the colors, the page number. **None did nothing**, so none was removed.
- Every control was pressed in the editor: the PDF redrew by itself each time, about 2.5 seconds after. A font's first use takes longer (Times: over 15 seconds), as its files are fetched once.
- "reset to default" on each setting that isn't at its default, and for all of them at the foot (it asks once).
- "set in your LaTeX" now also covers what's written in the body and wins there: `\pagecolor`, `\linespread`, `\parskip`, `\pagestyle`, `\setcounter{page}`; and a font package you load.
