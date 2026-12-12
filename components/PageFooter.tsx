"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// The footer goes on every page but these: the editor (a full-window workspace), \locus (a full-window view)
// and embeds (shown inside other sites). The root layout puts it after the page, at the bottom of the window
// on a short page (app/layout.tsx).
const NONE = ["/create", "/documents/", "/locus", "/embed/"];

export default function PageFooter({ children }: { children: ReactNode }) {
  const path = usePathname();
  return NONE.some((p) => path === p.replace(/\/$/, "") || path.startsWith(p.endsWith("/") ? p : p + "/")) ? null : children;
}
