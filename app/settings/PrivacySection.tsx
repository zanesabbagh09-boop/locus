"use client";

import { markStale } from "@/lib/locus/stale";
import { saveSettings, type WhoCanComment } from "@/lib/settings";
import { useSettings } from "@/lib/settings/useSettings";
import { ChoiceRow, Section, SwitchRow } from "./ui";

// \privacy: who can do what with your work, and what your page shows. Each is enforced where it matters: comments
// and building on by the database; Discover, \locus's sample, your page and search engines by the site.
export function PrivacySection() {
  const { settings, status } = useSettings();
  const off = status !== "ready";
  // (what the server keeps of fields and profiles is read again: they depend on these)
  const savePublic = async (change: Parameters<typeof saveSettings>[0]) => {
    await saveSettings(change);
    markStale();
  };
  return (
    <Section id="privacy" cmd="\privacy" note="who sees and does what">
      <ChoiceRow
        label="who can comment on your posts"
        value={settings.whoCanComment}
        options={[
          { value: "everyone", label: "everyone" },
          { value: "following", label: "people you follow" },
          { value: "nobody", label: "no one" },
        ]}
        disabled={off}
        onSave={(v: WhoCanComment) => saveSettings({ whoCanComment: v })}
      />
      <SwitchRow label="let others build on your papers" on={settings.allowBuildOn} disabled={off} onSave={(on) => saveSettings({ allowBuildOn: on })} />
      <SwitchRow label="show your upvotes on your page" hint="the papers you upvoted, listed under your profile." on={settings.showUpvotes} disabled={off} onSave={(on) => savePublic({ showUpvotes: on })} />
      <SwitchRow label="show your writing calendar" on={settings.showCalendar} disabled={off} onSave={(on) => savePublic({ showCalendar: on })} />
      <SwitchRow label="show you on discover" hint="and in the sample world at \locus. off: your posts still open from a link and on your page." on={settings.discoverable} disabled={off} onSave={(on) => savePublic({ discoverable: on })} />
      <SwitchRow label="let search engines index your page" on={settings.indexable} disabled={off} onSave={(on) => savePublic({ indexable: on })} />
    </Section>
  );
}
