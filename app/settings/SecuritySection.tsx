"use client";

import { useEffect, useState } from "react";
import { BUTTON, HINT } from "@/components/panelUi";
import Rose from "@/components/Rose";
import { createClient } from "@/lib/supabase/client";
import { FIELD, Row, Section, useSaver } from "./ui";

// \security: how you sign in, signing out everywhere, and two-factor (Supabase's TOTP: any authenticator app).
// With two-factor on, signing in asks for the app's code too (app/sign-in/two-factor, sent there by proxy.ts).

const PROVIDERS: Record<string, string> = { email: "a code sent to your email", google: "Google" };

type Factor = { id: string; status: string; friendly_name?: string };

export function SecuritySection() {
  const [methods, setMethods] = useState<string[] | null>(null);
  const out = useSaver();
  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        const ids = data.user?.identities?.map((i) => i.provider) ?? [];
        setMethods([...new Set(ids.length ? ids : [String(data.user?.app_metadata?.provider ?? "email")])]);
      })
      .catch(() => setMethods([]));
  }, []);
  return (
    <Section id="security" cmd="\security" note="signing in">
      <Row label="sign-in methods">
        {methods === null ? <Rose /> : <span className="font-mono text-[14px] text-soft">{methods.map((m) => PROVIDERS[m] ?? m).join(", ") || "none"}</span>}
      </Row>
      <TwoFactor />
      <Row label="sign out everywhere" hint="every browser and device signed in to this account, this one too." status={out.status}>
        <button
          type="button"
          className={BUTTON}
          onClick={() =>
            out.save(async () => {
              const { error } = await createClient().auth.signOut({ scope: "global" });
              if (error) throw new Error(error.message);
              window.location.replace("/");
            })
          }
        >
          sign out everywhere
        </button>
      </Row>
    </Section>
  );
}

function TwoFactor() {
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const { status, save, setStatus } = useSaver();
  const list = async () => {
    const { data, error } = await createClient().auth.mfa.listFactors();
    if (error) throw new Error(error.message);
    setFactors((data?.all ?? []) as Factor[]);
    return (data?.all ?? []) as Factor[];
  };
  useEffect(() => {
    createClient()
      .auth.mfa.listFactors()
      .then(({ data }) => setFactors((data?.all ?? []) as Factor[]))
      .catch(() => setFactors([]));
  }, []);
  const on = factors?.find((f) => f.status === "verified") ?? null;

  async function start() {
    const supabase = createClient();
    // a set-up started before and never finished would block a new one
    for (const f of (await list()).filter((f) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `locus ${new Date().toISOString().slice(0, 10)}` });
    if (error || !data) throw new Error(/disabled|not enabled/i.test(error?.message ?? "") ? "Two-factor isn't switched on for this site yet." : (error?.message ?? "Couldn't start."));
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function confirm() {
    if (!enrolling) return;
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: enrolling.id, code });
    if (error) throw new Error("That code didn't match. Try the newest one.");
    setEnrolling(null);
    setCode("");
    await list();
  }
  async function turnOff() {
    if (!on) return;
    const { error } = await createClient().auth.mfa.unenroll({ factorId: on.id });
    if (error) throw new Error(/aal2|assurance/i.test(error.message) ? "Sign in again with your code first, then turn it off." : error.message);
    await list();
  }

  return (
    <Row label="two-factor" hint={on ? "on: signing in also asks for your authenticator app's code." : "signing in also asks for a code from an authenticator app."} status={status}>
      {factors === null ? (
        <Rose />
      ) : on ? (
        <button type="button" className={BUTTON} onClick={() => save(turnOff)}>
          turn off
        </button>
      ) : !enrolling ? (
        <button type="button" className={BUTTON} onClick={() => save(start)}>
          turn on
        </button>
      ) : (
        <div className="flex max-w-xs flex-col gap-3">
          {/* the QR code is an svg Supabase made; on a white square so it scans in both themes */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL, nothing to optimize */}
          <img src={enrolling.qr} alt="QR code for your authenticator app" width={176} height={176} className="bg-white p-2" />
          <p className={HINT}>
            % or type this key: <span className="select-all break-all text-soft">{enrolling.secret}</span>
          </p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save(confirm);
            }}
          >
            <input className={`${FIELD} font-mono tracking-[0.2em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6 digits" aria-label="code from the app" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            <button type="submit" className={BUTTON} disabled={code.length !== 6}>
              confirm
            </button>
          </form>
          <button
            type="button"
            className="self-start font-mono text-[13px] text-muted underline-offset-4 hover:underline"
            onClick={() => {
              createClient().auth.mfa.unenroll({ factorId: enrolling.id }).catch(() => {});
              setEnrolling(null);
              setStatus({ state: "idle" });
            }}
          >
            cancel
          </button>
        </div>
      )}
    </Row>
  );
}
