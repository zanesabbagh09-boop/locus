import type { Metadata } from "next";
import GazettePage from "./GazettePage";

// The Locus Gazette: this week on locus, as an issue.
export const metadata: Metadata = {
  title: "the gazette",
  description: "The Locus Gazette: what was published, proved, asked and settled on locus this week, set like the front matter of an old journal.",
  alternates: { canonical: "/gazette" },
};

export default function Page() {
  return <GazettePage />;
}
