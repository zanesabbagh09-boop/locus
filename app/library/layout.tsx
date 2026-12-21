import type { Metadata } from "next";

// The page is a client component, so its title and "not for search engines" are said here. (your drafts and papers: robots.ts keeps
// crawlers out too, but a page linked from elsewhere could still be listed without this.)
export const metadata: Metadata = { title: "library", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
