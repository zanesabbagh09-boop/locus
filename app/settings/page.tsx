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
import SideList from "@/components/SideList";
import { OpenSection, Section, SECTIONS } from "./ui";
import { AccountSection, ProfileSection } from "./AccountSection";
import { WritingSection } from "./WritingSection";
import { Appearance } from "./Appearance";
import { NotificationsSection } from "./NotificationsSection";
import { BlockedSection, FeedSection } from "./FeedSection";
import { PrivacySection } from "./PrivacySection";
import { SecuritySection } from "./SecuritySection";
import { DangerSection, DataSection, ExportWork } from "./DataSection";

// Settings, laid out as the library is: the sections down the left, each with its color, and the one picked beside them.
// /settings#privacy opens that one.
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
  const listed = SECTIONS.filter((s) => me || !s.mine);
  // /settings#privacy opens that one, and the one that's open is in the address. (Signed out, one that's only for an
  // account opens \\appearance.)
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const go = () => setAsked(window.location.hash.slice(1));
    const first = requestAnimationFrame(go);
    window.addEventListener("hashchange", go);
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener("hashchange", go);
    };
  }, []);
  const open = listed.find((s) => s.id === asked)?.id ?? (me ? "account" : "appearance"); // (\writing is off until you sign in)
  const pick = (id: string) => {
    setAsked(id);
    window.history.replaceState(window.history.state, "", `#${id}`);
  };

  return (
    <>
    <SiteHeader active="settings" />
    <main className="min-h-[100svh] flex-1 bg-ink text-paper">
      <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
        <h1 className="locus-head locus-big">settings.</h1>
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
          <div className="mt-12">
              {me === null && (
                <div className="mb-10 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <p className="text-[17px] leading-7 text-soft">sign in for your account, notifications, feed and privacy.</p>
                  <Link href="/sign-in" className={PRIMARY}>
                    sign in
                  </Link>
                </div>
              )}
            <OpenSection value={open}>
            <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
              <SideList label="Which settings" chosen={open} onPick={pick} items={listed.map((s) => ({ key: s.id, name: s.name, color: s.color }))} />
              <div className="min-w-0 max-w-[52rem] lg:min-h-[32rem]">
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
            </div>
            </OpenSection>
              {me && (
                <p className="calm-small mt-10">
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
