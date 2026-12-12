# locus-levels: report

Branch `locus-levels`, off `main`. Before branching, I merged the earlier branches into main locally:
- main fast-forwarded to settings-dashboard;
- discover-tweaks merged on top (merge commit `2954f61`; the only conflict was this file).

Nothing is pushed.

**No database changes.** No migration and no new column. The only database contact was read-only: the site data through `/api/locus` (to see the vote data), and the profile's ordinary reads. The screenshots ran on a production build of a copy of the code, partly against a fake Supabase.

**Checks**
- Typecheck clean.
- Lint: 0 errors.
- Production build passes.
- `npm run test:levels`: 7 tests, all pass (level thresholds, rebirth counting, evolution picking, moods, streaks, caps).
- **The site's plant is unchanged.** Old and new `buildLocus` produce byte-identical models (every position, size, color and label) for 1, 40 and 600 papers, at two levels of detail.

## What's built
- **Levels** (`lib/locus/levels.ts`, no imports):
  - Rungs, as you specified: \sprout 1, \bloom 5, \double 10, \branch 25, \crown 50, \ascended 100.
  - Rebirth: a plant holds 100 papers, and paper 101 starts plant 2 at \sprout. Two plants = lv7 \grove; from paper 201, lv8 \forest.
  - Each rung's whorls, stem, roots, side roots, leaves, aura, power circle and rings follow your table.
  - **Groves** (`lib/locus/grove.ts`) build each plant with the same builder and set them side by side: older plants smaller, roots overlapping.
- **Growth from the existing plant** (`lib/locus/build.ts`): no second plant system.
  - `buildLocus` takes an optional `grow`. Without it, the site's plant and the garden are built exactly as before.
  - `petalAt` takes the heart, length, width and sharp tips as parameters.
  - Heart, stem and roots read their sizes from the level.
  - Added inside the same builder: leaves, branches with r = cos 5θ roses, thorns, aura, power circle, orbit rings, evolutions, moods, the seed, the level-up burst.
- **Motion on the GPU** (`components/LocusMap.tsx`):
  - One new attribute, `aMove` (a direction, plus a kind and phase), and three uniforms (`uTime`, `uFlare`, `uBurst`).
  - Six kinds of motion: streaks that rise and fade, fireflies, the burst, the widening circle, ripples, falling dots.
  - Still one draw call, with no JavaScript per point per frame.
  - With reduced motion, time is held still and nothing flares.
  - The site's map has no `aMove` buffer, so all its points are kind 0 and draw as before.
- **What grows what:**
  - **Petals:** papers, as before.
  - **Branches** (lv4+): ideas by others that build on their papers; at most 4, 6 or 8. Without any: 2 bare branches with buds.
  - **Roots:** their ideas plus builds add more roots, and longer ones.
  - **Stem:** the writing streak, counted from the same days as their writing calendar. It's only counted when the calendar is theirs or public.
  - **Thorns:** referee reports they wrote, at most 12.
- **Evolutions:** \proof, \canopy, \circuit and \orbit. Each needs 10 or more papers, at least 40% of them in one field. Other fields keep the default shape.
- **Moods:**
  - \dormant, \new, \streak and \trending, as specified.
  - `?mood=` previews one, in development only.
  - Publishing wakes a dormant plant: a paper in the last 48 hours cancels dormant.
- **Level-up:**
  - The first time someone sees their own plant at a new level (stored per user in localStorage), it flares and settles over about 3 seconds.
  - Then one line, `\crown · lv 5`, and `\share`. Share makes a 1080×1920 PNG (checked: plant, level, name, locus.pub). It uses the phone's share sheet where there is one, otherwise a download.
  - With reduced motion there is no flare; the line still appears.
- **Profile:**
  - `\crown · lv 5` under the name, with a hairline bar ("37 / 50 to \crown").
  - Pressing the level opens the what-grows-what panel.
  - The plant sits in a panel after the numbers.
- **/locus?view=yours:** the same plant, full screen (also `?who=<id>`). "yours" is added to the view switch.
- **`?demo=N`:** works on `/locus?view=yours` and on profiles, in development only. Checked at 1, 5, 10, 25, 50, 100, 150 and 250.
- **Performance and safety:**
  - About 60k points desktop and 30k on phones, including groves (measured: 60.1k and 30.0k at lv8).
  - The cap thins the plant's still dust first, then extra dots. It never thins moving points, each thing's bright point, the stem, or anything a level adds.
  - Seeded from the user id.
  - The level code loads only on profiles and /locus, through `next/dynamic`. Discover doesn't import it.

## What's skipped, and why
- **Butterfly:** there's no "featured" concept on locus, only a featured photo inside a paper. Nothing to show it for.
- **Bridge between coauthors:** a paper has a single `author_id`, so there's no coauthorship to draw.
- **The about-page timelapse through the levels:** `components/about/Grow.tsx` is the site plant's timelapse ("the locus of everything"). You said that must stay exactly as it is, so I left it alone.

## Trending threshold
A paper from the last 14 days with 5 or more upvotes.
- I read the live vote data: 7 papers, and none has a single upvote yet, so there's no distribution to take a percentile from.
- 5 is a floor that a lone friend can't reach. Today no plant trends.
- Votes aren't stored with their dates where the map reads them, so "lately" means the paper's own age.
- It's one constant (`TRENDING` in `lib/locus/levels.ts`), easy to raise once there are votes.

## Notes
- The flare fires on the first visit after the feature ships, for anyone who already has a level: "seen" starts at 0.
- On a profile, `?demo` changes only the level line and the plant. The numbers stay real.
- Screenshots: `/private/tmp/claude-501/-Users-zanesabbagh-Developer-theorem/d23d7b6c-f467-4a03-b51f-f70a68b495d5/scratchpad/lv/`
  - `lv-<N>-{desk,phone}-{black,white}.png`
  - `mood-<mood>-…`
  - `flare-{move,still}-<ms>.png`
  - `profile-…`
  - `share.png`
  - `sheet-*.png` (contact sheets)

# discover-tweaks: report

Branch `discover-tweaks`, off `main` (polish-buttons was already merged into it). No database changes. The only database contact was read-only: one GET to see what the broken excerpt stores, plus the screenshots, which were taken signed out against live data. Typecheck clean; lint 0 errors (4 warnings, all in code this branch didn't touch); production build passes.

Screenshots: `/private/tmp/claude-501/-Users-zanesabbagh-Developer-theorem/d23d7b6c-f467-4a03-b51f-f70a68b495d5/scratchpad/disc/`:
- discover-{desk,phone}-{black,white}.png
- hover-*.png, focus-*.png (the bare icons)
- profile-card-*.png (the fixed excerpt)

## What changed
1. **Action row without boxes** (`.locus-bare` in globals.css, `<PostActions bare>`):
   - Upvote, downvote, comment, cite, read later and build on lose their edge on Discover.
   - Unchanged: icons and counts, the green and red votes, counts centered with their icons, the 40×40 hit area (measured), and the filled look while on.
   - Hover fills faintly (`panel`); keyboard focus shows the site's focus ring.
   - The paper page passes nothing, so it keeps its boxes.
2. **pdf / source / replay** are gone from Discover rows. The paper page still has them.
3. **Meta line date in the field color.** One thing you didn't ask for: the field's name was gray (DESIGN.md said so), so I colored it too. The dot, name and date now share one color, which seemed to be what you meant by "the same as the dot and field name". It's a one-line revert in `components/Feed.tsx` if you want the name gray.
4. **Author name in the field color**, underlined at 40% of that color and at full color on hover.
   - Points 3 and 4 use `fieldColor()`. That is the field's text color, already kept at 4.5:1 on black and on white by moving only lightness, custom field colors included (`lib/fieldColors.ts`). No new color math was needed.
5. **Abstract and excerpt previews:** one shared function, `previewParts` in `lib/tex/abstract.ts`, drawn by `components/TexPreview.tsx`.
   - Words: `\%` `\&` `\$` `\#` `\_` become characters; ``''` become curly quotes; `--` and `---` become dashes; `~` becomes a space; `\emph{x}` becomes x; `\cite{…}` is dropped; `\ref{…}` becomes ?.
   - Math: inline math is rendered by KaTeX. If KaTeX fails, the math is shown as cleaned-up text (≈, ³…), never half-drawn. Punctuation after math stays on its line.
   - Used in: Discover (and its search, the same rows), profiles, and the library's read-later cards.
   - **The cause** was `excerptFrom` (what's saved as a paper's excerpt when it has no abstract). It stripped commands inside math and removed braces. It now keeps math whole, so new and updated papers save correct excerpts.
   - **Excerpts already saved** have lost their operators for good. "there IS a skill ceiling" stores `$1.01^ 365 37.8$` with the ≈ gone. The preview gives such scripts back their braces, and shows math with two numbers separated only by a space as clean text: "1.01³⁶⁵ 37.8". It no longer looks garbled, but the ≈ only comes back when the author updates the paper or someone re-saves its excerpt. Re-saving is a database write, so I didn't do it.
   - Not changed: the paper page's full abstract (as asked), and the plain-text summaries for the embed card and link previews (`plainSummary`).

## Where else these show
- `components/Feed.tsx` rows (points 2–4) are also used by the **publish page's preview** (`app/publish/page.tsx`). That preview gets the colored date and author and loses pdf/source/replay; its row isn't bare.
- Profiles and the library don't use these rows. Only their abstract previews changed (point 5).
# settings-dashboard: report

Branch `settings-dashboard`, off `main`. Three commits: settings (4cb022b), tracking (c6014f1), dashboard (b9b580b). Not pushed. Nothing was written to the live database: the only contact was read-only probes to see which tables exist. The schema checks run in memory (`npm run test:db`, PGlite: 138 passed). The screenshots were taken on a production build pointed at a local stand-in for Supabase on 127.0.0.1, with a made-up signed-in person and made-up numbers. Those numbers exist only in the screenshots; the pages show only what the database returns.

Checks: typecheck clean; lint 0 errors (2 warnings, both in code this branch didn't touch); production build passes.

Screenshots (1440 and 390, day and night): `/private/tmp/claude-501/-Users-zanesabbagh-Developer-theorem/d23d7b6c-f467-4a03-b51f-f70a68b495d5/scratchpad/dash/shots/`: dashboard-*, paper-* (one paper's stats), settings-*, chart-hover-*.

## What's real

**Settings** (`/settings`). Every row changes what the site does:
- **account:** photo, display name; username (`/u/<username>`, checked free as you type, warns that old links break); email change through Supabase's confirmation link; the author name new papers start with.
- **writing:** default design, field and license. The license is written on each paper when it's published and shown on its page. Also editor text size and line wrap (the Monaco editor reads them).
- **notifications:** each kind on or off, in the bell and by email. Kinds: upvotes, comments, replies, referee reports, followers, build-ons, cites. Email is a daily digest through Resend (`app/api/notifications/digest`, a cron in vercel.json); every kind is off by default.
- **feed:** muted words (title or abstract) and accounts; "fields you care about" adds a YOURS tab to Discover and makes it the default.
- **privacy:** who can comment (enforced by RLS), build-on (RLS), upvotes on your page (default off), the calendar, Discover and the map, search-engine indexing (noindex).
- **blocked:** a blocked person can't comment, reply, vote, follow or build on your work (restrictive RLS policies). You don't see them on Discover, in comments or in notifications.
- **security:** sign-in methods; sign out everywhere (`signOut({scope: "global"})`); two-factor with TOTP. Enrolling shows a QR code, then a code to verify, and two-factor can be turned off. Once it's on, sign-in asks for a code (`/sign-in/two-factor`, enforced in `lib/supabase/proxy.ts`).
- **your data:** the export .zip now has each paper's .tex, PDF and metadata.json.
- **danger zone:**
  - unpublish all marks papers hidden and never deletes (needs migration 3, below);
  - delete account is a soft delete: you type your username, then the account is hidden at once, banned and signed out everywhere. The purge is `lib/account/purge.ts`, which nothing calls yet.

**Tracking** (`lib/track/client.ts` → `app/api/track`):
- What's counted: shown (a row on screen at least 1s in Discover, a profile or search), opened, read ("% the end" on screen, or 75% scrolled with 20s active), read depth, PDF downloads, and where readers came from (discover / profile / search / another site's domain / direct).
- How it's sent: events are batched and sent with sendBeacon when the page is idle or hidden.
- What identifies a reader: nothing. A random id lives in sessionStorage, not a cookie. The server stores only sha-256(id + paper), which dedupes opens and reads per tab per paper.
- What's dropped or limited: robots (by user agent), the author's own visits, and floods (rate-limited in memory by address; the address is never stored).
- Follows: a follow from a paper page, or one within 30 minutes of opening one of the author's papers in the same tab, stores `source_paper`. Nobody can select that column; it's only counted.
- The privacy policy has a new `\reading` section, and `\analytics` is corrected.

**Dashboard:**
- Pages: `/dashboard` (`\dashboard` under your name in the sidebar) and `/dashboard/<slug>` ("stats" in a published paper's ⋯ menu in the library).
- Ranges: 7 days, 30 days, all time.
- Overview: totals, one points-style chart of opened and read by day (with a table view), and a sortable table of papers.
- Paper page: the funnel, sources, the chart and the totals.
- Upvotes and downvotes are shown separately.
- "readers counted since <date>" marks the tracked counts. Votes and the rest are full history.
- The chart never draws days before counting began.
- Data is read only through security-definer functions that check `author_id = auth.uid()`.

## Skipped, and why
- **@mentions:** locus has no mentions, so there's no toggle. The notifications section says so.
- **Two-factor at the database level:** the site asks for the code, but RLS doesn't require `aal2`. Someone holding only the password session could still call the API directly. Requiring aal2 in every policy is a larger change and should be decided separately.
- **Unpublishing one paper still deletes it**, as before. Only "unpublish all" uses the new mark. Moving the single-paper case onto the mark is a small follow-up.
- **"Fields you care about"** filters (a YOURS tab, made the default). It doesn't weight the ranking.
- **Chart colors:** the dataviz validator fails "lightness band" and "chroma floor" for two pure grays; that is by design, since locus keeps hue for the eight fields. It passes separation for color-blind and normal vision and contrast. The series also differ by shape (filled and ringed dots), and there's a legend and a table.
- **Open rate** is opened ÷ shown, so it can pass 100%, because readers also arrive directly. The label's tooltip says so.

## What you need to do
1. Apply `supabase/migrations/20261213000000_settings.sql`.
2. Deploy this branch. `lib/social/follow.ts` must be live before step 3: it stops selecting `*` from follows.
3. Apply `supabase/migrations/20261213000100_paper_stats.sql`. Counting starts then; until then the dashboard says it isn't set up.
4. Apply `supabase/migrations/20261213000200_unpublish.sql` (below), after you say go. Until then "unpublish all" says it isn't set up.
5. Supabase dashboard → Authentication → Multi-factor: make sure TOTP is enabled (I didn't change project settings).
6. Environment on the host:
   - `SUPABASE_SERVICE_ROLE_KEY`: needed for the track route, the soft delete and the digest;
   - `CRON_SECRET` and `RESEND_API_KEY`: for the digest;
   - `NOTIFY_FROM`: optional; otherwise it uses `GAZETTE_FROM`, then `notifications@locus.pub`.
7. The purge job: when you're ready, run `purgeAccount` (`lib/account/purge.ts`) on rows in `account_deletions` older than your grace period.

---

# concise-about: report

Branch `concise-about`, off `main` after `rose-loader` was merged into it (a local fast-forward; nothing pushed). No database writes: the only database contact is read-only (looking up public profile names), and the screenshots were taken signed out against a production build of a copy of the tree.

## Part 1: fewer words

### The paper page's end

- **\more:** "\more % keep reading" and "% by actuary1_" became one line, "\more by actuary1_" (and "\more in psychology" for the field column).
- **\referee:** one line.
  - With no reports: "\referee % none yet ⓘ" plus a **write a report** button. Signed out, the button leads to sign in.
  - The what-is-a-report sentence is now in the ⓘ (`components/InfoTip.tsx`).
  - The author gets no explainer, and sees no section at all until there's a report.
- **\discussion:** both "no comments" lines are gone, and the heading shows a count only when there are comments. The box says "start the discussion ($math$ works)" when empty, and "add to the discussion ($math$ works)" otherwise.
- **Counters:** "0/2000" is gone. Every counter now shows only past 80% of its limit (`components/CharCount.tsx`): comments, build on, ideas, margin notes, bio, problems.

### "Your Name" in "more by"

Three papers by one account were stored with the starter's author, "Your Name". The rows are untouched. Instead:
- **When papers are read:** where publications are read (`lib/publications/index.ts`, `lib/publications/server.ts`, `lib/locus/river.ts`), an author that's the placeholder or empty shows the account's public profile name, found in one lookup, only when needed (`lib/publications/authorName.ts`). The author page's name no longer falls back to a placeholder either.
- **New papers:** they start with the account's name.
  - Covered: `/create`, templates, and `\new <template>` on the command line (`newDocument(author)`, `myPublicName()`).
  - Publishing never stores the placeholder: it was already blocked in the publish bar, and `publishDocument` now substitutes the account name as well.
- **Not changed:** drafts that already exist keep their author, and `.tex` imports keep the file's `\author`.

Checked on a real paper: its "\more by" list showed the account's name where "Your Name" used to be.

### Every string changed, before → after

"*(removed)*" means the line is gone. Where a sentence moved into an ⓘ, the tooltip's words are given.

### paper

| before | after |
|---|---|
| \more % keep reading / % by actuary1_ / % in mathematics | \more by actuary1_ / \more in mathematics |
| ↑ back to the top | ↑ top |
| \discussion % no comments yet | \discussion (count shown only when there are comments) |
| % no discussion yet. start it. | *(removed)* |
| placeholder: add to the discussion… ($math$ works) | placeholder: start the discussion ($math$ works) (empty) / add to the discussion ($math$ works) |
| 0/2000 (always) | 1640/2000 (only past 80% of the limit) |
| \referee % no one has refereed this paper yet. a report is a signed review: a summary, the concerns, a verdict. | \referee % none yet ⓘ  [write a report]  (ⓘ: a signed review: a summary, the concerns, a verdict) |
| \referee % 2 reports. a report is a signed review: … | \referee % 2 reports ⓘ |
| % this is your paper: you can't referee it, but you can reply under each report. | *(removed)* |
| % sign in to referee it. | [write a report] (goes to sign in) |
| referee this paper… | write a report |
| (author, no reports) the whole \referee section | hidden |
| "more by" / author lines: Your Name | the account's public name (display only; rows untouched) |
| it may have been unpublished, or the link is mistyped. | unpublished, or a mistyped link. |
| \replay watch this paper write itself | \replay (tooltip: watch this paper write itself) |
| copy a link to the replay / link copied ✓ | replay link / copied ✓ |
| snippet copied ✓ | copied ✓ |
| % share one result without the whole paper (after \cards) | *(removed)* |
| % reading on locus: the paper is part of the page, so just scroll. / % press a section in \contents to jump to it. the bar above the paper zooms it, widens it, and fills the screen. / % the text is selectable: copy it, or find in it with ⌘F. | *(removed)* |
| \proofmap % 12 results, 30 dependencies. an arc joins a result to each one it cites. | \proofmap % 12 results, 30 dependencies |
| % the margins of this paper are open. press the right edge of a page to leave a note there. / % a note is 140 characters at most (fermat's margin was too narrow too). each is marked with its writer's crest: press one to read it. | % margins open: press a page's right edge to write |
| The margins are open to anyone signed in. (above "sign in to write here") | *(removed)* |
| % v1 was published before versions were kept. | % v1 predates versions |
| or write a paper that builds on it: it opens already cited | or cite it in a new paper |
| % building on “…”: your idea will link to it | % building on “…” |
| % it's signed with your name, and public. | % signed and public |

### discover

| before | after |
|---|---|
| Nothing matches “q” in physics. | nothing matches “q” in physics. |
| % every word has to appear in a title, an abstract, its contents, an idea, or a name | *(removed)* |
| Discover could not be loaded. Please try again. / Nothing from people you follow yet. Visit a profile and press Follow. / Nothing controversial yet. A post lands here when its votes are close to evenly split. / Nothing has been shared yet. / Nothing has been shared in Physics yet. | discover couldn't load. try again. / nothing from people you follow yet. / nothing controversial yet. / nothing shared yet. / nothing shared in physics yet. |
| Share the first one | share the first one |

### profile

| before | after |
|---|---|
| The link may be mistyped, or this account has nothing public yet. | a mistyped link, or nothing public yet. |
| % only you see this: your profile has no bio, photo yet. add in \settings | % no bio, photo yet. add in \settings |
| 12 contributions in the last year, and 30 days drafting, which only you can see. | 12 contributions in the last year, 30 days drafting |
| \honors % 3 earned. press one for its certificate. | \honors % 3 earned |
| % only you see this: publish a paper and the first one is yours. (under \honors % none yet) | *(removed)* |

### library

| before | after |
|---|---|
| Everything you're writing, kept private until you choose to publish it. | *(removed)* |
| % in your account, on every device / % stored in this browser | *(removed)* |
| placeholder: or paste an arXiv link: arxiv.org/abs/2301.01234 | placeholder: arxiv.org/abs/2301.01234 |
| % have a paper somewhere else? import its .tex file (or drop it anywhere on this page), or bring your own paper over from arXiv. / % let go, and it's imported. | (nothing until you drag) / % let go to import |
| These live only in this browser. [sign in to keep them on every device] | only in this browser. [sign in to keep them] |
| 2 documents are saved only in this browser. | 2 only in this browser. |
| your first paper is a few lines away. | your first paper starts here. |
| % pick up where you left off, edited 2h ago | % edited 2h ago |
| Nothing to read later yet. / % press the bookmark under a paper or an idea on \discover, and it's kept here. only you can see this list. | nothing saved yet. |
| % nothing to read later matches “q”. | % nothing matches “q”. |
| no drafts: everything here is published. | no drafts. |
| % no paper on locus states a theorem yet. | % no theorems on locus yet. |

### notifications

| before | after |
|---|---|
| Who commented, replied, upvoted, built on your papers, and followed you. | *(removed)* |
| Sign in to see who's been reading, upvoting and building on your work. | sign in to see yours. |
| Nothing has happened to your work yet. / % when someone comments on your work, upvotes it, builds on it, or follows you, it shows up here. | nothing yet. |
| % upvotes are counted, never named: votes on locus are anonymous. / % opening this page marks everything as read. | % votes are anonymous |

### settings

| before | after |
|---|---|
| % following your system's setting. choosing one here, or with the sun or moon in the menu, keeps it in this browser. | % following your system |
| % saved in this browser. the sun or moon in the menu switches it too. | % saved in this browser |
| \latex, \graphs and \images are always there. Turn on the ones your field uses. | *(removed)* |
| % saved in this browser. open editors update right away. | % saved in this browser |
| Your profile, how locus looks, the editor's tabs and your account. | *(removed)* |
| % your profile is complete. / % 3 of the 5 parts of your profile are filled in. still empty: bio, website. | (nothing when complete) / % still empty: bio, website |
| Sign in to set your name, photo, bio and the rest of your profile. | sign in to edit your profile. |
| % cropped to a square. a face works best. | *(removed)* |
| \fieldcolors % your own color for each field. only you see them. | \fieldcolors % only you see them |
| You're not signed in. Your documents live in this browser. | not signed in. |
| \account % how you sign in, your work, and leaving | \account % signing in and out |
| % kept on your account: they follow you to every device. | % saved to your account |
| % saving to your account… | (rose) % saving |
| % kept in this browser. your account can't keep them yet. / % kept in this browser. sign in and they follow you to every device. | % saved in this browser |

### sign-in

| before | after |
|---|---|
| Keep your documents in your account, on every device. locus is free. | locus is free. |
| % no password: we email you a 6-digit code each time. | *(removed)* |
| We sent a 6-digit code to you@school.edu. Check spam if you don't see it. | code sent to you@school.edu. check spam too. |
| % a new code is on its way. the old one no longer works. | % new code sent. the old one expired. |
| % you can write without an account: \create keeps your documents in this browser, and they move into your account when you sign in. | % or write without an account: \create |

### editor

| before | after |
|---|---|
| It may have been deleted, or it was created in a different browser. | deleted, or made in another browser. |
| Back to My Library | back to my library |
| % these fill in \maketitle. a \title{…} written in your source wins. | % fills \maketitle |
| page 2 / 7, click the paper to go to that line in the source | page 2 / 7 |

### editor panels

| before | after |
|---|---|
| \design: % a sketch. the pdf shows exactly how it will look. | *(removed)* |
| \design: % these apply to every page of the pdf. | *(removed)* |
| \images % 3 of 20: photos, gels, micrographs, figures from other software / % photos, gels, micrographs, figures from other software | \images % 3 of 20 / % photos and figures |
| png or jpeg, big photos shrink to 2000 px, hidden data (like gps location) is removed, up to 20 per paper | png or jpeg · location data removed |
| % images are saved to your account, so adding them needs you signed in. \sign-in | % sign in to add images \sign-in |
| % paste BibTeX here: Google Scholar's “cite”, then “BibTeX”, a journal's “export citation”, or a Zotero export. / % the list prints at the end of the paper. to put it somewhere else, write \bibliography{refs} there. | % prints at the end, or at \bibliography{refs} |
| this paper is live. your edits stay private until you update the publication. | live. edits stay private until you update. |
| \circuits: drawn by the same latex as your pdf. | *(removed)* |
| \structures: drawn by the same latex as your pdf. | *(removed)* |
| \chemistry: goes where your cursor was in the latex, then takes you there. | *(removed)* |
| \graphs: Pick one to start. You can put more on the same graph after, insert it into your paper, and ★ feature it on Discover. | *(removed)* |

### editors and boxes

| before | after |
|---|---|
| character counters always shown (0/2000, 0 / 280, 280 left) | shown only past 80% of the limit |

### publish

| before | after |
|---|---|
| Contribute to the exchange of ideas: share a thought, or publish a whole paper. | *(removed)* |
| A question, an observation, or a thought still in progress. It goes on Discover as soon as you share it. | A question or a thought in progress. |
| Research, an essay, or theoretical work, written in LaTeX. Publish it from the editor when it's ready. | Written in LaTeX, published from the editor. |
| % ends in a ?: it will be posted as a \question | % posts as a \question |
| % $…$ for math in a sentence, $$…$$ for math on its own line. end with a ? and it's posted as a \question. | % $…$ inline math, $$…$$ display |
| % it's kept in this browser while you sign in | % kept while you sign in |
| (preview) % endorse, comment and build on go here | *(removed)* |
| % your idea shows here as you write it | % preview |
| % or publish one you've started / % written and published in the editor | % or one you've started / % written in the editor |
| A paper is published from the editor: open a document and press \publish in its top bar. Until then it's a draft only you can open. Publishing freezes a copy with a link of its own, which goes on Discover for people to upvote, discuss and build on, while your draft stays yours to keep editing. | Press \publish in the editor's top bar. |

### about

| before | after |
|---|---|
| locus is where you write it out properly. your LaTeX typesets while you write, every page can be designed the way you want it, and graphs draw themselves. when it's ready, publish it here, where people can find it and build on it. | locus is where you write it out properly, in LaTeX that typesets as you type. when it's ready, publish it where people can build on it. |
| % you don't need an account to write, and there's nothing to install. | % no account needed, nothing to install |
| there's no compile button to hunt for. stop typing for a second and locus typesets the page with TeX, running in your browser, so there's nothing to install and no queue to wait in. if you make a mistake, the last good version stays up, with the line that broke and a plain-english guess at the fix. | stop typing for a second and locus typesets the page, in your browser. make a mistake and the last good version stays up, with the line that broke and a guess at the fix. |
| fonts, sizes, spacing, margins, paper, page numbers, the color of the page and the color of the type. change any of it in the design panel and the whole paper resets itself, while the LaTeX you wrote stays exactly as it was. | change the type, the spacing or the colors in the design panel and the whole paper resets itself. the LaTeX you wrote stays exactly as it was. |
| % about 50 octillion from the panel alone, and since it's all LaTeX underneath, there's no limit past the panel. | % about 50 octillion, from the panel alone |
| type a formula, a distribution, a table of measurements, a polar curve, a vector field or a surface, and watch it plot. on screen it draws itself in, and you can turn the 3D ones by dragging them. in your paper it's a pgfplots figure, typeset with everything else. | type a formula and watch it plot. in your paper it's a pgfplots figure, typeset with everything else. |
| publishing gives your paper a page of its own and a link to its pdf, which search engines and Google Scholar can read. it lands in the feed on discover and on the map, and the theorems and equations inside it surface on their own. from there people can comment on it, upvote it, follow you and write ideas that build on it, and you hear about each one. | publishing gives your paper a page of its own, one Google Scholar can read. it lands on discover and on the map, where people can build on it. |
| the parts of locus that exist because it's for people who like this stuff. press \ anywhere and the whole site answers to commands. | press \ anywhere and the whole site answers to commands. |
| \locus: the locus of everything: every paper, theorem, idea and person on the site as one map, drawn as a single plant of light. switch to the garden to see everyone's own plant, planted in rows. | \locus: everything on the site as one map, drawn as a plant of light. |
| \thebook: every theorem published here that a reader has upvoted, a chapter for each field. a result others build on earns its author's name. | \thebook: every upvoted theorem, a chapter for each field. |
| \problems: things people can state but can't settle. each gets a number and keeps it, and a paper that settles one goes on it. | \problems: numbered open problems, and the papers that settle them. |
| \replay: any paper can be played back: its source types itself on the left while the page typesets on the right. the button is on every paper. | \replay: watch any paper write itself, source beside page. |
| \margin: the margins of a paper are open. press a page's right edge to leave a note there, up to 140 characters (fermat's margin was too narrow too). | \margin: notes in a paper's margins, 140 characters at most. |
| \card: every theorem has a card of its own, with a link and a picture, so a result can travel without the whole paper. | \card: every theorem gets a card, so a result travels alone. |
| \scriptorium: focus mode in the editor has a candle. light it and write until it burns down; your profile counts the sittings. | \scriptorium: light a candle in focus mode and write until it burns down. |
| \crest: everyone gets a crest and a prime number, both drawn from their account. the crest seals your papers and your notes, and nobody else has yours. | \crest: a crest and a prime of your own, sealing your papers. |
| \journals: anyone can found a journal and sit as its editor. authors submit published papers, and the editor accepts them into numbered issues. | \journals: found a journal, edit it, publish numbered issues. |
| \referee: any reader can referee a paper in a signed report that sums it up, sets out its concerns and gives a verdict. the author replies under it. | \referee: signed reports on any paper, with the author's replies. |
| \proofmap: every paper shows a map of its own results: which lemma each theorem leans on, drawn from the paper's source. | \proofmap: which lemma each theorem leans on, drawn from the source. |
| \present: any paper can be given as a talk, full screen and half a page at a time, with the arrow keys to move on, a clock and a laser pointer. | \present: give any paper as a talk, full screen, with a laser. |
| \cite: papers here cite each other. import a result from another paper into yours with its citation, and that paper lists yours under cited by. | \cite: import a result with its citation; the source lists you under cited by. |
| \honors: what you've earned, recorded the way an academy would, each honor with a certificate of its own. the first is for publishing a paper. | \honors: honors the way an academy keeps them, each with a certificate. |
| \number: papers are numbered in the order they were published, like a journal's. the number is in the masthead and in the citation. | \number: papers numbered in the order they were published. |
| \tour: a walk round the map of everything, from root to petal, stopping at what stands out. the map can also draw the path between any two things, or make a poster of the view. | \tour: a walk round the map, from root to petal. |
| \lineage: every paper has a family tree: what it stands on above it, what grew from it below. | \lineage: every paper's family tree: what it stands on, what grew from it. |
| \field: each field has a page of its own: the papers and ideas in it, and who writes them. | \field: a page for each field. |
| \gazette: one week on locus as an issue of a paper, set like the front of an old journal. the site writes it, and every past week has its own. | \gazette: each week on locus, set as a newspaper. |
| \lists: reading lists: papers in the order they should be read, each with a line on why. on the map, a list is a vine from paper to paper. | \lists: reading lists: papers in the order to read them. |
| faq: a place to write research in LaTeX and watch it typeset as you go, then publish it where people can read it and build on it. | faq: a place to write research in LaTeX, then publish it. |
| faq: no. the TeX engine (TeX Live's pdfLaTeX, compiled to WebAssembly) runs in your browser. the first compile downloads it, about 17 MB, and every compile after that is quick. | faq: no. TeX runs in your browser; the first compile downloads about 17 MB. |
| faq: not to write. without one, your documents stay in your own browser and never reach locus's servers. sign in with Google, or with a code sent to your email, when you want to publish or join the discussion. | faq: not to write: drafts stay in your browser. you sign in to publish. |
| faq: papers: anything you can write in LaTeX, from a single proof to a full article, in any field. and ideas: shorter posts, on their own or building on someone's paper. | faq: papers in LaTeX, in any field, and shorter ideas. |
| faq: on discover, the feed of everything published, which anyone can search and narrow to a field, and on \locus, the map of all of it. each paper also gets a page of its own, with the tags search engines and Google Scholar read, so people can find it from outside locus too. | faq: on discover, on \locus, and through search engines and Google Scholar. |
| faq: anyone with something worth writing down properly, in a school or a university or on their own. | faq: anyone with something worth writing down properly. |
| faq: documents in your library are private. what you publish is public, with your name on it. the details are in \privacy. | faq: your library is private; what you publish is public. details in \privacy. |

### book

| before | after |
|---|---|
| The Book is still empty. / % the first upvoted theorem opens it. upvote a paper on \discover, or publish one of your own. | The Book is still empty. |
| A result gets in by being written down: put a theorem, lemma or proposition in a paper and publish it, and it waits at the door. Once a reader upvotes the paper, its results enter The Book in their field's chapter. When 3 ideas have been built on the paper, its results carry the author's name from then on. | % how a result gets in ⓘ (tooltip: published, it waits at the door; upvoted, it enters its field's chapter; built on 3 times, it carries its author's name) |

### field

| before | after |
|---|---|
| nothing in this field has been upvoted yet. | nothing upvoted yet. |
| nothing has been published in this field yet. the first paper opens its petal. | nothing published yet. |
| \problems % no problems posed in this field yet. pose one | \problems % none posed yet. pose one |
| \journals % no journal covers this field yet. found one | \journals % none yet. found one |

### gazette

| before | after |
|---|---|
| % nothing to report yet. write something, and be this week's front page | % nothing to report yet. be this week's front page |
| % issues are numbered by week, like /gazette/2026-w49. this week's | % this week's |
| % nothing has happened yet this week. this is the last issue with news in it. | % quiet week: the last issue with news |
| % a week on locus, as a paper. nobody edits it: the site writes it every monday. | % written by the site, every monday |

### journal

| before | after |
|---|---|
| No. 1 is still empty. / % the first paper accepted opens it. | No. 1 is still empty. |

### journals

| before | after |
|---|---|
| A journal here is a name, an editor, and a run of numbered issues. Anyone can found one. Authors submit papers they've published; the editor decides what goes in. / Whoever founds a journal is its editor. Authors send it papers they've already published here, and the editor accepts papers into the current issue before opening the next. | Anyone can found one. Its editor decides what goes in. |
| % you edit 3 journals: that's as many as one editor can run. | % you edit 3: the most one editor can run |
| No journals yet. / % the first one founded is the oldest journal on locus, for good. | No journals yet. |
| Found a journal % name it, say what it's for, and you're its editor. authors submit; you decide. | Found a journal % you'll be its editor |

### reading lists

| before | after |
|---|---|
| A syllabus anyone can make: papers on locus in the order they should be read, each with a line on why it's there. On the map of everything, a list grows as a vine from paper to paper. | A syllabus anyone can make. |
| % then add papers from their pages ("+ reading list"), or by link on the list itself. | *(removed)* |
| No lists yet. The first one is yours to write. | No lists yet. |
| Nothing on it yet. Add the first paper below, or from any paper's page. | Nothing on it yet. |

### problems

| before | after |
|---|---|
| Things people here can state but can't settle. Each one has a number and keeps it. Settle one in a paper, and the paper and your name go on it for good. / A problem gets the next number when someone states it. It's discussed and built on like any idea until a paper proves or refutes it, and that paper is stamped on it. | Stated here, not yet settled. |
| No problems posed yet. / % the first one is problem 1. | No problems posed yet. |
| Pose a problem % something you can state but can't settle. it gets the next number. | Pose a problem % it gets the next number |
| % it is shared on \discover as an idea too, under your name, so people can discuss it. | % also posted on \discover, signed |

### seminars

| before | after |
|---|---|
| % no questions yet. they'll queue up here as people ask. / % no questions yet. ask one: the room can vote it up. | % no questions yet |
| A talk on a paper, at a set time. The host presents; everyone in the room sees the host's page and laser, and questions queue up for the room to vote on. / % to hold one: open any paper (yours or not: a journal club counts) and press "+ hold a seminar on this paper". | A talk on a paper, at a set time. |
| Nothing announced. The room is free. | Nothing announced. |

### templates

| before | after |
|---|---|
| Whole papers, already set up: pick one, and it opens in the editor with everything in place to write over. Each one compiles as it stands. / % want an empty page instead? \create opens a blank document. | % or a blank page: \create |

### family tree

| before | after |
|---|---|
| % read it downward: each row is a generation. solid cards are papers; dashed ones are ideas and problems. / % it stands on nothing here yet: a paper it cites that's also on locus, or a problem it settles, would appear above it. / % nothing has grown from it yet: cite it, or share an idea that builds on it, and it appears below. | % solid: papers. dashed: ideas and problems. / % stands on nothing here yet / % nothing built on it yet |

### Kept on purpose

- **Legal pages and the account-deletion warning:** factual and consequential.
- **The graphs panel's syntax help:** formula grammar, error-bar format, and similar reference text people need while typing.
- **The about page's "read more" folds:** they're opt-in.
- **The 404 page's Theorem / Proof / Corollary:** it's the voice, and the joke is the point. It does say "no page" three ways; say if you want it cut to one line.
- **Pending and progress text from rose-loader.**

## Part 2: every locus map on /about

`components/about/Grow.tsx` sits after the publish section. Everything else on /about is unchanged except the copy trims above; the Bloom, the editor demos and the blueprint backgrounds are untouched.

- **Views:** the real components with a sample.
  - The plant, by field, by time and by person: `LocusMap`'s four layouts, through `components/about/GrowMap.tsx`, with drag-to-turn, pinch or ⌘-scroll zoom, hover names, and press to pick.
  - The garden: `GardenView`.
  - The river: `RiverView`.
  - How your list maps on: "individual" is by person; "timeline" is by time.
  - **Not included:**
    - "Calendar": no such map exists (the only calendar is the profile's activity calendar).
    - A paper's family tree: it covers one paper and links to real pages, so it can't take the sample honestly.
- **Data:** `sampleLocus(100, fixed date)` in `lib/locus/demo.ts`. It's the existing generator with a fixed seed, made in the browser. `/locus?demo=N` stays development-only.
- **Timelapse:** play/pause, a scrubber and "37 papers".
  - It autoplays once, about 10s, when 40% of the viewer is on screen.
  - Switching views keeps the current point in time.
  - Reduced motion: no autoplay, the full 100, and the scrubber still works.
- **Copy:** "every paper you publish grows your locus." and "% a locus at 100 papers (sample)". There are no real numbers.
- **Lazy loading:** next/dynamic for each view plus import() for the data, starting 800px before the viewer.
  - Before scrolling, /about loads no map code (26 chunks on desktop, 23 on phone).
  - No supabase or `/api/locus` requests at any point.
- **Phones:** the viewer fits the width and the switcher scrolls sideways.
- **Shared components:** new optional props only (`sample` on GardenView and RiverView; pinch or ⌘-scroll zoom in LocusMap's embed mode, which nothing else uses). /locus renders as before; checked with `?demo=300` in all three views.
- **Known limits:**
  - On a phone the garden's bed runs past the frame's sides, as it does on /locus.
  - Map labels stay hidden until the sample has fully grown, because they carry the final counts.
  - Pinch was not tried on a real device.

## Checks

- **Typecheck:** clean, apart from the dev server's stale `.next/types` errors.
- **Lint:** 0 errors. 4 warnings, all already on main (location.assign ×2, AuthButton, siglum).
- **Build:** a production build of a copy of the tree passes (59/59 pages). It was built outside the repo so the dev server's `.next` is untouched.
- **Screenshots:** the paper page's end and /about mid-timelapse (the plant at 44 papers, by time, the garden, the river), at 1440 and 390, night and day. All looked at.

---

# rose-loader: report

Branch `rose-loader`, off `main` after `polish-buttons` was merged into it (a local fast-forward; nothing pushed). No database changes; the checks below read nothing from it but public pages, signed out.

## The curve, in one place

- `lib/locusMark.ts` is the one generator. The rose r = cos 5θ:
  - x = cos 5θ·cos θ, y = −cos 5θ·sin θ (y flipped for the screen);
  - θ from 0 to π in 400 steps, in order, so the path travels petal to petal the way a polar plot draws it;
  - viewBox `-1.1 -1.1 2.2 2.2`, closed with `Z` (θ = π lands on the first point).
- The static logo uses the same path, so the two always match: `LocusMark`, the share cards, the iPhone icon and the favicon SVG.
- The stroke and dot weights were rescaled to the new units.

## The loader: `components/Rose.tsx` (+ `.locus-rose` in app/globals.css)

- **Draw and erase:** `pathLength="1"`, one dash as long as the path. `stroke-dashoffset` goes 1 → 0 (the rose draws), then 0 → −1 (it erases from the start, the tail chasing), 1.2s each way, ease-in-out, looping.
- **Pen:** a dot rides the moving end, via `offset-path` on the same path and the same clock. Its jump at half time goes from the path's end to its start, which are the same point. Measured in the browser, the pen sits exactly on the line's end at every sampled time.
- **Color:** `currentColor`, so it works in day and night and inside the filled primary button.
- **Reduced motion:** the still logo with a slow opacity pulse; no pen.
- **Accessibility:** `role="status"`, `aria-label="loading"`. It's silent (`label={null}`) where words beside it already say what's happening.
- **Delay:** it shows only after 300ms (measured: opacity 0 at first paint).
- **Sizes:** `size="page"` is 48px, centered. `size="inline"` is 16px, on the text baseline.
- **`Waiting`:** the shared "% fetching…" line, now a 48px rose with the `%` line under it, both waiting 300ms.
- **Busy controls:** a control that holds the rose keeps its full color with a progress cursor (`.locus-control:disabled:has(.locus-rose)`), instead of fading like a disabled one.

## Every place changed

**Pages and sections loading:**
- **Suspense fallbacks:** the gazette, profile, field, list and editor (blank `<main>`s before), both embeds, the journal and unsubscribe (`null` before), and `\locus` (its % line, now `Waiting`). The profile and field routes' own fallbacks render their page's loading state, which is now the rose.
- **Spinning logos replaced:**
  - `\locus` (gathering everything; a spinning logo *and* the line before, now one `Waiting`);
  - the garden ("walking the rows");
  - the river ("following the river");
  - the paper page ("opening the paper");
  - the about page's compile demo.
- **`Waiting` users,** through the component: the gazette, lists, problems, journals, field, book, seminars, notifications, journal, list, family tree.
- **New `Waiting`s:**
  - the profile ("loading the profile");
  - settings ("loading your profile");
  - the discussion ("loading the discussion");
  - the images panel ("loading images");
  - replay ("setting the pages out");
  - `\create` ("opening a fresh page");
  - circuits and structures ("drawing").
- **Discover's feed:** the skeleton (`FeedSkeleton`, pulsing grey bars) is gone; the rose replaces it.
- **Profile's followers/following tab:** "% loading…" is now the rose.
- **The paper's PDF:** the pulsing grey page stays as the placeholder, with the rose in it.

**Pending buttons** (the rose before the word; the "…" it replaces is dropped):
- **Pages:**
  - Discover: load older posts
  - the library: import .tex, import from arXiv, move into your account
  - lists: start the list
  - journals: found it
  - problems: settle it, pose it
  - publish: share idea
  - settings: delete everything, save, export my work (with its "packing …" step kept)
  - sign-in: continue with google, send me a code, sign in
  - templates: use this
  - unsubscribe: stop sending it
  - the gazette: email it to me
  - `\locus`: print
- **Components:**
  - the cover panel: upload
  - import result: browse the results
  - the live bar: update publication (with "waiting for the preview" kept)
  - paper history: what changed
  - the post menu: send
  - the publish bar: update publication, publish now
  - referee reports: file the report, reply
  - the seminar bar: announce it
  - margin notes: write it
  - build on: opening the editor
- **Icon sends** (the rose replaces the send arrow while posting): post a comment, post an idea, send a report.
- **Submits that had no pending state:**
  - the list's save (title), save (note) and add;
  - the journal's save and submit it;
  - settings' change photo.
- **Editor:**
  - `\compile` becomes "the rose, \compiling";
  - the PDF header's "compiling";
  - the save state (the rose instead of the dot while saving or loading);
  - the empty PDF page while the first compile runs: a 48px rose in place of the still logo.
- **Downloads:**
  - the `\download` button: the rose with `\download`, or with "rendering 3/7" for images;
  - "finishing graphs…": the rose beside it, text kept.

**Progress text kept, the rose beside it:**
- the engine line ("downloading TeX 8.2 / 53.0 MB", "starting TeX", "typesetting") in the status bar. On the empty PDF page the big rose is already showing, so the engine line skips its own.
- sign-in's caption ("% sending your code…", "% checking…", "% you're in. taking you back…");
- the publish bar's "% checking…";
- field colors' "% saving to your account…";
- "finding it on the map…" after publishing;
- replay's "% finding the source…".

**Counts and values not read yet** ("…" before, now the inline rose):
- the library's four numbers and its tab counts;
- the profile's followers and following;
- settings' "signs in with", "member since" and the signed-in line;
- the writing calendar's total;
- page counts in the PDF bar and in `\present`;
- the replay's line counter;
- list titles on `\lists` and a list's page.

**Also:**
- `app/apple-icon.tsx` now uses the shared viewBox.
- `app/icon.svg` was regenerated from the shared path.
- DESIGN.md: the Mark's geometry, and a Loader section.

## Not changed, on purpose

- **Not loaders:** the layout's two `null` fallbacks (the footer and an invisible address reader). A rose there would flash in the footer.
- **Ellipses that aren't loading:** "delete my account…", "referee this paper…", "someone settled it…", "a path from here…", `\section{…}`, "\Delta, \alpha, …", the bloom's lines, select placeholders, truncated titles, and "published. going to find it on the map…" (a message).
- **Row buttons that share one busy flag across a list** (withdraw, decline, remove, move earlier/later, take it off, the library's row menu): code can't tell which row's button was pressed, so a rose on each would spin on every row at once. They still disable while busy.
- **`favicon.ico`** (binary, 16/32/48) wasn't regenerated. Its rose is 0.88 of the box, the new path 0.91; that's under a pixel at 48px.

## Checks

- **Typecheck:** clean. The only errors anywhere are the `.next/types` ones the dev server generates.
- **Lint:** 0 errors; 3 warnings, all already on main.
- **Build:** a production build of a copy of the tree passes (59/59 pages). It was built outside the repo so the dev server's `.next` is untouched.
- **Frames:** I captured the loader at both sizes, in a filled and an outlined button, in a count, in a sentence and in `Waiting`, night and day, at four moments of the loop plus reduced motion, and looked at them. The share card, the iPhone icon and the favicon render the rose with the right orientation and the centre dot.
- **Browsers:** Chromium only; WebKit isn't installed here. `offset-path` on SVG elements needs Safari 16+.

---

# polish-buttons: report

Branch `polish-buttons`, off `main` at f515d18. Main was fast-forwarded first to take in the one unmerged branch (`cover`: 39ba99c, 67440c5, f515d18). It came straight off main's tip, so there were no conflicts. Nothing is pushed, and nothing was written to the database: screenshots used a mirror build that reads only, signed out, with no vote, save or comment clicked.

## Commits

1. **30153db** `\search` and `\find`: the whole placeholder and the closing } always show
2. **5694755** Controls look like controls: one bordered style, tabs as a segmented control
3. **ca71ced** Action row: bordered icon buttons, upvotes and downvotes apart, no net score
4. **5045a69** Discover: the headings 1.6× bigger
5. (this one) DESIGN.md and this report

## 1. `\find` / `\search` boxes

- `components/BraceInput.tsx` is one component for every `\command{…}` box.
  - It sizes in ch: as wide as the longer of the placeholder and the typed text (+1ch for the caret while typing), up to 44ch. Past that the text scrolls inside the box.
  - On phones it takes the full width.
- Used by Discover's `\search` (`components/SearchBox.tsx`) and the library's `\find`. Those are the only two places these inputs appear.
- Removed the parents that clipped them: `sm:w-80` around search on Discover, `sm:w-64` around find in the library.
- Keyboard focus (found by the critique): the braces turn `paper` and the text gets an accent underline. The input had no focus indicator before.

## 2. Clickable things look clickable

- One shared style in `app/globals.css` (`@layer components`, so utilities can still adjust it).
- `.locus-control` is a box with:
  - a visible 1px edge, using the new `--control-edge` token (4.6:1 at night, 3.7:1 by day; `rule-strong` was under 3:1);
  - a 40px minimum height, 44px on touch;
  - a `panel` fill and accent edge on hover, a darker fill when pressed, and the global accent focus ring;
  - when on (`aria-pressed`/`aria-current`/`aria-selected`), a `paper` fill with the label inverted.
- Variants:
  - `.locus-primary`: the one filled action.
  - `.locus-icon`: a square box.
  - `.locus-tabs`: a segmented control with shared edges; it wraps rather than scrolls.
  - `.locus-kbd`: the `/` beside search, now a `<kbd>` with a heavier bottom edge, not a button.
- Every label is `paper` on `ink`, or `ink` on `paper` when on. A browser check measured every control on Discover (66), a paper (19) and a profile (20), at 1440 and 390, day and night: all at least 40px tall and at least 4.5:1.
- Where it's applied:
  - **Discover:** the orders (newest / top / following / controversial) and `\field` as segmented controls; `[pdf][source][replay]`; "N ideas build on it"; search's clear ×; "search everything" / "clear the search".
  - **Paper page:**
    - `\replay`, `\present`, copy a link to the replay, embed, find it on `\locus`;
    - `\lineage`, the locus that day, + reading list;
    - ↑ back to the top, `\discussion ↓`;
    - `\edit` / `\share` / `↓ .pdf`, the "got it" on hints.
  - **Tabs:** profile, library, templates and notifications, the profile's sort, and every `Picks` row (profile, problems, `\thebook`).
  - **Panel buttons:** `BUTTON` and `PRIMARY` in `components/panelUi.tsx` are now this style, everywhere they're used.
  - **Text buttons:** on settings, problems, journals, lists, the gazette (incl. week before/after), the scriptorium, the engine line's `\retry`, and the library's `\retry`.
- Left as text on purpose: links inside sentences (author names, paper titles, "sign in", "/create", the privacy link). Those are links, and boxing them would break the prose.

## 3. Action row

- Each action is a bordered `.locus-control.locus-icon`. Its count sits inside the box beside the icon: centered, line-height 1, tabular-nums, Plex Mono 13px.
- **No net score in the UI.**
  - The row shows ▲ with its upvote count in `--vote-up` green and ▼ with its downvote count in `--vote-down` red, always, never gray. The triangle fills once you've voted.
  - Tokens, both at least 4.5:1 on the page and on the `panel` hover:
    - night: #3fcf74 (10.4:1), #ff6378 (7.3:1)
    - day: #11703a (6.2:1), #c0263a (5.9:1)
- Comment and build show a count only when > 0, and read later shows none.
- Cite shows how many papers on locus cite it, when > 0. Only the paper page knows this number; Discover doesn't load it, so Discover shows none.
- Cite's icon was quotation marks that read as "55" in the mono face. It's now a page with a folded corner and lines.
- Your own post: both votes show at full color with their counts but don't press ("not on your own work"). Signed out, the votes say "sign in to upvote/downvote".
- **Display only, ranking untouched.**
  - The snapshots now carry `upvotes` and `downvotes` maps beside `votes` (the score); `lib/locus/data.ts` and `server.ts` compute them from the same query, with no extra requests.
  - Everything that showed a number switched to upvotes: Discover's lead badge, profile cards (now a ▲ n ▼ m tally), the profile's "upvotes" total, the field page, `\thebook`, and the unused `DiscoverSidebar`.
  - `scoreOf`, top, controversial, most upvoted, the book's order, the gazette's order, and the honors thresholds all still use the score, unchanged.
- Applies on Discover (papers and ideas) and the paper page (the same `PostActions`). The profile has no action row; it shows the tally.

## 4. Discover headings

- "new papers" (and top / following / controversial / search): from 34/40px to `clamp(2.5rem, 1.75rem + 4vw, 4rem)`, which is 44px on a phone and 64px on a desktop.
- Day headings ("sat, dec 12"): from 14px to `clamp(1.25rem, 1rem + 0.8vw, 1.375rem)`. Their tally stays at 14px. Weight dropped to 400 after the critique, since DESIGN.md keeps ordinary headings unbold.
- Paper titles in the feed are content, not headings, so they're unchanged, as is everything else on Discover.

## Checks

- **Typecheck:** clean on the branch. Each of the 4 commits, in a clean worktree, shows only the same 10 errors main does there: `PageProps`/`LayoutProps`, which Next generates into `.next`.
- **Lint:** 0 errors. The 4 warnings were already on main (settings' and AuthButton's `location`, siglum's unused var).
- **Build:** `next build` of a copy of the tree passes (compiled, 58/58 static pages). It was built outside the repo so the running dev server's `.next` was left alone.
- **Screenshots:** discover, a paper and a profile at 1440 and 390, night and day. I looked at them and fixed what they showed:
  - the profile tabs clipping on phones (they now wrap);
  - the feed date breaking;
  - the `\replay` hint's line spacing;
  - text controls still left on the profile and paper page.

## Impeccable critique (Discover and the paper page)

Two isolated passes: a design review (27/40) and the detector.

**Fixed (in what this branch touched):**
- F1: invisible search focus.
- F6: day headings set medium-weight.
- F7: `[pdf][source][replay]` drawn as a segmented choice; now three separate boxes.
- F8: DESIGN.md out of date; done in commit 5.
- F10, F12: the stray caret space at rest and the `}` touching the text.
- F11: 44px on touch.
- F13: the tooltip covering the line above.
- F14: the paper tools' gaps, now one gap.
- F21: signed-out votes not saying they lead to sign in.

**Not done, because the brief asks for the opposite:**
- F3: "the selected tab looks like the primary button". The brief asks for the active tab filled and inverted.
- F4: "votes colored at rest". The brief asks for always green and red, never gray.
- F16: "zero vote counts show". The brief asks for each triangle with its count.
- F10, first half: "the box grows while you type". The brief asks for it to grow up to a max.

**Skipped, worth your call:**
- **F2 (P1):** about 15 controls stand between the paper page's title and the paper. On a phone they stack about 3 screens deep, now that each is a 40px box. The fix is moving or folding them (into `\share`, the aside, or "% the end"). That rearranges the page beyond this brief and would remove things from where they are, so I left it.
- **F5:** on a phone, `\field`'s 9 boxes wrap to 4 rows.
- **F9:** the new cite icon can read as "document". It no longer reads as digits, which was the brief.
- **F15:** the PDF viewer's toolbar keeps its own compact glyph tools. So do the editor's toolbars and rows inside open menus; DESIGN.md now says so.
- **F17:** copy buttons change width when the label changes.
- **F18, F19, F20:** these predate the branch:
  - dashed hint boxes;
  - "Nothing matches" starts with a capital (existing copy left alone);
  - proof-map titles truncate on phones.
- **Detector:** the proof map's kind colors are hard-coded night Solarized hex (`lib/tex/proofmap.ts` `MAP_COLORS`, shown in `components/ProofMap.tsx`). By day they are 2.7–4.4:1 on white. This predates the branch and the file wasn't touched; the fix is to send them through `hueVar()`. The detector's other flags were false positives: 17 font sizes that DESIGN.md's prose allows, and the PDF text layer.
- **`--vote-down` (#ff6378) vs `error` (#ff6b66):** the critique points out they're close at night. I kept the vote red as asked; a pinker or deeper red is a one-line token change if you'd rather keep them apart.
