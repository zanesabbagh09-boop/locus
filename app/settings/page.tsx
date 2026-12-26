"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import LoadError from "@/components/LoadError";
import SiteHeader from "@/components/SiteHeader";
import { HINT, PRIMARY } from "@/components/panelUi";
import Waiting from "@/components/Waiting";
import { createClient } from "@/lib/supabase/client";
import { getMyProfile, type MyProfile } from "@/lib/profile/avatar";
import { useSettings } from "@/lib/settings/useSettings";
import { Section, SELECT } from "./ui";
import { AccountSection, ProfileSection } from "./AccountSection";
import { WritingSection } from "./WritingSection";
import { Appearance } from "./Appearance";
import { NotificationsSection } from "./NotificationsSection";
import { BlockedSection, FeedSection } from "./FeedSection";
import { PrivacySection } from "./PrivacySection";
import { SecuritySection } from "./SecuritySection";
import { DangerSection, DataSection, ExportWork } from "./DataSection";

// Settings: one page, its sections down it, and a list of them on the left that stays put (a drop-down on phones).
// Every row saves on its own and says so; every setting here changes what the site does (REPORT.md lists the ones
// left out, and why). Signed out: the editor's tabs, how locus looks, and exporting this browser's drafts.

const SIGNED_IN = [
  ["account", "account"],
  ["profile", "profile"],
  ["writing", "writing"],
  ["appearance", "appearance"],
  ["notifications", "notifications"],
  ["feed", "feed"],
  ["privacy", "privacy"],
  ["blocked", "blocked"],
  ["security", "security"],
  ["data", "your data"],
  ["danger", "danger zone"],
] as const;
const SIGNED_OUT = [
  ["writing", "writing"],
  ["appearance", "appearance"],
  ["data", "your data"],
] as const;

// Which section is on screen, for the list on the left.
function useCurrent(ids: readonly string[]) {
  const [current, setCurrent] = useState<string>("");
  const key = ids.join(",");
  useEffect(() => {
    const els = key
      .split(",")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);
    if (els.length === 0) return;
    const seen = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = els.find((el) => seen.get(el.id));
        if (first) setCurrent(first.id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [key]);
  return current || ids[0] || "";
}

export default function SettingsPage() {
  const [me, setMe] = useState<MyProfile | null | undefined>(undefined); // undefined = loading, null = signed out
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0); // bumped by \retry
  const { status } = useSettings();
  useEffect(() => {
    getMyProfile()
      .then(setMe)
      .catch(() => setFailed(true)); // (blank fields would look like yours, and save over them)
  }, [attempt]);
  const sections = me ? SIGNED_IN : SIGNED_OUT;
  const current = useCurrent(me === undefined ? [] : sections.map(([id]) => id));
  // Arriving at /settings#privacy: there, once the sections are drawn.
  const ready = me !== undefined;
  useEffect(() => {
    if (!ready) return;
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [ready]);
  const go = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ block: "start" });
    history.replaceState(null, "", `#${id}`);
  };

  return (
    <>
    <SiteHeader active="settings" />
    <main className="calm-page calm-wide min-h-[100svh] flex-1 bg-ink text-paper">
      <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
        <h1 className="locus-head">settings.</h1>
        {me && status === "unavailable" && <p className={`mt-4 ${HINT}`}>% settings aren&apos;t set up on this server yet. the rows show the defaults.</p>}

        {failed ? (
          <LoadError
            what="your settings"
            className="mt-10"
            onRetry={() => {
              setFailed(false);
              setAttempt((a) => a + 1);
            }}
          />
        ) : me === undefined ? (
          <div className="mt-10">
            <Waiting>% loading your settings…</Waiting>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 lg:mt-10 lg:grid-cols-[10.5rem_minmax(0,1fr)] lg:gap-8">
            {/* phones: a drop-down that stays at the top */}
            <div className="sticky top-[var(--bar-h)] z-20 -mx-6 border-b border-rule bg-ink px-6 py-2.5 lg:hidden">
              <label className="sr-only" htmlFor="settings-section">
                section
              </label>
              <select id="settings-section" className={`${SELECT} sm:w-full`} value={current} onChange={(e) => go(e.target.value)}>
                {sections.map(([id, name]) => (
                  <option key={id} value={id}>
                    {`\\${name}`}
                  </option>
                ))}
              </select>
            </div>
            <nav aria-label="Sections" className="hidden lg:block">
              <ul className="sticky top-[calc(var(--bar-h)+32px)] flex flex-col font-mono text-[13.5px]">
                {sections.map(([id, name]) => (
                  <li key={id} className={id === "danger" ? "mt-3" : ""}>
                    <a
                      href={`#${id}`}
                      aria-current={current === id ? "true" : undefined}
                      className={`block border-l py-1.5 pl-3 transition-colors ${current === id ? "border-paper text-paper" : "border-rule text-muted hover:text-paper"}`}
                    >
                      {`\\${name}`}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="flex min-w-0 flex-col border-b border-rule">
              {me === null && (
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-rule py-6">
                  <p className="text-[16px] leading-7 text-soft">sign in for your account, notifications, feed and privacy.</p>
                  <Link href="/sign-in" className={PRIMARY}>
                    sign in
                  </Link>
                </div>
              )}
              {me && <AccountSection me={me} setMe={setMe} />}
              {me && <ProfileSection me={me} setMe={setMe} />}
              <WritingSection />
              <Appearance />
              {me && <NotificationsSection />}
              {me && <FeedSection />}
              {me && <PrivacySection />}
              {me && <BlockedSection />}
              {me && <SecuritySection />}
              {me ? (
                <DataSection />
              ) : (
                <Section id="data" cmd="\data" note="yours to take">
                  <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <p className="text-[16px] text-paper">export the drafts in this browser</p>
                    <ExportWork />
                  </div>
                </Section>
              )}
              {me && <DangerSection me={me.id} />}
              {me && (
                <p className={HINT}>
                  % signed in as {me.email}.{" "}
                  <button
                    type="button"
                    className="underline underline-offset-4 hover:text-paper"
                    onClick={async () => {
                      await createClient().auth.signOut();
                      window.location.replace("/");
                    }}
                  >
                    sign out
                  </button>
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
    </>
  );
}
