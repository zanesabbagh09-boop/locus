// Deleting your account, from \settings: the words you type to confirm when you have no username (with one, you
// type that), and the call to the server (app/api/account/delete), which hides the account and signs it out.
export const CONFIRM_DELETE = "delete my account";
// How long a deleted account is only hidden, before it's erased for good. (The database holds it to the same 14 days.)
export const ERASED_AFTER_DAYS = 14;

export async function deleteMyAccount(confirm: string): Promise<void> {
  const got = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm }) });
  if (got.ok) return;
  const answer = (await got.json().catch(() => null)) as { error?: string } | null;
  throw new Error(answer?.error ?? "Your account couldn't be deleted just now. Try again in a moment.");
}
