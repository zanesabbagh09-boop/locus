"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { BUTTON, HINT } from "@/components/panelUi";
import { FIELDS, fieldColor } from "@/lib/fields";
import { profilesFor, type PublicProfile } from "@/lib/profile/avatar";
import { pickFeedFields } from "@/lib/settings";
import { useSettings } from "@/lib/settings/useSettings";
import { muteAccount, muteWord, setBlocked, unmute } from "@/lib/settings/people";
import { useMuted } from "@/lib/settings/useMuted";
import { FIELD, Row, Section, useSaver } from "./ui";

// Names and photos for a list of accounts.
function usePeople(ids: string[]) {
  const [people, setPeople] = useState<Record<string, PublicProfile>>({});
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    profilesFor(key.split(",")).then(setPeople).catch(() => {});
  }, [key]);
  return people;
}

function PersonList({ ids, action, onAction, empty }: { ids: string[]; action: string; onAction: (id: string) => Promise<unknown>; empty: string }) {
  const people = usePeople(ids);
  const { status, save } = useSaver();
  if (ids.length === 0) return <p className={HINT}>% {empty}</p>;
  return (
    <>
      <ul className="flex flex-col">
        {ids.map((id) => (
          <li key={id} className="flex items-center gap-3 py-1.5">
            <Avatar url={people[id]?.avatarUrl ?? undefined} name={people[id]?.name ?? "?"} size={28} seed={id} />
            <Link href={`/u/${id}`} className="min-w-0 flex-1 truncate text-[16px] text-paper underline-offset-4 hover:underline">
              {people[id]?.name ?? "someone"}
            </Link>
            <button type="button" className={BUTTON} onClick={() => save(() => onAction(id))}>
              {action}
            </button>
          </li>
        ))}
      </ul>
      {status.state === "error" && <p className="font-mono text-[12px] text-error">{status.message}</p>}
    </>
  );
}

export function FeedSection() {
  const { settings, status: settingsStatus } = useSettings();
  const { me, muted } = useMuted();
  const [word, setWord] = useState("");
  const words = useSaver();
  const fields = useSaver();
  const off = !me;
  const chosen = new Set(settings.feedFields);
  return (
    <Section id="feed" cmd="\feed" note="what discover shows you">
      <Row label="fields you care about" hint="discover's feed shows only these. none picked: every field." status={fields.status} wide>
        <div role="group" aria-label="fields you care about" className="locus-tabs">
          {FIELDS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={chosen.has(f)}
              disabled={settingsStatus !== "ready" && settingsStatus !== "unavailable"} // (without the settings table they're kept in this browser)
              className="locus-control"
              onClick={() => fields.save(() => pickFeedFields(chosen.has(f) ? settings.feedFields.filter((x) => x !== f) : [...settings.feedFields, f]))}
            >
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: fieldColor(f) }} />
              {f.toLowerCase()}
            </button>
          ))}
        </div>
      </Row>
      <Row label="muted words" hint="papers and ideas whose title, abstract or text has one are hidden from you." status={words.status} wide>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const w = word;
            words.save(async () => {
              await muteWord(w);
              setWord("");
            });
          }}
        >
          <input className={`${FIELD} sm:w-64`} value={word} maxLength={80} placeholder="a word or phrase" aria-label="word to mute" disabled={off} onChange={(e) => setWord(e.target.value)} />
          <button type="submit" className={BUTTON} disabled={off || !word.trim()}>
            mute
          </button>
        </form>
        {muted.words.length > 0 && (
          <ul className="mt-3 flex flex-col">
            {muted.words.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-1">
                <span className="font-mono text-[14px] text-soft">{w.word}</span>
                <button type="button" className={BUTTON} onClick={() => words.save(() => unmute(w.id))}>
                  unmute
                </button>
              </li>
            ))}
          </ul>
        )}
      </Row>
      <Row label="muted accounts" hint="their posts are hidden from you. they aren't told. mute someone from their page." wide>
        <PersonList ids={muted.accounts.map((a) => a.accountId)} action="unmute" empty="no one muted." onAction={(id) => muteAccount(id, false)} />
      </Row>
    </Section>
  );
}

export function BlockedSection() {
  const { muted } = useMuted();
  return (
    <Section id="blocked" cmd="\blocked" note="people who can't reach you">
      <Row label="blocked accounts" hint="they can't comment, reply, vote, follow you or build on your papers, and you don't see them. block someone from their page." wide>
        <PersonList ids={muted.blocked} action="unblock" empty="no one blocked." onAction={(id) => setBlocked(id, false)} />
      </Row>
    </Section>
  );
}
