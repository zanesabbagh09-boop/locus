"use client";

import { useEffect, useState } from "react";
import Rose from "@/components/Rose";
import { setMyName } from "@/lib/profile/avatar";
import { myPublicName, nameOnPapers } from "@/lib/profile/name";
import { whatWentWrong } from "@/lib/wrong";

// Somebody without a public name pressed post: the one line that asks for it, right where they're writing. Saving it
// goes on with what they were doing (`then`), so nothing has to be pressed twice.
export default function NameFirst({ then, onCancel, className = "" }: { then: (name: string) => void; onCancel: () => void; className?: string }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // (a name their sign-in came with, or the one on their papers, is offered, not taken)
  useEffect(() => {
    let cancelled = false;
    myPublicName()
      .then(async (n) => n || (await nameOnPapers()))
      .then((n) => !cancelled && n && setName((now) => now || n))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !name.trim()) return;
        setBusy(true);
        setError("");
        try {
          await setMyName(name);
          then(name.trim());
        } catch (err) {
          setError(whatWentWrong(err, "Couldn't save your name."));
          setBusy(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onCancel();
      }}
    >
      <label className="block">
        <span className="locus-meta block text-muted">% the name people will see</span>
        <input
          autoFocus
          value={name}
          maxLength={60}
          autoComplete="name"
          onChange={(e) => setName(e.target.value)}
          className="mt-1 h-10 w-full max-w-sm border border-rule bg-transparent px-3 text-[16px] text-paper outline-none transition-colors focus:border-accent"
        />
      </label>
      <span className="mt-2 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || !name.trim()} className="locus-control locus-primary">
          {busy ? <Rose label={null} /> : "save and post"}
        </button>
        <button type="button" onClick={onCancel} className="locus-control">
          cancel
        </button>
      </span>
      {error && (
        <p role="alert" className="mt-2 font-mono text-[12px] text-error">
          {error}
        </p>
      )}
    </form>
  );
}
