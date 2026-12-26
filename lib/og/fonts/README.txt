Fonts for the link-preview images (lib/og/card.tsx).

  og-haas.ttf, og-haas-bold.ttf
      Alte Haas Grotesk 400 and 700, by Yann Le Coroller, from his own download, unchanged. Freeware; it is passed on
      with its text file: ALTE-HAAS-LICENCE.rtf.
  og-sans-bold.woff, og-sans-bold-ext.woff (letters Alte Haas has not got)
      Fira Sans 700 (latin, latin-ext), from @fontsource/fira-sans 5.3.1. License: FIRA-SANS-OFL.txt.
  og-plex.woff
      IBM Plex Mono 400 (latin), from @fontsource/ibm-plex-mono 5.2.7. License: PLEX-OFL.txt.

The image renderer can't read WOFF2, and a preview needs math symbols, so these are cut-down copies:

  og-serif.ttf, og-serif-italic.ttf, og-mono.ttf
      Computer Modern Unicode (CMU Serif roman/italic, CMU Typewriter Text), from app/fonts,
      converted to TrueType. License: OFL.txt. It reserves the name "Computer Modern Unicode",
      so these modified copies are named "Locus OG Serif" / "Locus OG Mono".
  og-math.otf
      Latin Modern Math (the math symbols, Greek, arrows, ℝ ℕ …), cut down.
      License: GUST-FONT-LICENSE.txt (LPPL 1.3c, http://www.latex-project.org/lppl.txt);
      renamed "Locus OG Math" as it asks of modified copies.
  og-scripts.ttf
      DejaVu Serif's superscript and subscript characters (x², xₙ). License: DEJAVU-LICENSE.txt;
      renamed "Locus OG Scripts".

The rest were subset with fontTools to the characters a preview can contain.
