"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const OUTLINE =
  "border border-white px-5 py-3 text-xs text-white transition-colors hover:bg-white hover:text-[#111184]";

// Header button: SIGN IN when signed out, SIGN OUT when signed in.
// Checked in the browser so Discover/About stay pre-built static pages.
export default function AuthButton() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still checking

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user));

    // Update instantly when you sign in or out (in this tab or another).
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // While checking: an invisible placeholder the same size, so the nav doesn't jump.
  if (user === undefined) return <span className={`${OUTLINE} invisible`}>SIGN IN</span>;

  if (!user) {
    return (
      <Link href="/sign-in" className={OUTLINE}>
        SIGN IN
      </Link>
    );
  }

  return (
    <button
      title={user.email ?? undefined}
      className={OUTLINE}
      onClick={async () => {
        await createClient().auth.signOut();
        window.location.href = "/";
      }}
    >
      SIGN OUT
    </button>
  );
}