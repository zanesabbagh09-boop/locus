"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { getMyProfile, removeMyAvatar, setMyAvatar, setMyBio, setMyName, type MyProfile } from "@/lib/profile/avatar";
import { setEditorPrefs, useEditorPrefs, type EditorPrefs } from "@/lib/editorPrefs";

const LABEL = "mb-2 block text-xs lowercase text-muted";
const INPUT = "w-full border border-accent/40 bg-transparent px-3 py-2.5 text-sm text-paper outline-none placeholder:text-faint focus:border-accent";
const BUTTON = "border border-accent/50 px-3 py-2 text-xs lowercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40";
const PRIMARY = "border border-accent bg-accent px-4 py-2.5 text-xs lowercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40";
const CARD = "flex flex-col gap-6 border border-rule p-6";
const HEADING = "font-mono text-sm text-accent";

// The optional editor tabs, as checkboxes.
const EXTRA_TABS: { key: keyof EditorPrefs; name: string; what: string }[] = [
  { key: "chemistry", name: "\\chemistry", what: "reactions with mhchem (\\ce{2H2 + O2 -> 2H2O}) and molecule structures with chemfig" },
  { key: "physics", name: "\\physics", what: "free-body diagrams and circuits (circuitikz)" },
];

function EditorSettings() {
  const prefs = useEditorPrefs();
  return (
    <div id="editor" className={`${CARD} scroll-mt-8`}>
      <div>
        <h2 className={HEADING}>{"\\editor"}</h2>
        <p className="mt-2 text-sm leading-6 text-soft">Tabs in the editor. {"\\latex"}, {"\\graphs"} and {"\\images"} are always there; turn on the ones your field uses.</p>
      </div>
      <div className="flex flex-col gap-1">
        {EXTRA_TABS.map((t) => {
          const on = prefs[t.key];
          return (
            <button
              key={t.key}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => setEditorPrefs({ [t.key]: !on })}
              className="group -mx-3 flex items-start gap-4 px-3 py-3 text-left transition-colors hover:bg-panel"
            >
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center border font-mono text-[12px] transition-colors ${on ? "border-accent bg-accent text-ink" : "border-rule-strong text-transparent group-hover:border-accent"}`}
              >
                ✓
              </span>
              <span className="min-w-0">
                <span className={`block font-mono text-[14px] ${on ? "text-paper" : "text-soft"}`}>{t.name}</span>
                <span className="mt-1 block text-[13px] leading-5 text-faint">{t.what}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="font-mono text-[12px] text-faint">% saved in this browser. open editors update right away.</p>
    </div>
  );
}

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
        <p className="mb-6 font-mono text-sm text-muted">\settings</p>
        <h1 className="text-5xl font-normal leading-none md:text-7xl">settings.</h1>

        <div className="mt-12">
          <EditorSettings />
        </div>

        {me === undefined && <p className="mt-10 text-xs lowercase text-muted">Loading…</p>}
        {me === null && (
          <p className="mt-10 text-base text-muted">
            <Link href="/sign-in" className="text-accent underline underline-offset-4">
              Sign in
            </Link>{" "}
            to change your profile and account.
          </p>
        )}

        {me && (
          <div className="mt-8 flex flex-col gap-8">
            <div className={CARD}>
              <h2 className={HEADING}>{"\\profile"}</h2>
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
                <Link href={`/u/${me.id}`} className="text-xs lowercase text-accent underline-offset-4 hover:underline">
                  View your profile →
                </Link>
                {message && <span className="text-xs text-muted">{message}</span>}
              </div>
            </div>

            <div className={CARD}>
              <h2 className={HEADING}>{"\\account"}</h2>
              <p className="text-sm text-soft">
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
