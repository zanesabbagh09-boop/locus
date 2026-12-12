import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SITE_TAG } from "@/lib/locus/tag";
import { createAdminClient } from "@/lib/supabase/admin";
import { CONFIRM_DELETE as CONFIRM } from "@/lib/account/delete";

// Delete the signed-in person's account, for good: their rows (delete_account, in
// supabase/migrations/20261211000400_delete_account.sql: published papers included), their files in storage, then
// the sign-in itself. Asked for from \settings, which makes them confirm first. Every step can be run again, so if
// one fails partway, asking again finishes the job.
//
// Only a same-site POST with the confirming JSON gets through: a form on another site can't send JSON, and the
// sign-in cookie isn't sent with cross-site POSTs anyway.
const BUCKETS = ["publications", "covers", "avatars", "figures"] as const;
const say = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status, headers: { "cache-control": "no-store" } });

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

// Every file under a folder, folders inside it included (storage lists one level at a time).
async function filesUnder(admin: Admin, bucket: string, folder: string, depth = 0): Promise<string[]> {
  const found: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (error) throw new Error(`${bucket}: ${error.message}`);
    for (const item of data ?? []) {
      const path = `${folder}/${item.name}`;
      if (item.id === null && depth < 4) found.push(...(await filesUnder(admin, bucket, path, depth + 1))); // a folder
      else if (item.id !== null) found.push(path);
    }
    if (!data || data.length < 1000) return found;
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return say(403, "That request came from another site.");
  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== CONFIRM) return say(400, `Type "${CONFIRM}" to confirm.`);

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return say(401, "Sign in first.");

  const admin = createAdminClient();
  if (!admin) return say(503, "Deleting accounts isn't set up on this server yet (it needs SUPABASE_SERVICE_ROLE_KEY). Write to us and we'll do it by hand.");

  const { error: rows } = await admin.rpc("delete_account", { uid: user.id });
  if (rows) return say(500, "Your account couldn't be deleted just now. Nothing was removed; try again in a moment.");

  try {
    for (const bucket of BUCKETS) {
      const files = await filesUnder(admin, bucket, user.id);
      for (let i = 0; i < files.length; i += 100) {
        const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + 100));
        if (error) throw new Error(`${bucket}: ${error.message}`);
      }
    }
  } catch {
    return say(500, "Your work was deleted, but some files are still being removed. Press delete again to finish.");
  }

  const { error: gone } = await admin.auth.admin.deleteUser(user.id);
  if (gone) return say(500, "Your work and files were deleted, but the sign-in itself wasn't. Press delete again to finish.");
  await supabase.auth.signOut().catch(() => {});
  // Their papers, ideas and page are gone: the readings the server keeps of the site (lib/locus/server.ts) go too.
  revalidateTag(SITE_TAG, { expire: 0 });
  revalidateTag(`person:${user.id}`, { expire: 0 });
  return say(200);
}
