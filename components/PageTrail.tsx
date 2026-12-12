"use client";

import { useEffect } from "react";
import { noteLeaving } from "@/lib/track/client";

// Notes the page a link was followed from, so a paper's dashboard can say where its readers came from (Discover, a
// profile, search). Only for links to papers; nothing leaves the browser from here (lib/track/client.ts).
export default function PageTrail() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (a && /^\/p\/[a-z0-9-]+(?:[?#]|$)/.test(a.getAttribute("href") ?? "")) noteLeaving();
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
