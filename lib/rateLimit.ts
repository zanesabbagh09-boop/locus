// The database's rate limits (supabase/migrations/20261211000300_rate_limits.sql) refuse with a message written
// for people: "Slow down: that's a lot of comments in a short time. Try again in a little while." Screens that
// otherwise show a generic failure ask this, and show that sentence instead.
export function limitMessage(e: unknown): string | null {
  const err = e as { message?: unknown; hint?: unknown } | null;
  const message = typeof err?.message === "string" ? err.message : "";
  return err?.hint === "rate_limited" || /^Slow down:/.test(message) ? message : null;
}
