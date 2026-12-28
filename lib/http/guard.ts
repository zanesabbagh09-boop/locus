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

// Somebody else's answer, read no further than `most` bytes: null if there's more (whatever its headers said).
export async function bytesOf(answer: Response, most: number): Promise<Uint8Array | null> {
  if (Number(answer.headers.get("content-length") ?? 0) > most) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  if (answer.body)
    for await (const part of answer.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > most) return null; // (leaving the loop closes the connection)
      parts.push(part);
    }
  return new Uint8Array(Buffer.concat(parts));
}

// Has this address asked for more than `most` things in the last minute? Counted in this server's memory only, never
// stored. `what`: each route counts its own.
const WINDOW = 60_000;
const asked = new Map<string, { n: number; until: number }>();
export const tooMany = (request: Request, what: string, most: number, n = 1) => tooOften(`${what} ${(request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown"}`, most, n);
export function tooOften(key: string, most: number, n = 1): boolean {
  const now = Date.now();
  if (asked.size > 10_000) for (const [k, v] of asked) if (v.until < now) asked.delete(k);
  const hit = asked.get(key);
  if (!hit || hit.until < now) {
    asked.set(key, { n, until: now + WINDOW });
    return n > most;
  }
  hit.n += n;
  return hit.n > most;
}
