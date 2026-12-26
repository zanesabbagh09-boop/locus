# finetune: report (in progress)

Branch `finetune`. Nothing pushed, `main` untouched, no database written to.

## 0. the `\locus` page is gone
- Deleted: the route, everything only it used in `lib/locus/` and `components/locus/`, its tests, the level system, its share pictures, its step on /about, its links on profiles and papers, `\locus` in the bar, the phone menu, the command line, the keys (`g l`) and the sitemap.
- `/locus` with any query and `/garden` open your profile, or Discover signed out (`lib/supabase/proxy.ts`).
- Stays: Discover and its cloud, the dot kit, /about's rose, the name, the mark. `lib/locus/` is what Discover, profiles, field pages and the gazette read with.
- Publishing leaves you in the editor with a link to the paper again.
- Checked: `test:db` 143, `test:api` 31, `test:e2e` 25, `test:privacy` 13, every internal link crawled (55 pages, no 404, no console errors).

## decisions for me
- `/api/locus` stays: the switched-off gazette reads from it.
- `20261204000000_garden.sql` is now `…_lists.sql` (same version number, same SQL).
- PRODUCT.md's positioning had "one shared map" as a fourth point. It's gone with the page.
- The archived report had its `\locus` sections cut. The original is in git at `4ae52f9`.
- The half-built rings were never committed. A patch is in `~/Developer/theorem-shots/locus-rings/unfinished-rings.patch`.
- `refs/locus/` (your pictures, not in git) is untouched.
