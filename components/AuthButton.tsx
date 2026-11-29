"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const QUIET = "text-left text-sm font-semibold lowercase text-paper/45 transition-colors hover:text-paper";

// Bottom of the sidebar: "sign in" when signed out, "sign out" when signed in.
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

  // While checking: an invisible placeholder the same size, so nothing jumps.
  if (user === undefined) return <span className={`${QUIET} invisible`}>sign in</span>;

  if (!user) {
    return (
      <Link href="/sign-in" className="text-left text-lg font-bold lowercase tracking-[-0.02em] text-paper underline-offset-4 hover:underline">
        sign in →
      </Link>
    );
  }

  return (
    <button
      className={QUIET}
      onClick={async () => {
        await createClient().auth.signOut();
        window.location.href = "/";
      }}
    >
      sign out
    </button>
  );
}
