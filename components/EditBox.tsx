"use client";

import { useState } from "react";
import CharCount, { nearLimit } from "@/components/CharCount";
import Rose from "@/components/Rose";
import { say } from "@/lib/say";
import { whatWentWrong } from "@/lib/wrong";

// Changing words that are already out: a comment, an idea. They sit in a box where they stood; ⌘↵ keeps the change,
// Escape puts it back. `onSave` throws when it couldn't.
export default function EditBox({ text, max, label, onSave, onClose }: { text: string; max: number; label: string; onSave: (text: string) => Promise<void>; onClose: () => void }) {
  const [body, setBody] = useState(text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const same = body.trim() === text.trim();
  async function save() {
    if (busy || !body.trim()) return;
    if (same) return onClose();
    setBusy(true);
    setError("");
    try {
      await onSave(body);
      say("changed");
      onClose();
    } catch (e) {
      setError(whatWentWrong(e, "That couldn't be changed", "You can't change this any more."));
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 flex max-w-[72ch] flex-col gap-2">
      <textarea
        autoFocus
        aria-label={label}
        rows={Math.min(10, Math.max(3, Math.ceil(text.length / 60)))}
        value={body}
        maxLength={max}
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
        className="w-full border border-rule bg-transparent px-3 py-2 text-[17px] leading-6 text-paper outline-none transition-colors focus:border-accent"
      />
      <p className="locus-meta flex flex-wrap items-center gap-x-5">
        <button type="button" onClick={save} disabled={busy || !body.trim()} className="locus-link min-h-10 text-paper disabled:opacity-50">
          {busy && <Rose label={null} />} keep the change
        </button>
        <button type="button" onClick={onClose} disabled={busy} className="locus-link min-h-10 text-muted hover:text-paper">
          cancel
        </button>
        {nearLimit(body.length, max) && <CharCount length={body.length} max={max} className="text-muted" />}
        {error && (
          <span role="alert" className="text-error">
            {error}
          </span>
        )}
      </p>
    </div>
  );
}
