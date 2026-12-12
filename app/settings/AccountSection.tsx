"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import Rose from "@/components/Rose";
import CharCount from "@/components/CharCount";
import { BUTTON, HINT } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { cleanDetails, removeMyAvatar, setMyAvatar, setMyBio, setMyDetails, setMyName, type MyProfile, type ProfileDetails } from "@/lib/profile/avatar";
import { getMyUsername, profileHref, setMyUsername, usernameFree, usernameProblem } from "@/lib/profile/username";
import { saveSettings } from "@/lib/settings";
import { useSettings } from "@/lib/settings/useSettings";
import { FIELD, Row, Section, TextRow, useSaver } from "./ui";

const tellChips = () => window.dispatchEvent(new Event("locus:profile")); // every sidebar chip refreshes

// \account: who you are on locus and how you sign in by email.
export function AccountSection({ me, setMe }: { me: MyProfile; setMe: (p: MyProfile) => void }) {
  const { settings, status } = useSettings();
  const photo = useSaver();
  const fileInput = useRef<HTMLInputElement>(null);
  const shownName = me.name || me.email.split("@")[0] || "you";
  return (
    <Section id="account" cmd="\account" note="who you are here">
      <Row label="photo" status={photo.status}>
        <div className="flex items-center gap-3">
          <Avatar url={me.avatarUrl} name={shownName} size={44} seed={me.id} />
          <button type="button" className={BUTTON} disabled={photo.status.state === "saving"} onClick={() => fileInput.current?.click()}>
            {me.avatarUrl ? "change" : "choose a photo"}
          </button>
          {me.avatarUrl && (
            <button type="button" className={BUTTON} onClick={() => photo.save(async () => { await removeMyAvatar(); setMe({ ...me, avatarUrl: null }); tellChips(); })}>
              remove
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so choosing the same file again still works
              if (file) photo.save(async () => { setMe({ ...me, avatarUrl: await setMyAvatar(file) }); tellChips(); });
            }}
          />
        </div>
      </Row>
      <TextRow label="display name" value={me.name} maxLength={60} placeholder="how your name appears" onSave={async (v) => { await setMyName(v); setMe({ ...me, name: v }); tellChips(); }} />
      <UsernameRow me={me.id} />
      <EmailRow email={me.email} />
      <TextRow
        label="author name on new papers"
        hint={`when empty, new papers start with your display name${me.name ? ` (${me.name})` : ""}.`}
        value={settings.defaultAuthor}
        maxLength={200}
        placeholder={me.name || "your name as it's printed"}
        disabled={status !== "ready"}
        onSave={(v) => saveSettings({ defaultAuthor: v })}
      />
    </Section>
  );
}

function UsernameRow({ me }: { me: string }) {
  const [saved, setSaved] = useState<string | null | "unavailable" | undefined>(undefined);
  const [typed, setTyped] = useState("");
  const [free, setFree] = useState<boolean | null>(null); // null: not asked (or asking)
  const { status, save, setStatus } = useSaver();
  useEffect(() => {
    getMyUsername(me)
      .then((u) => {
        setSaved(u);
        if (typeof u === "string" && u !== "unavailable") setTyped(u);
      })
      .catch(() => setSaved(null));
  }, [me]);
  const name = typed.trim().toLowerCase();
  const problem = usernameProblem(name);
  const current = saved === "unavailable" || saved === undefined ? null : saved;
  const changed = name !== (current ?? "");
  // Is it free? Asked a moment after typing stops.
  useEffect(() => {
    if (!changed || !name || problem) return;
    let gone = false;
    const timer = window.setTimeout(() => {
      usernameFree(name, me)
        .then((ok) => !gone && setFree(ok))
        .catch((e) => !gone && setStatus({ state: "error", message: e instanceof Error ? e.message : "Couldn't check." }));
    }, 400);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      setFree(null);
    };
  }, [name, changed, problem, me, setStatus]);
  if (saved === "unavailable")
    return (
      <Row label="username" hint="not set up on this server yet.">
        <span className={HINT}>—</span>
      </Row>
    );
  const verdict = !changed || !name ? null : problem ? <span className="font-mono text-[12px] text-error">{problem}</span> : free === null ? <Rose label={null} /> : free ? <span className="font-mono text-[12px] text-muted">free</span> : <span className="font-mono text-[12px] text-error">taken</span>;
  return (
    <Row
      label="username"
      hint={
        <>
          your page at <span className="font-mono">/u/{name || current || "…"}</span>.
          {current && changed ? " links to the old one stop working; links by id keep working." : ""}
        </>
      }
      status={status}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={`${FIELD} font-mono sm:w-52`}
          value={typed}
          maxLength={30}
          aria-label="username"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          placeholder="pick one"
          disabled={saved === undefined}
          onChange={(e) => setTyped(e.target.value.toLowerCase().replace(/\s/g, "_"))}
        />
        {changed && (
          <button
            type="button"
            className={BUTTON}
            disabled={!!problem || (name !== "" && free !== true) || status.state === "saving"}
            onClick={() =>
              save(async () => {
                await setMyUsername(me, name || null);
                setSaved(name || null);
              })
            }
          >
            {name ? "save" : "remove"}
          </button>
        )}
        <span className="min-w-10">{verdict}</span>
      </div>
    </Row>
  );
}

// Changing your email: Supabase sends a link to confirm it (to the new address, and to the old one too when the
// project asks for both); nothing changes until it's opened.
function EmailRow({ email }: { email: string }) {
  const [typed, setTyped] = useState(email);
  const [pending, setPending] = useState<string | null>(null);
  const { status, save } = useSaver();
  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setPending((data.user as { new_email?: string } | null)?.new_email ?? null))
      .catch(() => {});
  }, []);
  const next = typed.trim().toLowerCase();
  const changed = next !== email.toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next);
  return (
    <Row label="email" hint={pending ? `waiting for you to open the link sent to ${pending}.` : "we send a link to confirm the new address first."} status={status}>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${FIELD} sm:w-64`} type="email" value={typed} aria-label="email" autoComplete="email" onChange={(e) => setTyped(e.target.value)} />
        {changed && (
          <button
            type="button"
            className={BUTTON}
            disabled={!valid || status.state === "saving"}
            onClick={() =>
              save(async () => {
                const { error } = await createClient().auth.updateUser({ email: next }, { emailRedirectTo: `${window.location.origin}/settings#account` });
                if (error) throw new Error(error.status === 429 ? "Too many tries. Wait a minute." : error.message);
                setPending(next);
              })
            }
          >
            send link
          </button>
        )}
      </div>
    </Row>
  );
}

// \profile: the rest of your page, as others see it.
const DETAIL_ROWS: [keyof ProfileDetails, string, string, number][] = [
  ["affiliation", "affiliation", "where you work or study", 80],
  ["location", "location", "city, country", 80],
  ["website", "website", "yoursite.com", 200],
  ["orcid", "ORCID", "0000-0002-1825-0097", 40],
];

export function ProfileSection({ me, setMe }: { me: MyProfile; setMe: (p: MyProfile) => void }) {
  const site = me.details.website.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const shownName = me.name || me.email.split("@")[0] || "you";
  const saveDetail = (key: keyof ProfileDetails) => async (v: string) => {
    const tidy = cleanDetails({ ...me.details, [key]: v });
    await setMyDetails(tidy);
    setMe({ ...me, details: tidy });
  };
  const checkDetail = (key: keyof ProfileDetails) => (v: string) => {
    try {
      cleanDetails({ ...me.details, [key]: v });
      return "";
    } catch (e) {
      return e instanceof Error ? e.message : "Check it.";
    }
  };
  return (
    <Section id="profile" cmd="\profile" note="your page">
      {(() => {
        // what the page still lacks
        const empty = (
          [
            ["photo", !!me.avatarUrl],
            ["name", !!me.name],
            ["bio", !!me.bio],
            ["affiliation", !!me.details.affiliation],
            ["location", !!me.details.location],
            ["website", !!me.details.website],
            ["orcid", !!me.details.orcid],
          ] as const
        )
          .filter(([, done]) => !done)
          .map(([label]) => label);
        return empty.length > 0 ? <p className={`mt-2 ${HINT}`}>% still empty: {empty.join(", ")}</p> : null;
      })()}
      <div className="mb-2 mt-3 border border-dashed border-rule-strong px-4 py-4">
        <p className={HINT}>% as others see you</p>
        <div className="mt-3 flex items-start gap-4">
          <Avatar url={me.avatarUrl} name={shownName} size={56} seed={me.id} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[26px] leading-tight text-paper">{shownName}</p>
            {(me.details.affiliation || me.details.location) && <p className="mt-1 text-[15.5px] leading-6 text-soft">{[me.details.affiliation, me.details.location].filter(Boolean).join(", ")}</p>}
            {me.bio && <p className="mt-2 whitespace-pre-wrap text-[16px] leading-7 text-soft">{me.bio}</p>}
            {(site || me.details.orcid) && (
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[12.5px] text-accent">
                {site && <span className="break-all">{site}</span>}
                {me.details.orcid && <span>orcid {me.details.orcid}</span>}
              </p>
            )}
          </div>
        </div>
        <Link href={profileHref(me.id)} className="mt-3 inline-block font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
          view your page
        </Link>
      </div>
      <TextRow
        label="bio"
        value={me.bio}
        maxLength={280}
        multiline
        placeholder="what you study, what you're curious about"
        onSave={async (v) => {
          await setMyBio(v);
          setMe({ ...me, bio: v });
        }}
        extra={<CharCount length={me.bio.length} max={280} sep=" / " className="mt-1 block text-right font-mono text-[11.5px] text-muted" />}
      />
      {DETAIL_ROWS.map(([key, label, placeholder, max]) => (
        <TextRow key={key} label={label} value={me.details[key]} maxLength={max} placeholder={placeholder} check={checkDetail(key)} onSave={saveDetail(key)} />
      ))}
    </Section>
  );
}
