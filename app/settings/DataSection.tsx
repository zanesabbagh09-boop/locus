"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BUTTON, ERROR, HINT } from "@/components/panelUi";
import Rose from "@/components/Rose";
import { createClient } from "@/lib/supabase/client";
import { exportMyWork } from "@/lib/account/export";
import { CONFIRM_DELETE, deleteMyAccount } from "@/lib/account/delete";
import { getMyUsername } from "@/lib/profile/username";
import { countLive, unpublishAll } from "@/lib/publications/unpublishAll";
import { FIELD, Row, Section, useSaver } from "./ui";

const DANGER =
  "locus-control border-error text-error hover:bg-error hover:text-ink disabled:hover:bg-transparent disabled:hover:text-error";

// \export: everything you've written, as one .zip, gathered in this browser (lib/account/export.ts): each draft,
// and each published paper's .tex, PDF and metadata.json. Signed out: the drafts kept in this browser.
export function ExportWork() {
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
    <span className="flex flex-col items-start gap-1 sm:items-end">
      <button type="button" className={BUTTON} disabled={state === "busy"} onClick={download}>
        {state === "busy" ? <><Rose label={null} /> packing {step}</> : "↓ export (.zip)"}
      </button>
      {state === "empty" && <span className={HINT}>% nothing to export yet.</span>}
      {state === "failed" && <span className={ERROR}>couldn&apos;t gather it all. try again.</span>}
    </span>
  );
}

export function DataSection() {
  return (
    <Section id="data" cmd="\data" note="yours to take">
      <Row label="export everything" hint="each paper's .tex, PDF and metadata.json, your drafts, and your account.">
        <ExportWork />
      </Row>
      <Row label="what locus keeps about you">
        <Link href="/privacy" className={BUTTON}>
          privacy
        </Link>
      </Row>
    </Section>
  );
}

export function DangerSection({ me }: { me: string }) {
  return (
    <Section id="danger" cmd="\danger" note="can't be undone from here">
      <UnpublishAll me={me} />
      <DeleteAccount me={me} />
    </Section>
  );
}

function UnpublishAll({ me }: { me: string }) {
  const [live, setLive] = useState<number | null | "unavailable">(null);
  const [asking, setAsking] = useState(false);
  const { status, save } = useSaver();
  useEffect(() => {
    countLive(me).then(setLive).catch(() => setLive("unavailable"));
  }, [me]);
  if (live === "unavailable")
    return (
      <Row label="unpublish all papers" hint="not set up on this server yet.">
        <span className={HINT}>—</span>
      </Row>
    );
  return (
    <Row label="unpublish all papers" hint="they come down from locus; nothing is deleted. publish one again to bring it back." status={status}>
      {live === null ? (
        <Rose />
      ) : live === 0 ? (
        <span className={HINT}>% none published.</span>
      ) : asking ? (
        <span className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={DANGER}
            onClick={() =>
              save(async () => {
                await unpublishAll(me);
                setLive(0);
                setAsking(false);
              })
            }
          >
            unpublish {live}
          </button>
          <button type="button" className={BUTTON} onClick={() => setAsking(false)}>
            keep them
          </button>
        </span>
      ) : (
        <button type="button" className={DANGER} onClick={() => setAsking(true)}>
          unpublish all…
        </button>
      )}
    </Row>
  );
}

// Deleting your account: hidden at once (profile, papers, ideas, comments), you're signed out everywhere and can't
// sign back in. Nothing is erased yet: that happens later (app/api/account/delete, supabase/migrations/…_settings.sql).
function DeleteAccount({ me }: { me: string }) {
  const [word, setWord] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(false);
  const { status, save } = useSaver();
  useEffect(() => {
    getMyUsername(me)
      .then((u) => setWord(u && u !== "unavailable" ? u : CONFIRM_DELETE))
      .catch(() => setWord(CONFIRM_DELETE));
  }, [me]);
  return (
    <Row label="delete your account" hint="your page, papers, ideas and comments disappear at once and you're signed out. export first if you want a copy." status={status}>
      {!open ? (
        <button type="button" className={DANGER} onClick={() => setOpen(true)}>
          delete account…
        </button>
      ) : (
        <form
          className="flex max-w-xs flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save(async () => {
              await deleteMyAccount(typed.trim());
              await createClient().auth.signOut().catch(() => {});
              window.location.replace("/");
            });
          }}
        >
          <label className="font-mono text-[12px] text-muted" htmlFor="confirm-delete">
            type &ldquo;{word ?? "…"}&rdquo; to confirm
          </label>
          <input id="confirm-delete" className={`${FIELD} font-mono`} value={typed} autoComplete="off" spellCheck={false} autoCapitalize="none" onChange={(e) => setTyped(e.target.value)} />
          <span className="flex flex-wrap gap-2">
            <button type="submit" className={DANGER} disabled={!word || typed.trim().toLowerCase() !== word.toLowerCase() || status.state === "saving"}>
              delete my account
            </button>
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
            >
              keep it
            </button>
          </span>
        </form>
      )}
    </Row>
  );
}
