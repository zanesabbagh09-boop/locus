"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Avatar from "@/components/Avatar";
import { BUTTON, ERROR, HINT, LABEL, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { getMyProfile, removeMyAvatar, setMyAvatar, setMyBio, setMyDetails, setMyName, type MyProfile, type ProfileDetails } from "@/lib/profile/avatar";
import { setEditorPrefs, useEditorPrefs, type EditorPrefs } from "@/lib/editorPrefs";

// 16px type in the boxes: phones zoom into anything smaller when you tap it.
const FIELD =
  "w-full border border-rule bg-transparent px-3 py-2.5 text-[16px] text-paper outline-none transition-colors placeholder:text-faint focus:border-accent";

// One group of settings, headed like LaTeX: \editor % what it's for.
function Card({ id, cmd, note, children }: { id?: string; cmd: string; note: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 border border-rule p-6">
      <h2 className="flex flex-wrap items-baseline gap-x-3 font-mono text-[13px]">
        <span className="text-paper">{cmd}</span>
        <span className="text-[12px] text-faint">% {note}</span>
      </h2>
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </section>
  );
}

// The optional editor tabs, as checkboxes.
const EXTRA_TABS: { key: keyof EditorPrefs; name: string; what: string }[] = [
  { key: "chemistry", name: "\\chemistry", what: "reactions with mhchem (\\ce{2H2 + O2 -> 2H2O}) and molecule structures with chemfig" },
  { key: "physics", name: "\\physics", what: "free-body diagrams and circuits (circuitikz)" },
];

function EditorSettings() {
  const prefs = useEditorPrefs();
  return (
    <Card id="editor" cmd="\editor" note="tabs in the editor">
      <p className="text-[15px] leading-7 text-soft">
        {"\\latex"}, {"\\graphs"} and {"\\images"} are always there. Turn on the ones your field uses.
      </p>
      <div className="-mt-1 flex flex-col">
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
      <p className={HINT}>% saved in this browser. open editors update right away.</p>
    </Card>
  );
}

export default function SettingsPage() {
  const [me, setMe] = useState<MyProfile | null | undefined>(undefined); // undefined = loading, null = signed out
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [details, setDetails] = useState<ProfileDetails>({ affiliation: "", location: "", website: "", orcid: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setMe(p);
        if (p) {
          setName(p.name);
          setBio(p.bio);
          setDetails(p.details);
        }
      })
      .catch(() => setMe(null));
  }, []);

  async function run(job: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await job();
      setMessage({ text: done });
      window.dispatchEvent(new Event("locus:profile")); // tell every sidebar chip to refresh
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Something went wrong", error: true });
    } finally {
      setBusy(false);
    }
  }

  const detailsChanged = me && (Object.keys(details) as (keyof ProfileDetails)[]).some((k) => details[k].trim() !== me.details[k]);
  const changed = me && (name.trim() !== me.name || bio.trim() !== me.bio || detailsChanged);
  const save = () =>
    run(async () => {
      if (!me) return;
      if (name.trim() !== me.name) await setMyName(name);
      if (bio.trim() !== me.bio) await setMyBio(bio);
      if (detailsChanged) await setMyDetails(details);
      setMe({ ...me, name: name.trim(), bio: bio.trim(), details });
    }, "saved ✓");

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="settings" />
      <section className="mx-auto max-w-[760px] px-6 pb-24 pt-16 lg:pt-24">
        <p className="font-mono text-[13px] text-muted">\settings</p>
        <h1 className="mt-5 text-5xl leading-none md:text-7xl">settings.</h1>

        <div className="mt-12 flex flex-col gap-6">
          <EditorSettings />

          {me === undefined && <p className={HINT}>% loading your profile…</p>}

          {me === null && (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-rule px-4 py-3">
              <p className="text-[15px] text-soft">Sign in to change your profile and account.</p>
              <Link href="/sign-in" className={BUTTON}>
                sign in →
              </Link>
            </div>
          )}

          {me && (
            <>
              <Card cmd="\profile" note="how you appear on locus">
                <div className="flex flex-wrap items-center gap-5">
                  <Avatar url={me.avatarUrl} name={me.name || me.email} size={72} />
                  <div className="flex flex-wrap items-center gap-4">
                    <button type="button" className={BUTTON} disabled={busy} onClick={() => fileInput.current?.click()}>
                      {me.avatarUrl ? "change photo" : "choose a photo"}
                    </button>
                    {me.avatarUrl && (
                      <button
                        type="button"
                        className={SMALL}
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await removeMyAvatar();
                            setMe({ ...me, avatarUrl: null });
                          }, "photo removed")
                        }
                      >
                        remove photo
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
                      if (file) run(async () => setMe({ ...me, avatarUrl: await setMyAvatar(file) }), "photo updated ✓");
                    }}
                  />
                </div>
                <label className="block">
                  <span className={LABEL}>public name</span>
                  <input className={FIELD} value={name} maxLength={60} placeholder="how your name appears on locus" onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="block">
                  <span className={`${LABEL} flex justify-between`}>
                    bio <span className="text-faint">{bio.length} / 280</span>
                  </span>
                  <textarea className={`${FIELD} resize-y leading-7`} rows={3} value={bio} maxLength={280} placeholder="what you study, what you're curious about" onChange={(e) => setBio(e.target.value)} />
                </label>
                {/* the rest of the profile page: all optional */}
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      ["affiliation", "affiliation", "where you work or study"],
                      ["location", "location", "city, country"],
                      ["website", "website", "yoursite.com"],
                      ["orcid", "orcid", "0000-0002-1825-0097"],
                    ] as const
                  ).map(([key, label, hint]) => (
                    <label key={key} className="block">
                      <span className={LABEL}>{label}</span>
                      <input className={FIELD} value={details[key]} maxLength={key === "website" ? 200 : 80} placeholder={hint} onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))} />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-5">
                  <button type="button" className={PRIMARY} disabled={busy || !changed} onClick={save}>
                    {busy ? "saving…" : "save"}
                  </button>
                  <Link href={`/u/${me.id}`} className="font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
                    view your profile →
                  </Link>
                  {message && <span className={message.error ? ERROR : "font-mono text-[12px] text-muted"}>{message.text}</span>}
                </div>
              </Card>

              <Card cmd="\account" note="how you sign in">
                <div>
                  <span className={LABEL}>email</span>
                  <p className="text-[16px] text-soft">{me.email}</p>
                </div>
                <div>
                  <button
                    type="button"
                    className={BUTTON}
                    onClick={async () => {
                      await createClient().auth.signOut();
                      window.location.assign("/");
                    }}
                  >
                    sign out
                  </button>
                </div>
              </Card>
            </>
          )}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
