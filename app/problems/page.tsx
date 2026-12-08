import type { Metadata } from "next";
import ProblemsPage from "./ProblemsPage";

export const metadata: Metadata = {
  title: "open problems",
  description: "Open problems on locus: questions posed by the people who write here, each with a number. Settle one in a paper and your name goes on it.",
};

export default function Page() {
  return <ProblemsPage />;
}
