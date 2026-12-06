Fonts for the link-preview images (app/opengraph-image.tsx, app/p/[slug]/opengraph-image.tsx).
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

All were subset with fontTools to the characters a preview can contain.
