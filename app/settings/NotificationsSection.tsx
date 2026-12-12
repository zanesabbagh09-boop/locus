"use client";

import { HINT } from "@/components/panelUi";
import { NOTE_KINDS, saveSettings, type NoteKind } from "@/lib/settings";
import { useSettings } from "@/lib/settings/useSettings";
import { Mark, Section, Switch, useSaver } from "./ui";

// \notifications: which kinds of news reach the bell, and which also come by email (one daily email, only on
// days something happened: app/api/notifications/digest).
const LABELS: Record<NoteKind, string> = {
  upvotes: "upvotes",
  comments: "comments on your posts",
  replies: "replies to you",
  referee: "referee reports",
  follows: "new followers",
  buildon: "ideas building on your papers",
  cites: "papers citing yours",
};

function KindRow({ kind }: { kind: NoteKind }) {
  const { settings, status } = useSettings();
  const off = status !== "ready";
  const { status: saving, save } = useSaver();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem] items-center justify-items-center gap-x-4 border-t border-rule py-2.5">
      <span className="min-w-0 justify-self-start text-[16px] text-paper">
        {LABELS[kind]}
        {saving.state !== "idle" && (
          <span className="ml-3">
            <Mark status={saving} />
          </span>
        )}
      </span>
      <Switch on={settings.notify[kind]} disabled={off} label={`${LABELS[kind]} in the bell`} onChange={(on) => save(() => saveSettings({ notify: { ...settings.notify, [kind]: on } }))} />
      <Switch on={settings.email[kind]} disabled={off} label={`${LABELS[kind]} by email`} onChange={(on) => save(() => saveSettings({ email: { ...settings.email, [kind]: on } }))} />
    </div>
  );
}

export function NotificationsSection() {
  return (
    <Section id="notifications" cmd="\notifications" note="what reaches you">
      <div className="grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem] gap-x-4 pb-2 pt-3 font-mono text-[12px] text-muted">
        <span />
        <span className="text-center">bell</span>
        <span className="text-center">email</span>
      </div>
      {NOTE_KINDS.map((k) => (
        <KindRow key={k} kind={k} />
      ))}
      <p className={`border-t border-rule pt-3 ${HINT}`}>% email is one message a day, only when something happened. there are no @mentions on locus, so nothing to switch.</p>
    </Section>
  );
}
