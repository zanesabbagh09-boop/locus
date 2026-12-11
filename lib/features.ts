// Parts of locus that only mean something with several people online at once. They're built and they work,
// but on a quiet site they're empty rooms, so they're switched off here until there's the traffic for them.
// Set one to true and it's back everywhere (its page was never removed, only the ways in).
export const FEATURES = {
  seminars: false, // scheduled talks on a paper, with a live room (also needs supabase/migrations/20261204000000_garden.sql)
  pulses: false, // a spark on the map and a "just now" line when someone else publishes or posts
  ceremony: false, // the full-screen moment when a problem is settled
};
