"use server";

import { updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { tooOften } from "@/lib/http/guard";
import { SITE_TAG } from "@/lib/locus/tag";

// Something public just changed (a paper published, updated or taken down; an idea posted or deleted; a name,
// bio or picture changed; an account deleted): the server's kept readings of the site (lib/locus/server.ts) are
// out of date. Throw them away now, so the next visit to a field, a profile or a family tree reads them
// fresh, once, and keeps that. Only someone signed in can have changed anything. This never reads or writes the
// database itself: it only drops what's kept, so asking often costs at most one fresh reading per visit.
export async function siteChanged(): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const who = data.user?.id;
  if (!who || tooOften(`changed ${who}`, 30)) return; // (nobody changes thirty things a minute, and reading it all again isn't free)
  updateTag(SITE_TAG);
  updateTag(`person:${who}`);
}
