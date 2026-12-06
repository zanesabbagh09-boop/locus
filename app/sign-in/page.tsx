"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { BUTTON, ERROR, HINT, LABEL, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";

// 16px type in the boxes: phones zoom into anything smaller when you tap it.
const FIELD =
  "w-full border border-rule bg-transparent px-4 py-3 text-[16px] text-paper outline-none transition-colors placeholder:text-faint focus:border-accent";

// The callback sends you back here with ?error=1 if sign-in failed. (Read after hydration: the server can't see it.)
const never = () => () => {};
const cameBackWithError = () => new URLSearchParams(window.location.search).has("error");

export default function SignInPage() {
  const returnedWithError = useSyncExternalStore(never, cameBackWithError, () => false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const failed = googleFailed || returnedWithError;
  const [working, setWorking] = useState(false);

  // Email sign-in: step 1 = enter email, step 2 = enter the 6-digit code.
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [emailWorking, setEmailWorking] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");

  async function signInWithGoogle() {
    setWorking(true);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setGoogleFailed(true);
      setWorking(false);
    }
    // On success the browser leaves this page for Google, so nothing else runs here.
  }

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    setEmailWorking(true);
    setEmailMessage("");
    const { error } = await createClient().auth.signInWithOtp({ email: email.trim() });
    setEmailWorking(false);
    if (error) {
      setEmailMessage(
        error.status === 429
          ? "Too many requests. Wait a minute, then try again."
          : "Couldn't send a code to that address. Check it and try again.",
      );
      return;
    }
    setCodeSent(true);
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    setEmailWorking(true);
    setEmailMessage("");
    const { error } = await createClient().auth.verifyOtp({
      email: email.trim(),
      token: code,
      type: "email",
    });
    if (error) {
      setEmailWorking(false);
      setEmailMessage(
        error.status === 429
          ? "Too many attempts. Wait a minute, then try again."
          : "That code is wrong or has expired.",
      );
      return;
    }
    // Full page load so every part of the site sees the new session.
    window.location.assign("/library");
  }

  function useDifferentEmail() {
    setCodeSent(false);
    setCode("");
    setEmailMessage("");
  }

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />

      <section className="mx-auto max-w-[760px] px-6 pb-24 pt-16 lg:pt-24">
        <p className="font-mono text-[13px] text-muted">\signin</p>
        <h1 className="mt-5 text-5xl leading-none md:text-7xl">sign in.</h1>
        <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">Keep your documents in your account, on every device. locus is free.</p>

        <div className="mt-10 flex max-w-md flex-col gap-7">
          <div className="flex flex-col gap-3">
            <button type="button" onClick={signInWithGoogle} disabled={working} className={`${PRIMARY} py-3 text-[13.5px]`}>
              {working ? "opening google…" : "continue with google →"}
            </button>
            {failed && <p className={ERROR}>sign-in didn&apos;t finish. try again, or use an email code below.</p>}
          </div>

          <div className="flex items-center gap-3 font-mono text-[12px] text-faint" aria-hidden="true">
            <span className="h-px flex-1 bg-rule" />
            or with an email code
            <span className="h-px flex-1 bg-rule" />
          </div>

          {!codeSent ? (
            <form onSubmit={sendCode} className="flex flex-col gap-3">
              <label className="block">
                <span className={LABEL}>email</span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@school.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={FIELD}
                />
              </label>
              <div>
                <button type="submit" disabled={emailWorking} className={BUTTON}>
                  {emailWorking ? "sending…" : "send me a code →"}
                </button>
              </div>
              <p className={HINT}>% no password: we email you a 6-digit code each time.</p>
            </form>
          ) : (
            <form onSubmit={verifyCode} className="flex flex-col gap-3">
              <p className="text-[15.5px] leading-7 text-soft">
                We sent a 6-digit code to <span className="text-paper">{email.trim()}</span>. Check spam if you don&apos;t see it.
              </p>
              <label className="block">
                <span className={LABEL}>code</span>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  placeholder="123456"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className={`${FIELD} font-mono tracking-[0.4em]`}
                />
              </label>
              <div className="flex flex-wrap items-center gap-5">
                <button type="submit" disabled={emailWorking || code.length !== 6} className={PRIMARY}>
                  {emailWorking ? "signing in…" : "sign in →"}
                </button>
                <button type="button" onClick={useDifferentEmail} className={SMALL}>
                  use a different email
                </button>
              </div>
            </form>
          )}

          {emailMessage && <p className={ERROR}>{emailMessage}</p>}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
