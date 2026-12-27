"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { createClient } from "@/lib/supabase/client";
import { isOffline } from "@/lib/wrong";
import { getMyProfile, type MyProfile } from "@/lib/profile/avatar";

// The end of the top bar: "sign in" when signed out; signed in, your picture, which opens your profile,
// \dashboard, \settings and sign out. Checked in the browser, so pages stay prerendered.
// `flat`: the same rows written out, for the phone menu.
export default function BarAccount({ active, flat = false }: { active?: string; flat?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined); // undefined: still checking
  const [me, setMe] = useState<MyProfile | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const load = () => getMyProfile().then(setMe).catch(() => {});
    const ask = async () => {
      const { data, error } = await supabase.auth.getUser();
      // (no line: whoever this browser says is signed in, until it can be asked)
      const user = data.user ?? (error && isOffline(error) ? (await supabase.auth.getSession()).data.session?.user : null);
      setSignedIn((was) => (user || !isOffline(error) ? !!user : was));
      if (user) load();
    };
    void ask();
    window.addEventListener("online", ask);
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(!!session?.user);
      if (session?.user) load();
      else setMe(null);
    });
    window.addEventListener("locus:profile", load); // \settings says when your name or picture changes
    return () => {
      listener.subscription.unsubscribe();
      window.removeEventListener("locus:profile", load);
      window.removeEventListener("online", ask);
    };
  }, []);

  const signOut = async () => {
    await createClient().auth.signOut();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load, so nothing of the last account is left in memory
    window.location.href = "/";
  };

  // (while checking: the same room, empty, so nothing jumps when the answer comes)
  if (signedIn === undefined) return flat ? null : <span aria-hidden="true" className="ml-1 inline-block h-10 w-[64px]" />;
  if (!signedIn)
    return (
      <Link href="/sign-in" className={flat ? "locus-drop-row" : "locus-bar-link ml-1 min-w-[64px] font-sans! text-[14.5px]! justify-center"}>
        sign in
      </Link>
    );

  const name = me?.name || me?.email || "you";
  const rows = (
    <>
      <Link href={me ? `/u/${me.id}` : "/settings"} aria-current={active === "profile" ? "page" : undefined} className="locus-drop-row">
        <span className="min-w-0 truncate font-sans text-[15px] font-bold text-paper">{name}</span>
      </Link>
      <Link href="/dashboard" aria-current={active === "dashboard" ? "page" : undefined} className="locus-drop-row font-mono text-[13px]!">
        \dashboard
      </Link>
      <Link href="/settings" aria-current={active === "settings" ? "page" : undefined} className="locus-drop-row font-mono text-[13px]!">
        \settings
      </Link>
      <button type="button" onClick={signOut} className="locus-drop-row w-full text-left">
        sign out
      </button>
    </>
  );
  if (flat) return rows;
  return (
    <div className="locus-menu ml-1 flex w-[64px] justify-end">
      <Link href={me ? `/u/${me.id}` : "/settings"} aria-label={`${name}: your profile`} aria-haspopup="true" className="flex h-10 w-10 items-center justify-center">
        <Avatar url={me?.avatarUrl} name={name} size={32} seed={me?.id} />
      </Link>
      <div className="locus-drop locus-drop-right">{rows}</div>
    </div>
  );
}
