import { createClient } from "@/lib/supabase/client";
import { limitMessage } from "@/lib/rateLimit";

// What to say when something didn't work: the real reason in plain words, never the browser's or the database's own.
export const OFFLINE = "You're offline. Nothing was lost: try again once you're back.";
const NETWORK = /failed to fetch|networkerror|load failed|network request|fetch failed|err_internet|connection was lost/i;

export function isOffline(e?: unknown): boolean {
  const message = typeof e === "string" ? e : String((e as { message?: unknown } | null)?.message ?? "");
  return (typeof navigator !== "undefined" && navigator.onLine === false) || NETWORK.test(message);
}

export function whatWentWrong(e: unknown, otherwise: string, refused = "You can't do that here."): string {
  if (isOffline(e)) return OFFLINE;
  const message = String((e as { message?: unknown } | null)?.message ?? "");
  if (/row-level security|violates|permission denied/i.test(message)) return refused;
  return limitMessage(e) ?? (message || otherwise);
}

// Who's signed in, for something that needs it: asked of the server. No answer isn't the same as signed out.
export async function signedInTo(doWhat: string) {
  const { data, error } = await createClient().auth.getUser();
  if (data.user) return data.user;
  throw new Error(error && isOffline(error) ? OFFLINE : `Sign in to ${doWhat}.`);
}
