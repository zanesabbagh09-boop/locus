"use client";

import { useEffect } from "react";
import { adoptAccount } from "@/lib/fieldColors";
import { createClient } from "@/lib/supabase/client";

// Signed in, your field colors are your account's (lib/fieldColors.ts: adoptAccount). Draws nothing.
export default function FieldColorsSync() {
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => adoptAccount(data.user?.id ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      adoptAccount(session?.user?.id ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);
  return null;
}
