"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { INACTIVE, ITEM, Icon } from "@/components/navStyles";

// Sidebar button: SIGN IN when signed out; your email + SIGN OUT when signed in.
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
  if (user === undefined) return <span className={`${ITEM} ${INACTIVE} invisible`}>SIGN IN</span>;

  if (!user) {
    return (
      <Link href="/sign-in" className={`${ITEM} ${INACTIVE}`}>
        <Icon><path d="M14 4h5v16h-5M10 8l4 4-4 4M14 12H3" /></Icon>
        SIGN IN
      </Link>
    );
  }

  return (
    <div>
      <p className="mb-2 truncate px-1 text-xs text-accent/55">{user.email}</p>
      <button
        className={`${ITEM} ${INACTIVE}`}
        onClick={async () => {
          await createClient().auth.signOut();
          window.location.href = "/";
        }}
      >
        <Icon><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H8" /></Icon>
        SIGN OUT
      </button>
    </div>
  );
}
