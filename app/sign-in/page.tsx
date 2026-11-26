"use client";

import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { createClient } from "@/lib/supabase/client";

const PRIMARY =
  "border border-white bg-white px-5 py-3 text-xs font-semibold text-[#111184] transition-colors hover:bg-transparent hover:text-white disabled:opacity-50";

export default function SignInPage() {
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState(false);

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
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}