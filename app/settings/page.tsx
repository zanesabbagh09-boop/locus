"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Avatar from "@/components/Avatar";
import { StepFlower } from "@/components/Petals";
import FieldColorsSettings from "@/components/FieldColorsSettings";
import { BUTTON, ERROR, HINT, LABEL, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { exportMyWork } from "@/lib/account/export";
import { CONFIRM_DELETE, deleteMyAccount } from "@/lib/account/delete";
import { cleanDetails, getMyProfile, removeMyAvatar, setMyAvatar, setMyBio, setMyDetails, setMyName, type MyProfile, type ProfileDetails } from "@/lib/profile/avatar";
import { setEditorPrefs, useEditorPrefs, type EditorPrefs } from "@/lib/editorPrefs";
import { followSystem, setTheme, useChosenTheme, useTheme, type Theme } from "@/lib/useTheme";

// Settings: your profile, how locus looks, the editor's tabs, your account. Each a blueprint box.
// Beside the title a flower with a petal for each part of your profile (photo, name, bio, affiliation,
// location, website, ORCID): a bud while it's empty, open once it's filled in, as you type.

// 16px type in the boxes: phones zoom into anything smaller when you tap it.
const FIELD =
  "w-full border border-rule bg-transparent px-3 py-2.5 text-[16px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
const NO_DETAILS: ProfileDetails = { affiliation: "", location: "", website: "", orcid: "" };

// One group of settings, headed like LaTeX: \editor % what it's for.
// \export: everything you've written, as one .zip, gathered in this browser (lib/account/export.ts). Signed in:
// your drafts with their images and references, every paper you've published with its PDF and versions, and your
// account, profile, ideas and comments. Signed out: the drafts kept in this browser. Your work is always yours to take.
function ExportWork() {
  const [state, setState] = useState<"idle" | "busy" | "empty" | "failed">("idle");
  const [step, setStep] = useState("");
  async function download() {
    setState("busy");
    try {
      const { blob, count } = await exportMyWork(setStep);
      if (count === 0) return setState("empty");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `locus-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <button type="button" className={BUTTON} disabled={state === "busy"} onClick={download}>
        {state === "busy" ? `packing ${step || "…"}…` : "export my work (.zip)"}
      </button>
      {state === "empty" && <span className={HINT}>% nothing to export yet.</span>}
      {state === "failed" && <span className={ERROR}>couldn&apos;t gather it all. try again.</span>}
    </span>
  );
}

// \delete: the account and everything in it, published papers included, after you type the words. What it says
// here, the privacy page and delete_account (supabase/migrations/…_delete_account.sql) must agree.
const DANGER =
  "border border-error px-3 py-1.5 font-mono text-[12.5px] lowercase text-error transition-colors hover:bg-error hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-error";
function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open)
    return (
      <button type="button" className={`${SMALL} text-error hover:text-error`} onClick={() => setOpen(true)}>
        delete my account…
      </button>
    );
  return (
    <div className="flex flex-col gap-4 border-t border-rule pt-5">
      <p className="font-mono text-[14px] text-error">\delete % for good</p>
      <p className="max-w-[60ch] text-[16px] leading-7 text-soft">
        This deletes your account and everything in it, <span className="text-paper">published papers included</span>: your papers with their PDFs and versions, your ideas, comments, margin notes, votes, follows, lists,
        profile and drafts, and the comments others left on your papers and ideas. It can&apos;t be undone.
      </p>
      <p className={HINT}>
        % export your work first if you want a copy. <Link href="/privacy#choices" className="underline underline-offset-4 hover:text-paper">what&apos;s kept, what&apos;s deleted</Link>
      </p>
      <label className="block max-w-sm">
        <span className={LABEL}>type &ldquo;{CONFIRM_DELETE}&rdquo; to confirm</span>
        <input className={FIELD} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
      </label>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          className={DANGER}
          disabled={busy || typed.trim().toLowerCase() !== CONFIRM_DELETE}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await deleteMyAccount(CONFIRM_DELETE);
              await createClient().auth.signOut().catch(() => {});
              window.location.assign("/");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Your account couldn't be deleted just now.");
              setBusy(false);
            }
          }}
        >
          {busy ? "deleting…" : "delete everything, for good"}
        </button>
        <button
          type="button"
          className={SMALL}
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setTyped("");
            setError("");
          }}
        >
          keep my account
        </button>
      </div>
      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}
    </div>
  );
}

function Card({ id, cmd, note, children }: { id: string; cmd: string; note: string; children: ReactNode }) {
  return (
    <section id={id} className="locus-box locus-still scroll-mt-8 px-5 py-6 sm:px-7">
      <h2 className="flex flex-wrap items-baseline gap-x-3 font-mono text-[14px]">
        <span className="text-paper">{cmd}</span>
        <span className="text-[12px] text-muted">% {note}</span>
      </h2>
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </section>
  );
}

// ---------- \appearance ----------

// Each theme drawn small, in its own colors (fixed here: a swatch shows its theme whichever one is on).
const THEMES: { key: Theme; name: string; note: string; ink: string; panel: string; paper: string; soft: string; rule: string }[] = [
  { key: "black", name: "night", note: "white on black. the original look.", ink: "#000000", panel: "#121212", paper: "#ffffff", soft: "#bdbdbd", rule: "#262626" },
  { key: "white", name: "day", note: "black on white. night, turned over.", ink: "#ffffff", panel: "#ededed", paper: "#000000", soft: "#424242", rule: "#d9d9d9" },
];

function Appearance() {
  const theme = useTheme();
  const chosen = useChosenTheme(); // a theme chosen here or with the toggle, or (false) the system setting decides
  return (
    <Card id="appearance" cmd="\appearance" note="how locus looks">
      <div className="grid gap-3 sm:grid-cols-2">
        {THEMES.map((t) => {
          const on = theme === t.key;
          return (
            <button key={t.key} type="button" aria-pressed={on} onClick={() => setTheme(t.key)} className={`group flex flex-col border p-3 text-left transition-colors ${on ? "border-accent" : "border-rule hover:border-accent"}`}>
              <span aria-hidden="true" className="flex h-24 gap-3 border px-3 py-2.5" style={{ background: t.ink, borderColor: t.rule }}>
                <span className="flex w-14 shrink-0 flex-col gap-1 border-r pr-2 font-mono text-[8px] leading-none" style={{ borderColor: t.rule, color: t.soft }}>
                  <span style={{ color: t.paper }}>\discover</span>
                  <span>\library</span>
                  <span>\about</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-[17px] leading-none" style={{ color: t.paper }}>
                    A title
                  </span>
                  <span className="h-1 w-full" style={{ background: t.soft, opacity: 0.55 }} />
                  <span className="h-1 w-4/5" style={{ background: t.soft, opacity: 0.55 }} />
                  <span className="mt-auto h-5 w-full border" style={{ background: t.panel, borderColor: t.rule }} />
                </span>
              </span>
              <span className="mt-3 flex items-baseline gap-2 font-mono text-[14px]">
                <span className={on ? "text-paper" : "text-soft"}>{t.name}</span>
                {on && <span className="text-[12px] text-accent">✓ on</span>}
              </span>
              <span className="mt-1 text-[13.5px] leading-5 text-muted">{t.note}</span>
            </button>
          );
        })}
      </div>
      <p className={HINT}>
        {chosen === false ? (
          "% following your system's setting. choosing one here, or with the sun or moon in the menu, keeps it in this browser."
        ) : (
          <>
            % saved in this browser. the sun or moon in the menu switches it too.{" "}
            {chosen && (
              <button type="button" onClick={followSystem} className="text-soft underline-offset-4 hover:text-accent hover:underline">
                follow the system instead →
              </button>
            )}
          </>
        )}
      </p>
    </Card>
  );
}

// ---------- \editor ----------

// The optional editor tabs, as checkboxes.
const EXTRA_TABS: { key: keyof EditorPrefs; name: string; what: string }[] = [
  { key: "chemistry", name: "\\chemistry", what: "reactions with mhchem (\\ce{2H2 + O2 -> 2H2O}) and molecule structures with chemfig" },
  { key: "physics", name: "\\physics", what: "free-body diagrams and circuits (circuitikz)" },
];

function EditorSettings() {
  const prefs = useEditorPrefs();
  return (
    <Card id="editor" cmd="\editor" note="tabs in the editor">
      <p className="text-[15.5px] leading-7 text-soft">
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
                <span className="mt-1 block text-[13.5px] leading-5 text-muted">{t.what}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className={HINT}>% saved in this browser. open editors update right away.</p>
    </Card>
  );
}

// ---------- the page ----------

const SECTIONS = ["profile", "appearance", "editor", "account"] as const;
const DETAIL_BOXES = [
  ["affiliation", "affiliation", "where you work or study"],
  ["location", "location", "city, country"],
  ["website", "website", "yoursite.com"],
  ["orcid", "orcid", "0000-0002-1825-0097"],
] as const;

export default function SettingsPage() {
  const [me, setMe] = useState<MyProfile | null | undefined>(undefined); // undefined = loading, null = signed out
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [details, setDetails] = useState<ProfileDetails>(NO_DETAILS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [account, setAccount] = useState<{ how: string; since: string } | null>(null);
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
    // How you sign in, and since when: the account knows.
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user;
        if (!user) return;
        const since = Date.parse(user.created_at ?? "");
        setAccount({
          how: user.app_metadata?.provider === "google" ? "google" : "a code sent to your email",
          since: Number.isFinite(since) ? new Date(since).toLocaleDateString("en-US", { month: "long", year: "numeric" }).toLowerCase() : "",
        });
      })
      .catch(() => {});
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

  // What's wrong with the boxes as they stand (a website that isn't one, an ORCID that isn't one), and how they'd be saved.
  let problem = "";
  let tidy = details;
  try {
    tidy = cleanDetails(details);
  } catch (e) {
    problem = e instanceof Error ? e.message : "Check the boxes.";
  }
  const detailsChanged = !!me && (Object.keys(details) as (keyof ProfileDetails)[]).some((k) => details[k].trim() !== me.details[k]);
  const changed = !!me && (name.trim() !== me.name || bio.trim() !== me.bio || detailsChanged);
  const save = () =>
    run(async () => {
      if (!me) return;
      if (name.trim() !== me.name) await setMyName(name);
      if (bio.trim() !== me.bio) await setMyBio(bio);
      if (detailsChanged) await setMyDetails(details);
      setMe({ ...me, name: name.trim(), bio: bio.trim(), details: tidy });
      setDetails(tidy);
    }, "saved ✓");
  const discard = () => {
    if (!me) return;
    setName(me.name);
    setBio(me.bio);
    setDetails(me.details);
    setMessage(null);
  };

  // The flower: a petal for each part of the profile, open once it's filled in (as typed, before saving too).
  const parts: [string, boolean][] = [
    ["photo", !!me?.avatarUrl],
    ["name", !!name.trim()],
    ["bio", !!bio.trim()],
    ["affiliation", !!details.affiliation.trim()],
    ["location", !!details.location.trim()],
    ["website", !!details.website.trim()],
    ["orcid", !!details.orcid.trim()],
  ];
  const filled = parts.filter(([, done]) => done).length;
  const shownName = name.trim() || me?.email.split("@")[0] || "you";
  const site = tidy.website.replace(/^https?:\/\//i, "").replace(/\/$/, "");

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="settings" />
      <section className="mx-auto max-w-[1080px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {/* the title, and your profile as a flower */}
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <p className="font-mono text-[13px] text-muted">\settings</p>
            <h1 className="mt-5 text-5xl leading-none md:text-7xl">settings.</h1>
            <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Who you are on locus, how it looks, and what the editor shows.</p>
            <nav aria-label="Sections" className="mt-7 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[14px]">
              {SECTIONS.map((s) => (
                <a key={s} href={`#${s}`} className="text-muted underline-offset-4 transition-colors hover:text-accent hover:underline">
                  \{s}
                </a>
              ))}
            </nav>
          </div>
          <figure className="flex flex-col items-center">
            <StepFlower steps={parts.map(([label, done]) => ({ key: label, label, done }))} size={320} wide={6} title={`Your profile as a flower: ${filled} of ${parts.length} parts filled in`} />
            <figcaption className={`mt-2 text-center ${HINT}`}>
              {me === null ? "% sign in, and it opens as you fill in your profile." : filled === parts.length ? "% in full bloom: your profile is complete." : `% ${filled} of ${parts.length}. each part of your profile opens a petal.`}
            </figcaption>
          </figure>
        </div>

        <div className="mt-10 flex max-w-[860px] flex-col gap-6">
          {/* \profile */}
          {me === undefined && (
            <Card id="profile" cmd="\profile" note="how you appear on locus">
              <p className={HINT}>% loading your profile…</p>
            </Card>
          )}
          {me === null && (
            <Card id="profile" cmd="\profile" note="how you appear on locus">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="text-[16px] leading-7 text-soft">Sign in to set your name, photo, bio and the rest of your profile.</p>
                <Link href="/sign-in" className={PRIMARY}>
                  sign in →
                </Link>
              </div>
            </Card>
          )}
          {me && (
            <Card id="profile" cmd="\profile" note="how you appear on locus">
              {/* as others see you, while you type */}
              <div className="border border-dashed border-rule-strong px-4 py-4">
                <p className={HINT}>% as others see you</p>
                <div className="mt-3 flex items-start gap-4">
                  <Avatar url={me.avatarUrl} name={shownName} size={56} seed={me.id} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[26px] leading-tight text-paper">{shownName}</p>
                    {(tidy.affiliation || tidy.location) && <p className="mt-1 text-[15.5px] leading-6 text-soft">{[tidy.affiliation, tidy.location].filter(Boolean).join(" · ")}</p>}
                    {bio.trim() && <p className="mt-2 whitespace-pre-wrap text-[16px] leading-7 text-soft">{bio.trim()}</p>}
                    {(site || tidy.orcid) && !problem && (
                      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[12.5px] text-accent">
                        {site && <span className="break-all">{site}</span>}
                        {tidy.orcid && <span>orcid {tidy.orcid}</span>}
                      </p>
                    )}
                  </div>
                </div>
              </div>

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
                <span className={HINT}>% cropped to a square. a face works best.</span>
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
                  bio <span className="text-muted">{bio.length} / 280</span>
                </span>
                <textarea className={`${FIELD} resize-y leading-7`} rows={3} value={bio} maxLength={280} placeholder="what you study, what you're curious about" onChange={(e) => setBio(e.target.value)} />
              </label>
              {/* the rest of the profile page: all optional */}
              <div className="grid gap-4 sm:grid-cols-2">
                {DETAIL_BOXES.map(([key, label, hint]) => (
                  <label key={key} className="block">
                    <span className={LABEL}>{label}</span>
                    <input className={FIELD} value={details[key]} maxLength={key === "website" ? 200 : 80} placeholder={hint} onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))} />
                  </label>
                ))}
              </div>
              {problem && <p className={ERROR}>fix first: {problem.charAt(0).toLowerCase() + problem.slice(1)}</p>}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-5">
                <button type="button" className={PRIMARY} disabled={busy || !changed || !!problem} onClick={save}>
                  {busy ? "saving…" : "save"}
                </button>
                {changed && !busy && (
                  <button type="button" className={SMALL} onClick={discard}>
                    discard changes
                  </button>
                )}
                {message ? (
                  <span role="status" className={message.error ? ERROR : "font-mono text-[12px] text-muted"}>
                    {message.text}
                  </span>
                ) : (
                  changed && <span className={HINT}>% not saved yet</span>
                )}
                <Link href={`/u/${me.id}`} className="ml-auto font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
                  view your profile →
                </Link>
              </div>
            </Card>
          )}

          <Appearance />
          <Card id="fieldcolors" cmd="\fieldcolors" note="your own color for each field. only you see them.">
            <FieldColorsSettings />
          </Card>
          <EditorSettings />

          {/* \account */}
          <Card id="account" cmd="\account" note="how you sign in, your work, and leaving">
            {me ? (
              <>
                <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
                  {[
                    ["email", me.email],
                    ["signs in with", account?.how ?? "…"],
                    ["member since", account?.since || "…"],
                  ].map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className={LABEL}>{k}</dt>
                      <dd className="break-words text-[16px] text-soft">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
                  <ExportWork />
                  <Link href="/privacy" className={SMALL}>
                    what locus keeps about you →
                  </Link>
                </div>
                <DeleteAccount />
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="text-[16px] leading-7 text-soft">{me === undefined ? "…" : "You're not signed in. Your documents live in this browser."}</p>
                {me === null && (
                  <span className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <ExportWork />
                    <Link href="/sign-in" className={BUTTON}>
                      sign in →
                    </Link>
                  </span>
                )}
              </div>
            )}
          </Card>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
