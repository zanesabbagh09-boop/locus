import type { Metadata } from "next";
import NotificationsPage from "./NotificationsPage";

// Yours alone: not for search engines.
export const metadata: Metadata = { title: "notifications", robots: { index: false } };

export default function Page() {
  return <NotificationsPage />;
}
