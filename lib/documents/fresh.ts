import { newDocument, type TheoremDocument } from "@/lib/documents";
import { myPublicName } from "@/lib/profile/name";
import { DEFAULTS, loadSettings } from "@/lib/settings";

// What a new paper starts with: your author name (\settings, \account), else the account's name, not "Your Name", and
// your default design and field (\settings, \writing).
export async function myStart() {
  const [{ settings }, name] = await Promise.all([loadSettings().catch(() => ({ settings: DEFAULTS })), myPublicName().catch(() => "")]);
  return { me: settings.defaultAuthor || name, design: settings.defaultDesign, field: settings.defaultField };
}

export async function freshDocument(): Promise<TheoremDocument> {
  const { me, ...start } = await myStart();
  return newDocument(me, start);
}
