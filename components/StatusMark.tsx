// A document's status as a mark whose shape says it too (never color alone), always beside the words: an empty
// ring for a draft, a full dot when the live copy matches the draft, half a dot when the draft has moved on
// ("unpublished changes"), a broken ring when the database couldn't be asked.
export type Status = "draft" | "published" | "changed" | "unknown";

export default function StatusMark({ status }: { status: Status }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
      {status === "unknown" ? (
        <circle cx="5" cy="5" r="4" fill="none" stroke="var(--color-muted)" strokeWidth="1.2" strokeDasharray="2 2" />
      ) : status === "draft" ? (
        <circle cx="5" cy="5" r="4" fill="none" stroke="var(--color-muted)" strokeWidth="1.2" />
      ) : status === "published" ? (
        <circle cx="5" cy="5" r="4.6" fill="var(--color-hue-green)" />
      ) : (
        <>
          <circle cx="5" cy="5" r="4" fill="none" stroke="var(--color-hue-yellow)" strokeWidth="1.2" />
          <path d="M5 1a4 4 0 0 0 0 8z" fill="var(--color-hue-yellow)" />
        </>
      )}
    </svg>
  );
}
