"use client";

import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { getMyAvatar, removeMyAvatar, setMyAvatar } from "@/lib/profile/avatar";

const BUTTON = "border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";

// "Your photo": shown next to your name on Discover. Hidden when nobody is signed in.
export default function AvatarControl() {
  const [name, setName] = useState<string | null>(null); // null = not signed in (or still checking)
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!data.user) return;
        setName(data.user.email ?? "You");
        getMyAvatar().then(setUrl).catch(() => {});
      });
  }, []);

  async function run(job: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await job();
      setMessage(done);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (name === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar url={url} name={name} size={56} />
      <div className="flex flex-col gap-2">
        <span className="text-xs uppercase text-paper/50">Your photo, shown next to your name on Discover</span>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={BUTTON} disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Working…" : url ? "Change photo" : "Choose photo"}
          </button>
          {url && (
            <button type="button" className={SMALL} disabled={busy} onClick={() => run(async () => { await removeMyAvatar(); setUrl(null); }, "Photo removed")}>
              Remove
            </button>
          )}
          {message && <span className="text-xs text-paper/60">{message}</span>}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so choosing the same file again still works
          if (file) run(async () => setUrl(await setMyAvatar(file)), "Photo updated ✓");
        }}
      />
    </div>
  );
}
