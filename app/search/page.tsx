import type { Metadata } from "next";
import { Suspense } from "react";
import SearchPage from "./SearchPage";

export const metadata: Metadata = { title: "search", description: "Search the papers, ideas and people on locus: titles, authors, abstracts and full text, by field and date.", alternates: { canonical: "/search" } };

// Everything about a search is in its address (lib/searchResults.ts), read in the browser: the page itself is the same for all.
export default function Page() {
  return (
    <Suspense fallback={<SearchPage asked={null} />}>
      <SearchPage />
    </Suspense>
  );
}
