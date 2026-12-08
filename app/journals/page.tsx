import type { Metadata } from "next";
import JournalsPage from "./JournalsPage";

export const metadata: Metadata = {
  title: "journals",
  description: "Journals founded on locus: anyone can start one, sit as its editor, and accept papers into numbered issues.",
};

export default function Page() {
  return <JournalsPage />;
}
