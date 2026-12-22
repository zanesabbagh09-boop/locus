// Parts of locus that are built and working but switched off for now. Set one to true and it's back everywhere:
// every way in (the sidebar, the footer, the about page, \locus, search, the sitemap, the command line…) asks this
// file, and while one is off its address answers with the ordinary 404. Nothing is deleted.
export const FEATURES = {
  seminars: false, // scheduled talks on a paper, with a live room (also needs supabase/migrations/20261204000000_garden.sql)
  pulses: false, // a "just now" line when someone else publishes or posts (they are sent, lib/social/pulse.ts; nothing shows them yet)
  ceremony: false, // the full-screen moment when a problem is settled
  gazette: false, // the weekly issue (/gazette) and its Monday email (app/api/gazette/send); unsubscribing always works
  journals: false, // journals and their issues (/journals, /j/…)
  problems: false, // the wall of open problems (/problems), problem stamps on ideas, settled problems
};

export type Feature = keyof typeof FEATURES;
