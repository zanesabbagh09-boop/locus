"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { getMyProfile, removeMyAvatar, setMyAvatar, setMyBio, setMyName, type MyProfile } from "@/lib/profile/avatar";

const LABEL = "mb-2 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-accent/40 bg-transparent px-3 py-2.5 text-sm text-paper outline-none placeholder:text-paper/35 focus:border-accent";
const BUTTON = "border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40";
const PRIMARY = "border border-accent bg-accent px-4 py-2.5 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40";
const CARD = "flex flex-col gap-6 border border-paper/15 p-6";

export default function SettingsPage() {
  const [me, setMe] = useState<MyProfile | null | undefined>(undefined); // undefined = loading, null = signed out
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setMe(p);
        if (p) {
          setName(p.name);
          setBio(p.bio);
        }
      })
      .catch(() => setMe(null));
  }, []);

  async function run(job: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await job();
      setMessage(done);
      window.dispatchEvent(new Event("locus:profile")); // tell every sidebar chip to refresh
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const changed = me && (name.trim() !== me.name || bio.trim() !== me.bio);
  const save = () =>
    run(async () => {
      if (!me) return;
      if (name.trim() !== me.name) await setMyName(name);
      if (bio.trim() !== me.bio) await setMyBio(bio);
      setMe({ ...me, name: name.trim(), bio: bio.trim() });
    }, "Saved ✓");

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="settings" />
      <section className="mx-auto max-w-[760px] px-6 py-16 lg:py-24">
        <p className="mb-6 text-xs font-medium text-paper/65">LOCUS / SETTINGS</p>
        <h1 className="text-5xl font-semibold leading-none tracking-[-0.045em] md:text-7xl">Settings.</h1>

        {me === undefined && <p className="mt-10 text-xs uppercase text-paper/50">Loading…</p>}
        {me === null && (
          <p className="mt-10 text-base text-paper/70">
            <Link href="/sign-in" className="text-accent underline underline-offset-4">
              Sign in
            </Link>{" "}
            to change your settings.
          </p>
        )}

        {me && (
          <div className="mt-12 flex flex-col gap-8">
            <div className={CARD}>
              <h2 className="text-xs uppercase text-accent">Profile</h2>
              <div className="flex flex-wrap items-center gap-5">
                <Avatar url={me.avatarUrl} name={me.name || me.email} size={72} />
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={BUTTON} disabled={busy} onClick={() => fileInput.current?.click()}>
                    {me.avatarUrl ? "Change photo" : "Choose photo"}
                  </button>
                  {me.avatarUrl && (
                    <button type="button" className={BUTTON} disabled={busy} onClick={() => run(async () => { await removeMyAvatar(); setMe({ ...me, avatarUrl: null }); }, "Photo removed")}>
                      Remove photo
                    </button>
                  )}
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = ""; // so choosing the same file again still works
                    if (file) run(async () => setMe({ ...me, avatarUrl: await setMyAvatar(file) }), "Photo updated ✓");
                  }}
                />
              </div>
              <label className="block">
                <span className={LABEL}>Public name</span>
                <input className={INPUT} value={name} maxLength={60} placeholder="How your name appears on locus" onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="block">
                <span className={`${LABEL} flex justify-between`}>
                  Bio <span className="font-mono">{bio.length}/280</span>
                </span>
                <textarea className={INPUT} rows={3} value={bio} maxLength={280} placeholder="What you study, what you're curious about" onChange={(e) => setBio(e.target.value)} />
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <button type="button" className={PRIMARY} disabled={busy || !changed} onClick={save}>
                  {busy ? "Saving…" : "Save"}
                </button>
                <Link href={`/u/${me.id}`} className="text-xs uppercase text-accent underline-offset-4 hover:underline">
                  View your profile →
                </Link>
                {message && <span className="text-xs text-paper/60">{message}</span>}
              </div>
            </div>

            <div className={CARD}>
              <h2 className="text-xs uppercase text-accent">Account</h2>
              <p className="text-sm text-paper/80">
                <span className={LABEL}>Email</span>
                {me.email}
              </p>
              <div>
                <button
                  type="button"
                  className={BUTTON}
                  onClick={async () => {
                    await createClient().auth.signOut();
                    window.location.assign("/");
                  }}
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
