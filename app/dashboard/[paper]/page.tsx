import type { Metadata } from "next";
import { Suspense } from "react";
import PaperDashboard from "./PaperDashboard";

// Yours alone: not for search engines.
export const metadata: Metadata = { title: "stats", robots: { index: false } };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PaperDashboard />
    </Suspense>
  );
}
