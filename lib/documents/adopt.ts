import { indexedDbStore, supabaseStore } from "@/lib/documents";
import { createClient } from "@/lib/supabase/client";

// Somebody wrote in this browser, pressed "sign in to publish" and came back: that one draft goes into their account, so
// they're on the page they left. (The others wait in the library, as before.) Copied first, and only then taken from here.
export async function adoptDraft(id: string): Promise<void> {
  const { data } = await createClient().auth.getSession();
  if (!data.session) return;
  const here = await indexedDbStore.get(id);
  if (!here) return;
  if (!(await supabaseStore.get(id))) await supabaseStore.save(here);
  await indexedDbStore.remove(id);
}
