import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

// The real deletion of an account that asked to be deleted (account_deletions, supabase/migrations/
// 20261213000000_settings.sql): its rows (delete_account, …_delete_account.sql: published papers included), its files
// in storage, then the sign-in itself. NOTHING CALLS THIS: deleting an account from \settings only hides it
// (app/api/account/delete). It's here for the purge job to be set up later, which should pick accounts from
// account_deletions older than its grace period and call this for each. Every step can be run again, so a run that
// fails partway is finished by the next.
type Admin = NonNullable<ReturnType<typeof createAdminClient>>;
const BUCKETS = ["publications", "covers", "avatars", "figures"] as const; // (papers' photos live in "covers")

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

export async function purgeAccount(admin: Admin, uid: string): Promise<void> {
  const { error: rows } = await admin.rpc("delete_account", { uid });
  if (rows) throw new Error(`rows: ${rows.message}`);
  for (const bucket of BUCKETS) {
    const files = await filesUnder(admin, bucket, uid).catch(() => [] as string[]); // (a bucket that isn't there)
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + 100));
      if (error) throw new Error(`${bucket}: ${error.message}`);
    }
  }
  const { error: gone } = await admin.auth.admin.deleteUser(uid);
  if (gone) throw new Error(`sign-in: ${gone.message}`);
}
