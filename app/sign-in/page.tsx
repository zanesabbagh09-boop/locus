"use client";

import { useEffect, useState, type FormEvent } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { createClient } from "@/lib/supabase/client";

const PRIMARY =
  "border border-white bg-white px-5 py-3 text-xs font-semibold text-[#111184] transition-colors hover:bg-transparent hover:text-white disabled:opacity-50";
const SECONDARY =
  "border border-white px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#111184] disabled:opacity-50";
const INPUT =
  "w-full border border-white/60 bg-transparent px-4 py-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-white";

export default function SignInPage() {
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState(false);

  // Email sign-in: step 1 = enter email, step 2 = enter the 6-digit code.
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [emailWorking, setEmailWorking] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");

  // The callback sends you back here with ?error=1 if sign-in failed.
  useEffect(() => {
    setFailed(new URLSearchParams(window.location.search).has("error"));
  }, []);

  async function signInWithGoogle() {
    setWorking(true);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setFailed(true);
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
    <main className="min-h-screen bg-[#111184] text-white">
      <SiteHeader />

      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 text-xs font-medium tracking-[0.25em] text-white/65">THEOREM / SIGN IN</p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
          Sign in.
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-white/80 md:text-lg">
          Keep your documents in your account, on every device. Theorem is free.
        </p>

        <div className="mt-12 border-t border-white/40 pt-10">
          <button onClick={signInWithGoogle} disabled={working} className={PRIMARY}>
            {working ? "OPENING GOOGLE…" : "CONTINUE WITH GOOGLE →"}
          </button>

          {failed && (
            <p className="mt-6 text-sm text-white/80">Sign-in didn't complete. Please try again.</p>
          )}

          <p className="my-10 text-xs font-medium tracking-[0.25em] text-white/55">OR WITH EMAIL</p>

          <div className="max-w-md">
            {!codeSent ? (
              <form onSubmit={sendCode} className="flex flex-col gap-4">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@school.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT}
                />
                <div>
                  <button type="submit" disabled={emailWorking} className={SECONDARY}>
                    {emailWorking ? "SENDING…" : "SEND CODE →"}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={verifyCode} className="flex flex-col gap-4">
                <p className="text-sm leading-7 text-white/80">
                  We sent a 6-digit code to <span className="text-white">{email.trim()}</span>. Check spam
                  if you don&apos;t see it.
                </p>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className={`${INPUT} tracking-[0.4em]`}
                />
                <div className="flex items-center gap-6">
                  <button type="submit" disabled={emailWorking || code.length !== 6} className={SECONDARY}>
                    {emailWorking ? "SIGNING IN…" : "SIGN IN →"}
                  </button>
                  <button
                    type="button"
                    onClick={useDifferentEmail}
                    className="text-xs text-white/65 underline underline-offset-4 hover:text-white"
                  >
                    Use a different email
                  </button>
                </div>
              </form>
            )}

            {emailMessage && <p className="mt-6 text-sm text-white/80">{emailMessage}</p>}
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}