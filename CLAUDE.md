# locus

A LaTeX writing and publishing site (locus.pub, once "theorem"). Next.js 16 App Router, React 19, Tailwind 4, TypeScript, Monaco, Supabase, pdf.js, KaTeX, and pdfLaTeX in the browser (@siglum/engine).

@AGENTS.md
@TASTE.md

## Rules that never bend

- **Never push. Never touch `main`.** Work on a branch, one commit a stage, tagged like `[locus] …`, authored as Zane Sabbagh <zanesabbagh09@gmail.com>.
- **localhost uses the LIVE database.** No writes, no migrations, no test accounts, papers or drafts. Look at things with `?demo=N` (made up in memory).
- **SQL is written down, never run**: a file in `supabase/migrations/` and an entry in MIGRATIONS-TODO.md. He runs it.
- **Drafts are private.** They show on their writer's own pages and nowhere else. `visible()` in `lib/locus/map/sources.ts` is the gate; `npm run test:privacy` tries to get past it.
- Never delete his files or a feature he didn't name. Say what you'd remove instead.

## How to talk to him

Short, blunt, casual. What changed, what to open first, what he has to decide. No recap of the steps.

## Where things are

- PRODUCT.md: what locus is. DESIGN.md: how it looks (read the section you're touching, not all of it). TASTE.md: what he's said yes and no to.
- NEXT.md: what's in progress. Read it first, keep it current, keep it under a page.
- REPORT.md: the last piece of work only. Older ones go in `docs/archive/`.
- `lib/features.ts`: things built and switched off (gazette, journals, problems, seminars). Leave them off.
- `/dev/kit` and `/dev/curves` in development: every dot graphic, every curve.

## Working

1. Read NEXT.md, TASTE.md and the code you'll touch. Then write the plan in NEXT.md in a few lines.
2. **A new look gets one small proof first**: one screen or one sheet, committed on its own, before the rest is built on it. Two full nights were lost to building a whole world before he'd seen a corner of it.
3. If he says "it's off" and can't say why, don't refine it. Find the rule in TASTE.md it breaks, or change the idea.
4. Look at your own work in a browser, in both themes, at 1440 and 390, empty and full. Then fix what you see.
5. `npm run check` before every commit (types, lint, taste, unit tests). `npm run build` and the browser tests before you say it's done.
6. Turbopack sometimes serves old CSS: if a style doesn't show, stop the dev server and `rm -rf .next`.

| | |
|---|---|
| `npm run check` | types, lint, taste, `test:levels`, `test:map` |
| `npm run test:db` | the migrations and row rules, in memory (safe) |
| `npm run test:e2e` · `test:api` | a running site (`LOCUS_URL`), reads only |
| `npm run test:privacy` | needs a build against `http://127.0.0.1:54321` (see the file) |
| `npx -y tsx scripts/test-papers.ts` | compiles real papers |
