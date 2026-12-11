// A link a person typed (their website, a source) is only ever shown as an http(s) address. Anything else,
// javascript:, data:, a relative path, gives null, so a row written straight through the API (past the form's
// checks) still can't put a script behind a link on someone else's screen.
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
