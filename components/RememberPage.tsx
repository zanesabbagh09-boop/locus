"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { rememberPage } from "@/lib/auth/next";

// Notes the page this tab is on, so signing in can return to it (see lib/auth/next.ts).
export default function RememberPage() {
  const pathname = usePathname();
  useEffect(() => {
    rememberPage(pathname + window.location.search);
  }, [pathname]);
  return null;
}
