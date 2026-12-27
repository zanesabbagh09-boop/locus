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
import { Section } from "./ui";
import { AccountSection, ProfileSection } from "./AccountSection";
import { WritingSection } from "./WritingSection";
import { Appearance } from "./Appearance";
import { NotificationsSection } from "./NotificationsSection";
import { BlockedSection, FeedSection } from "./FeedSection";
import { PrivacySection } from "./PrivacySection";
import { SecuritySection } from "./SecuritySection";
import { DangerSection, DataSection, ExportWork } from "./DataSection";

// Settings: one column, a line for each section, and each opens in place. /settings#privacy opens that one.
// Every row saves on its own and says so; every setting here changes what the site does (REPORT.md lists the ones
// left out, and why). Signed out: the editor's tabs, how locus looks, and exporting this browser's drafts.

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
  // Arriving at /settings#privacy: opened, and there, once the sections are drawn.
  const ready = me !== undefined;
  useEffect(() => {
    if (!ready) return;
    const go = () => {
      const at = document.getElementById(window.location.hash.slice(1));
      if (at instanceof HTMLDetailsElement) at.open = true;
      at?.scrollIntoView({ block: "start" });
    };
    if (window.location.hash) go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [ready]);

  return (
    <>
    <SiteHeader active="settings" />
    <main className="calm-page min-h-[100svh] flex-1 bg-ink text-paper">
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
          <div className="mt-8">
            <div className="divide-y divide-rule border-y border-rule">
              {me === null && (
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-6">
                  <p className="text-[17px] leading-7 text-soft">sign in for your account, notifications, feed and privacy.</p>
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
                <Section id="data" name="your data">
                  <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <p className="text-[17px] text-paper">export the drafts in this browser</p>
                    <ExportWork />
                  </div>
                </Section>
              )}
              {me && <DangerSection me={me.id} />}
            </div>
              {me && (
                <p className="calm-small mt-6">
                  signed in as {me.email}{" "}
                  <button
                    type="button"
                    className="ml-3 py-2 text-soft underline underline-offset-4 hover:text-paper"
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
        )}
      </section>
    </main>
    </>
  );
}
