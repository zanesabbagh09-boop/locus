"use client";

import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { BUTTON, ERROR, HINT } from "@/components/panelUi";
import Rose from "@/components/Rose";
import { createClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/auth/next";

// The second step of signing in, for accounts with two-factor on (\settings → \security): the 6-digit code from the
// authenticator app. proxy.ts sends every page here until it's given; signing out leaves.

const FIELD =
  "w-full border border-rule bg-transparent px-4 py-3 font-mono text-[20px] tracking-[0.3em] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";

const next = () => safeNext(new URLSearchParams(window.location.search).get("next"));

export default function TwoFactorPage() {
  const [factor, setFactor] = useState<string | null | undefined>(undefined); // undefined: looking; null: none
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    createClient()
      .auth.mfa.listFactors()
      .then(({ data }) => setFactor(data?.totp?.find((f) => f.status === "verified")?.id ?? null))
      .catch(() => setFactor(null));
  }, []);
  // No second step to take (signed out, or two-factor is off): on to where they were going.
  useEffect(() => {
    if (factor === null) window.location.replace(next());
  }, [factor]);

  async function verify(token: string) {
    if (!factor) return;
    setBusy(true);
    setError("");
    const { error: wrong } = await createClient().auth.mfa.challengeAndVerify({ factorId: factor, code: token });
    if (wrong) {
      setBusy(false);
      setCode("");
      setError(wrong.status === 429 ? "Too many tries. Wait a minute." : "That code didn't match. Try the newest one.");
      return;
    }
    window.location.assign(next()); // a full load, so every part of the site sees the stronger session
  }

  return (
    <main className="min-h-dvh flex-1 bg-ink text-paper">
      <SiteHeader />
      <section className="mx-auto max-w-[560px] px-6 pb-24 pt-16">
        <h1 className="text-5xl leading-none">one more step.</h1>
        <p className="mt-5 text-[17px] leading-8 text-soft">type the code from your authenticator app.</p>
        {factor === undefined ? (
          <Rose className="mt-8" />
        ) : (
          <form
            className="mt-8 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === 6) verify(code);
            }}
          >
            <input
              className={FIELD}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              placeholder="000000"
              aria-label="code from your authenticator app"
              value={code}
              disabled={busy}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(digits);
                if (digits.length === 6) verify(digits);
              }}
            />
            {error && <p className={ERROR}>{error.charAt(0).toLowerCase() + error.slice(1)}</p>}
            <div className="flex flex-wrap items-center gap-4">
              <button type="submit" className={BUTTON} disabled={busy || code.length !== 6}>
                {busy ? <><Rose label={null} /> checking</> : "continue"}
              </button>
              <button
                type="button"
                className={`${HINT} underline underline-offset-4 hover:text-paper`}
                onClick={async () => {
                  await createClient().auth.signOut();
                  window.location.replace("/");
                }}
              >
                sign out instead
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
