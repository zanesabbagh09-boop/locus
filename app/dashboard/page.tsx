import type { Metadata } from "next";
import Overview from "./Overview";

// Yours alone: not for search engines.
export const metadata: Metadata = { title: "dashboard", robots: { index: false } };

export default function Page() {
  return <Overview />;
}
