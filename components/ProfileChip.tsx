"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { Icon, IconButton } from "@/components/PostActions";
import { getMyProfile, type MyProfile } from "@/lib/profile/avatar";

// Bottom of the sidebar: you (→ your profile) and ⚙ (→ settings). Hidden when signed out.
export default function ProfileChip({ active }: { active?: string }) {
  const [me, setMe] = useState<MyProfile | null>(null);

  useEffect(() => {
    const load = () => getMyProfile().then(setMe).catch(() => {});
    load();
    window.addEventListener("locus:profile", load); // Settings announces changes
    return () => window.removeEventListener("locus:profile", load);
  }, []);

  if (!me) return null;
  return (
    <div className="flex items-center gap-2">
      <Link
        href={`/u/${me.id}`}
        aria-current={active === "profile" ? "page" : undefined}
        className={`flex min-w-0 flex-1 items-center gap-3 transition-opacity ${active === "profile" ? "" : "hover:opacity-80"}`}
      >
        <Avatar url={me.avatarUrl} name={me.name || me.email} size={32} />
        <span className="truncate text-base font-bold tracking-[-0.02em] text-paper">{me.name || me.email}</span>
      </Link>
      <IconButton label="Settings" href="/settings" pressed={active === "settings"}>
        <Icon.gear />
      </IconButton>
    </div>
  );
}
