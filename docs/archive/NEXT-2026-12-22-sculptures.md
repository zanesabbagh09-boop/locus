# NEXT: \locus, refined (plain dots, no stars, simple sculptures, growth, clean screen)

Branch `redesign-everywhere`. Nothing pushed, `main` untouched. REPORT.md and this file stay uncommitted.
Brief: "the new locus is close" (2026-12-22): no glow, no stars, simpler sculptures, real growth, a clean screen by default. Stages A to I, A to E one commit each.

## Done
- The world before it (stages A to D of the dot sculptures): `f66d7b6` `f927b5a` `dffbdbf` `aa1da5c`.
- What was left uncommitted of its stage E, checked and committed first: `a390791` names touch their sculptures, `1696ad1` last leftovers, `ecd0927` DESIGN.md.
- "Before" pictures, from `ecd0927`: $S/shots/out/old/*.png, Discover and /about stills in $S/shots/cloud/plain-before/.

- A `7eb0732` plain dots, no glow, no stars. Discover and /about's rose proven unchanged (29 stills, 0 pixels). Pictures: ~/Developer/theorem-shots/redesign-everywhere/world/A-*.png

## Now
- B: rebuild every sculpture as a dotted icon in lib/locus/map/sculptures.ts, (stage, seed) -> points; contact sheet at scores 1, 3, 6, 10, 25 from the front and 45 degrees. Delete the clay (lib/locus/map/sculpt.ts).

## Left
- C growth, D \show, E layout, F drive, G tests, H self-review, I DESIGN.md + REPORT.md.

---

# Before this: where the overnight run ended

Branch `redesign-everywhere`. Nothing pushed, `main` untouched. REPORT.md and this file stay uncommitted.
The run's brief: job 1 (font), job 2 (the locus map + the /about rose), the overnight queue (13 items), the wrap-up.

## Done
- `5271744` [type] back to fira sans, layout kept (job 1, complete)
- `e5a83e5` [locus] remove the world (2a). /locus, profile MapPanel and /about's sample are stubs until 2g.

## Now
- `9c0748b` [locus] the map: reading and topics (2b/2c)
- `88a8351` [locus] the map: drawing and moving (2d/2e/2f; probe $S/shots/probe-map.mjs: 17/17 pass)
- `34e307d` [locus] the map everywhere (2g + DESIGN.md)
- `2b196ec` [about] the locus rose in dots, as it was (2h)
- 2i/2j done. JOB 2 DONE.
- Queue 1 (rest of phase 3) DONE:
  - `29b97ff` [everywhere] a paper's family tree (+ sampleFamily for ?demo=N)
  - `7a03f88` [everywhere] a theorem's card page
  - `f598d21` [everywhere] /publish on the field system
  - `835b1ca` [design] the last three pages in DESIGN.md
  - shots: ~/Developer/theorem-shots/redesign-everywhere/overnight/phase3/
- Queue 2 (security) DONE: `800c6ba` [security] the routes, audited and tested (test:api 23/23 against :3111)
- Queue 3 DONE: `8f75ef1` [db] MIGRATIONS-TODO.md + 20261221000000_limits.sql (test:db 143/143). Probe scripts: $S/probe-db2.mjs, probe-db3.mjs (read-only).
- Queue 4 DONE: `b90925d` [seo] scholarly metadata, checked (tests/meta.test.mjs 8/8 on :3111)
- Queue 5 DONE: `aa45033` [states] loading, empty and error, everywhere
- Queue 6 DONE: [keys] (probe $S/shots/probe-keys.mjs 14/14)
- Queue 7 DONE: [type] the Fira sweep (probe $S/shots/probe-fonts.mjs: clean on 31 routes x 2 widths + editor)
- Queue 8 DONE: `2d7cdd7` [cleanup] dead code (scans: $S/deadcode.mjs, deadexports.mjs, deadcss.mjs)
- Queue 9 DONE: `e27ba6c` [a11y] axe 0 violations ($S/shots/axe.mjs)
- Queue 10 DONE: `e10de23` [perf] CLS paper/profile/editor to ~0; Graph3D lazy. Numbers in REPORT.md.
- Queue 11 DONE (no commit: nothing broken; crawl in REPORT.md). The crawler is $S/shots/crawl.mjs; it goes into test:e2e.
- Queue 12 DONE: `55e022c` [phone] embed card fits; hints on screen; tap sizes.
- Queue 13 DONE: `da7341b` [e2e] test:e2e + CI. The whole queue is done (04:02).
- FINAL WRAP-UP DONE (04:15): all checks green on a clean build of HEAD (see REPORT.md "good morning"); DESIGN.md `68753b7`; morning summary at the top of REPORT.md.
- STOPPED. Nothing is in progress. Nothing pushed. Next is yours: read REPORT.md's "good morning", restart the :3000 dev server, run the SQL in MIGRATIONS-TODO.md when ready.

## Left
- Nothing from the brief. The open questions are under "decisions for me" in REPORT.md; the known gaps are under "what's left" there.
