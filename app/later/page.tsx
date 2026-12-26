import type { Metadata } from "next";
import LaterPage from "./LaterPage";

// (yours alone: not for search engines)
export const metadata: Metadata = { title: "later", description: "The papers and ideas you kept to read later.", robots: { index: false, follow: false } };

export default function Page() {
  return <LaterPage />;
}
