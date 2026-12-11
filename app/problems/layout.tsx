import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { FEATURES } from "@/lib/features";

// Switched off in lib/features.ts: everything under this address is the ordinary 404 until it's back on.
export default function Layout({ children }: { children: ReactNode }) {
  if (!FEATURES.problems) notFound();
  return children;
}
