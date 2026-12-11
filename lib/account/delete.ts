// Deleting your account, from \settings: the words you type to confirm, and the call to the server
// (app/api/account/delete), which does the deleting.
export const CONFIRM_DELETE = "delete my account";

export async function deleteMyAccount(confirm: string): Promise<void> {
  const got = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm }) });
  if (got.ok) return;
  const answer = (await got.json().catch(() => null)) as { error?: string } | null;
  throw new Error(answer?.error ?? "Your account couldn't be deleted just now. Try again in a moment.");
}
