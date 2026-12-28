import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";

// Erasing an account for good: its rows (erase_account, supabase/migrations/20261228000000_erase_accounts.sql, which refuses
// one that never asked or whose time isn't up), its files in storage, then the sign-in itself. Called once a day by
// app/api/account/erase. Every step can be run again, so one that fails partway is finished the next day: the sign-in, which
// the request to be deleted hangs off, goes last, and only when everything before it is gone.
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
      if (item.id === null && depth < 20) found.push(...(await filesUnder(admin, bucket, path, depth + 1))); // a folder
      else if (item.id !== null) found.push(path);
    }
    if (!data || data.length < 1000) return found;
  }
}

export async function eraseAccount(admin: Admin, uid: string): Promise<void> {
  const { error: rows } = await admin.rpc("erase_account", { uid });
  if (rows) throw new Error(`rows: ${rows.message}`);
  for (const bucket of BUCKETS) {
    const files = await filesUnder(admin, bucket, uid);
    for (let i = 0; i < files.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + 100));
      if (error) throw new Error(`${bucket}: ${error.message}`);
    }
  }
  const { error: gone } = await admin.auth.admin.deleteUser(uid);
  if (gone) throw new Error(`sign-in: ${gone.message}`);
}
