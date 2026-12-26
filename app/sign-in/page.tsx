"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useTypedEarly } from "@/lib/useTypedEarly";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { BUTTON, ERROR, HINT, LABEL, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { carryNextThroughGoogle, nextAfterSignIn, welcomeFirst } from "@/lib/auth/next";
import Rose from "@/components/Rose";

// Signing in: with Google, or with a 6-digit code sent to your email (no passwords).
// A line beside the form says how it's going (opening Google, sending the code, how many digits are in); the
// sixth digit signs you in.

// 16px type in the boxes: phones zoom into anything smaller when you tap it.
const FIELD =
  "w-full border border-rule bg-transparent px-4 py-3 text-[16px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
const DIGITS = 6;
const RESEND_AFTER = 30; // seconds before you can ask for another code

// The callback sends you back here with ?error=1 if sign-in failed. (Read after hydration: the server can't see it.)
const never = () => () => {};
const cameBackWithError = () => new URLSearchParams(window.location.search).has("error");
// Signing in is also signing up (a first code makes the account), so both ways in ask once that you're 13 or older
// and that you agree to the terms. The tick is remembered in this browser, so returning readers aren't asked again.
const AGREED = "locus-agreed-13";
const agreedBefore = () => {
  try {
    return localStorage.getItem(AGREED) === "1";
  } catch {
    return false;
  }
};

const WITH_ACCOUNT = ["your documents, on every device", "publish papers and share ideas", "upvote, comment, build on, follow"];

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
  const [inside, setInside] = useState(false); // the code box has the keyboard
  const [wait, setWait] = useState(0); // seconds until another code can be sent
  const [resent, setResent] = useState(false);
  const [done, setDone] = useState(false); // the code was right: on the way to the library
  const [goingBack, setGoingBack] = useState(false); // ...or back to the page the reader came from
  const [newHere, setNewHere] = useState(false); // ...or, the first time, to the welcome
  const remembered = useSyncExternalStore(never, agreedBefore, () => false);
  const [ticked, setTicked] = useState<boolean | null>(null);
  const agreed = ticked ?? remembered;
  function agree(on: boolean) {
    setTicked(on);
    try {
      if (on) localStorage.setItem(AGREED, "1");
      else localStorage.removeItem(AGREED);
    } catch {
      // no storage: it's asked again next time
    }
  }
  const tick = useRef<HTMLInputElement>(null);
  const address = useRef<HTMLInputElement>(null);
  useTypedEarly(tick, agreed, agree);
  useTypedEarly(address, email, setEmail);

  // Count the wait down, a second at a time.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function signInWithGoogle() {
    if (!agreed) return;
    setWorking(true);
    carryNextThroughGoogle(nextAfterSignIn());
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

  // Ask for a code. True if one was sent.
  async function requestCode() {
    setEmailWorking(true);
    setEmailMessage("");
    const { error } = await createClient().auth.signInWithOtp({ email: email.trim() });
    setEmailWorking(false);
    if (error) {
      setEmailMessage(error.status === 429 ? "Too many requests. Wait a minute, then try again." : "Couldn't send a code to that address. Check it and try again.");
      return false;
    }
    setWait(RESEND_AFTER);
    return true;
  }

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    if (!agreed) return;
    if (await requestCode()) setCodeSent(true);
  }

  async function sendAgain() {
    setCode("");
    setResent(false);
    if (await requestCode()) setResent(true);
  }

  async function verify(token: string) {
    setEmailWorking(true);
    setEmailMessage("");
    const { data, error } = await createClient().auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (error) {
      setEmailWorking(false);
      setCode(""); // type the code once more
      setEmailMessage(error.status === 429 ? "Too many attempts. Wait a minute, then try again." : "That code is wrong or has expired.");
      return;
    }
    const next = welcomeFirst(nextAfterSignIn(), data.user?.created_at);
    setNewHere(next.startsWith("/welcome"));
    setGoingBack(next !== "/library");
    setDone(true);
    // Full page load so every part of the site sees the new session.
    window.location.assign(next);
  }

  function typeCode(value: string) {
    const next = value.replace(/\D/g, "").slice(0, DIGITS);
    setCode(next);
    setResent(false);
    if (next.length === DIGITS && !emailWorking) verify(next); // the last digit signs you in
  }

  function useDifferentEmail() {
    setCodeSent(false);
    setCode("");
    setEmailMessage("");
    setResent(false);
  }

  const opened = done ? DIGITS : codeSent ? code.length : 0;
  const waiting = done || working || emailWorking; // something is on its way: the rose goes by the caption
  const caption = done
    ? newHere
      ? "% you're in."
      : goingBack
      ? "% you're in. taking you back…"
      : "% you're in. opening your library…"
    : working
      ? "% opening google…"
      : emailWorking
        ? codeSent
          ? "% checking…"
          : "% sending your code…"
        : codeSent
          ? `% ${opened} of ${DIGITS} digits.`
          : "";

  return (
    <>
    <SiteHeader />
    <main className="flex-1 bg-ink text-paper">
      <section className="locus-wrap grid items-start gap-x-14 gap-y-12 pb-[72px] pt-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:pb-[136px] lg:pt-12">
        <div className="min-w-0">
          <h1 className="locus-head mt-4">sign in.</h1>
          <p className="locus-copy mt-4">locus is free.</p>

          <div className="mt-10 flex max-w-md flex-col gap-6 border-t border-rule pt-8">
            <div className="flex flex-col gap-2.5">
              <label className="flex cursor-pointer items-center gap-3 text-[15px] text-paper">
                <input ref={tick} type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-accent)]" />
                I&apos;m 13 or older
              </label>
              <p className={HINT}>
                % by continuing you agree to the{" "}
                <Link href="/terms" className="underline underline-offset-4 hover:text-paper">
                  terms
                </Link>{" "}
                and the{" "}
                <Link href="/privacy" className="underline underline-offset-4 hover:text-paper">
                  privacy policy
                </Link>
                .
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <button type="button" onClick={signInWithGoogle} disabled={working || done || !agreed} className={`${PRIMARY} py-3 text-[13.5px]`}>
                {working ? <><Rose label={null} /> opening google</> : "continue with google"}
              </button>
              {!agreed && <p className={HINT}>% tick the box above first.</p>}
              {failed && <p className={ERROR}>sign-in didn&apos;t finish. try again, or use an email code below.</p>}
            </div>

            <div className="flex items-center gap-3 font-mono text-[12px] text-muted" aria-hidden="true">
              <span className="h-px flex-1 bg-rule" />
              or with an email code
              <span className="h-px flex-1 bg-rule" />
            </div>

            {!codeSent ? (
              <form onSubmit={sendCode} className="flex flex-col gap-3">
                <label className="block">
                  <span className={LABEL}>email</span>
                  <input ref={address} type="email" required autoComplete="email" placeholder="you@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
                </label>
                <div>
                  <button type="submit" disabled={emailWorking || !agreed} className={BUTTON}>
                    {emailWorking ? <><Rose label={null} /> sending</> : "send me a code"}
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (code.length === DIGITS && !emailWorking) verify(code);
                }}
                className="flex flex-col gap-4"
              >
                {/* small screens: how it's going sits here, above the code, where you're looking */}
                <p className={`lg:hidden ${HINT}`}>
                  {waiting && <Rose label={null} className="mr-2" />}
                  {caption}
                </p>
                <p className="text-[15.5px] leading-7 text-soft">
                  code sent to <span className="text-paper [overflow-wrap:anywhere]">{email.trim()}</span>. check spam too.
                </p>
                <label className="block">
                  <span className={LABEL}>code</span>
                  {/* Six boxes to look at; one real text box lies over them (so pasting and the phone's code suggestion work). */}
                  <span className="relative block">
                    <span aria-hidden="true" className="grid grid-cols-6 gap-2">
                      {Array.from({ length: DIGITS }, (_, i) => {
                        const next = inside && i === Math.min(code.length, DIGITS - 1) && !done;
                        return (
                          <span
                            key={i}
                            className={`flex h-14 items-center justify-center border font-mono text-[26px] text-paper transition-colors ${i < code.length || next ? "border-accent" : "border-rule"} ${i < code.length ? "bg-panel" : ""}`}
                          >
                            {code[i] ?? (next ? <span className="locus-caret h-6 w-px bg-accent" /> : null)}
                          </span>
                        );
                      })}
                    </span>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      aria-label="6-digit code"
                      maxLength={DIGITS}
                      value={code}
                      disabled={done}
                      onChange={(e) => typeCode(e.target.value)}
                      onFocus={() => setInside(true)}
                      onBlur={() => setInside(false)}
                      className="absolute inset-0 h-full w-full cursor-text text-[16px] opacity-0"
                    />
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <button type="submit" disabled={emailWorking || done || code.length !== DIGITS} className={PRIMARY}>
                    {emailWorking || done ? <><Rose label={null} /> signing in</> : "sign in"}
                  </button>
                  <button type="button" onClick={sendAgain} disabled={wait > 0 || emailWorking || done} className={SMALL}>
                    {wait > 0 ? `new code in ${wait}s` : "send a new code"}
                  </button>
                  <button type="button" onClick={useDifferentEmail} disabled={done} className={SMALL}>
                    use a different email
                  </button>
                </div>
                {resent && <p className={HINT}>% new code sent. the old one expired.</p>}
              </form>
            )}

            {emailMessage && (
              <p role="alert" className={ERROR}>
                {emailMessage}
              </p>
            )}
          </div>

          <p className="locus-meta mt-10 flex max-w-md flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-6 text-muted">
            % or write without an account.
            <Link href="/create" className="locus-link text-paper">
              {"\\create"}
            </Link>
          </p>
        </div>

        <aside className="flex flex-col items-start lg:items-stretch lg:pt-[52px]">
          <p aria-live="polite" className={`hidden lg:block ${HINT}`}>
            {waiting && <Rose label={null} className="mr-2" />}
            {caption}
          </p>
          <div className="w-full max-w-md border-t border-rule pt-5 lg:mt-8">
            <p className="locus-eyebrow">with an account</p>
            <ul className="mt-3 flex flex-col gap-1.5 text-[16px] leading-[1.5] text-soft">
              {WITH_ACCOUNT.map((line) => (
                <li key={line} className="flex gap-3">
                  <span aria-hidden="true" className="text-paper">
                    ✓
                  </span>
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </section>
    </main>
    </>
  );
}
