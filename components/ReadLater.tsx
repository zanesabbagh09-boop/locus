"use client";

import { Action, Icon } from "@/components/PostActions";
import { isSaved, toggleSaved, useSaves } from "@/lib/social/saves";
import type { PostKind } from "@/lib/social/endorse";

// The bookmark: keeps a paper or an idea in \later. It fills while it's kept. Works signed out too (lib/social/saves.ts).
export default function ReadLater({ kind, id, bare }: { kind: PostKind; id: string; bare?: boolean }) {
  const on = isSaved(useSaves(), kind, id);
  return (
    <Action bare={bare} name="read later" tip="\readlater" on={on} fills onClick={() => void toggleSaved(kind, id)}>
      <Icon.readLater on={on} />
    </Action>
  );
}
