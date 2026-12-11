import "server-only";
import { createClient } from "@supabase/supabase-js";

// Supabase as the site itself, past every row-level policy: the service-role key. Server only: the import above
// makes any Client Component that reaches this file fail the build, and the key has no NEXT_PUBLIC_ prefix, so
// Next never puts it in a browser bundle. Use it only where no signed-in person can do the work themselves
// (the gazette's mailing, deleting an account), and never hand what it reads to the browser unfiltered.
// Returns null when the key isn't set (a local copy without it), so callers can say what's missing.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
