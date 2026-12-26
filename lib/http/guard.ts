import { timingSafeEqual } from "node:crypto";

// Small checks the API routes share.

// Did this request come from a page on this site? A browser sends Origin with every POST; a missing one is a
// tool or an old browser (the sign-in cookie isn't sent cross-site anyway). An Origin that can't be read, such as
// "null" from a sandboxed frame or a file, is another site's.
export function fromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

// The timers' "Authorization: Bearer <CRON_SECRET>", compared in constant time.
export function isTheTimer(request: Request, secret: string): boolean {
  const said = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return said.length === want.length && timingSafeEqual(said, want);
}

// A request's body as text, read no further than `most` characters' worth of bytes: null if it's longer.
export async function bodyOf(request: Request, most: number): Promise<string | null> {
  const told = Number(request.headers.get("content-length") ?? 0);
  if (told > most * 4) return null;
  const text = await request.text().catch(() => "");
  return text.length > most ? null : text;
}
