# calm: report

Branch `calm`, 26 December 2026, off `final`. Part 1 (two versions, the font box) is `docs/archive/REPORT-2026-12-26-calm-1.md`. No Supabase writes.

Alte Haas Grotesk is the site's font, version a is the real Discover and paper page, and the same look is on the other pages. The rules are in DESIGN.md, "The column".

## What moved

- **Profile**: one column. Field and sort are drop-downs. Copy link, the feed, mute and block are under "more". Their year, the calendar, the small facts and who they build on are rows that open, under the papers. The crest and prime are in "about them".
- **Search**: one line of filters. Field and order are drop-downs; dates, author, figures and code are behind "filters".
- **Field pages**: a low band of the cloud, then one list at a time: newest, most upvoted, most cited, ideas, people. Month is a drop-down. The list shown is in the address.
- **Read later**: field is a drop-down.
- **Library**: your documents come first. The shelf and the counts open from a row at the foot.
- **Share (`/publish`)**: the idea box comes first; the preview shows once you've typed something.
- **Notifications**: the four weeks in dots open from a row at the foot.
- **Settings, sign-in, templates, dashboard, tree, terms, 404**: narrower, fewer lines and boxes. Nothing in them moved to another page.
- **/about**: the new font only.
- **The editor and its tabs**: the new font only. You had just approved those panels, so I left the layout alone.

## What was removed

- Profile: the row of four counts in dots. The numbers are in the tabs and in "about them".
- Field pages: the row of counts in dots (one line of words now), and the small `\paper ●` labels on rows. The same labels are gone from search, profiles and read later.
- Notifications: the "new" and "this week" counts in dots.
- Share: the two big choices at the top. A line links to the editor.
- Version b, `?v=`, the font box and the seven other fonts.

## The font

It has no italic, so the browser slants it, and only two weights. Letters it lacks (č, ő, Greek) come from Arial. Share pictures use it too. Fira Sans stays only for cover posters, papers set in it, and missing letters in share pictures. The maker's license file sits beside the font.

## Checked

Types, lint, taste and build. Api tests 31, browser tests 26, drafts-stay-private 14, database rules 213, all passing. Every page at 1440 in night and 390 in day: nothing too wide, no console errors but the editor's (below). Filters, tabs, menus, folds and read later were clicked through in the test world.
Not done: a full keyboard walk, very long titles, and the switched-off pages (journals, problems, seminars, gazette) in the new look.

## Known

- The editor logs one React error (#419) as it loads: the server hands that page over to the browser. The page works. An earlier build of this branch did it too; I didn't trace the cause or test `final`.
- Opening the editor on a phone, and `/create`, still jump a little as they load (0.11).

## Decisions for you

1. Discover puts one paper first even when an idea is newer. Keep it, or strictly newest first?
2. Downvote is under "more" in the feed, with its count. Fine, or back in the row?
