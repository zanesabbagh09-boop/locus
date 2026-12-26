// The test world is only ever this machine. Everything that signs in or writes calls this first: it reads which database
// the site at LOCUS_URL was really built against (from the JavaScript it serves) and stops unless that's the local one.
//
//   node qa/world/guard.mjs [http://localhost:3130]
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LOCAL = /^http:\/\/127\.0\.0\.1:\d+$/;
const live = () => {
  try {
    const env = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".env.local"), "utf8");
    return /^NEXT_PUBLIC_SUPABASE_URL=["']?([^"'\s]+)/m.exec(env)?.[1].replace(/\/$/, "") ?? null;
  } catch {
    return null; // (no .env.local: anything that isn't local is refused all the same)
  }
};

export async function guard(site = process.env.LOCUS_URL ?? "http://localhost:3130") {
  const stop = (why) => {
    throw new Error(`STOPPED: ${why}. Nothing was run.`);
  };
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(site)) stop(`${site} isn't on this machine`);
  const page = await (await fetch(`${site}/sign-in`)).text();
  const scripts = [...new Set([...page.matchAll(/\/_next\/static\/[^"'\\ ]+?\.js/g)].map((m) => m[0]))];
  const found = new Set();
  const realHost = live() && new URL(live()).host;
  for (const src of scripts) {
    const text = await (await fetch(site + src)).text();
    if (realHost && text.includes(realHost)) stop(`the site at ${site} is built against the live database (${realHost})`);
    for (const m of text.matchAll(/https?:\/\/(?:127\.0\.0\.1:\d+|[a-z0-9]+\.supabase\.(?:co|in))/g)) found.add(m[0]);
  }
  const urls = [...found];
  if (urls.length !== 1 || !LOCAL.test(urls[0])) stop(`expected one local database address in the site's code, found: ${urls.join(", ") || "none"}`);
  if (urls[0] === live()) stop("that is the live address");
  const who = await fetch(`${urls[0]}/world/who`).then((r) => (r.ok ? r.json() : null), () => null);
  if (!who) stop(`${urls[0]} isn't the test world`);
  console.log(`the site at ${site} uses ${urls[0]}: the test world, ${who.length} people`);
  return urls[0];
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  guard(process.argv[2]).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
