import type { Metadata } from "next";

// The page is a client component, so its title and "not for search engines" are said here. (what you're sharing: robots.ts keeps
// crawlers out too, but a page linked from elsewhere could still be listed without this.)
export const metadata: Metadata = { title: "publish", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
