// After signing in, go back to the page the reader was on ("sign in to upvote" should end on that paper).
// Every link to /sign-in benefits without passing anything: RememberPage notes the last page in this tab.
// A link may still say where to go with /sign-in?next=/some/page, which wins.

export const NEXT_COOKIE = "locus-next"; // carries the page through Google's sign-in, to /auth/callback
const LAST_PAGE = "locus:last-page"; // sessionStorage: this tab only

const LIBRARY = "/library";
const DISCOVER = "/discover";
const DRAFT = /^\/documents\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Only a page on this site; never back to sign-in itself. Anything else goes to Discover.
export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return DISCOVER;
  let url: URL;
  try {
    url = new URL(raw, "https://locus.invalid");
  } catch {
    return DISCOVER;
  }
  if (url.origin !== "https://locus.invalid") return DISCOVER;
  const path = url.pathname;
  if (path.startsWith("//")) return DISCOVER; // ("/.//elsewhere.com" tidies up to "//elsewhere.com", which is another site)
  if (path === "/sign-in" || path === "/welcome" || path.startsWith("/auth/")) return DISCOVER;
  if (path === "/" || path === "/about") return DISCOVER + url.search + url.hash; // (they were reading what locus is: now they're in)
  // "sign in to publish": back to that draft, which goes into the account as it opens (lib/documents/adopt.ts)
  if (DRAFT.test(path) && (url.searchParams.has("publish") || url.searchParams.has("keep"))) return path + url.search;
  // Drafts kept in this browser aren't in the account the moment you sign in;
  // the library is where they're offered "move into your account".
  if (path === "/create" || path.startsWith("/documents/")) return LIBRARY;
  return path + url.search + url.hash;
}

export function rememberPage(path: string) {
  if (path === "/sign-in" || path.startsWith("/welcome") || path.startsWith("/auth/")) return;
  try {
    sessionStorage.setItem(LAST_PAGE, path);
  } catch {}
}

// On the sign-in page: ?next= if given, else the last page this tab was on.
export function nextAfterSignIn(): string {
  const given = new URLSearchParams(window.location.search).get("next");
  let last: string | null = null;
  try {
    last = sessionStorage.getItem(LAST_PAGE);
  } catch {}
  return safeNext(given ?? last);
}

// Before leaving for Google: the callback route reads this (10 minutes is plenty for a sign-in).
export function carryNextThroughGoogle(next: string) {
  document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=600; samesite=lax`;
}

// A new account's first sign-in goes by /welcome, which then goes on to where they were headed. New: made within the
// hour. (Signing in again that hour: the welcome knows it has been seen in this browser, and goes straight on.)
export function welcomeFirst(next: string, madeAt: string | undefined): string {
  if (next.startsWith("/documents/")) return next; // (they're in the middle of something)
  const age = Date.now() - Date.parse(madeAt ?? "");
  return age < 60 * 60 * 1000 ? `/welcome?next=${encodeURIComponent(next)}` : next;
}
