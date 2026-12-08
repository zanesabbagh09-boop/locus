import type { Metadata } from "next";
import LocusPage from "./LocusPage";

export const metadata: Metadata = {
  title: "the locus of everything",
  description: "Everything on locus as one map: every paper, theorem, idea, open problem, journal and person, drawn as points of light in the shape of a single plant.",
};

export default function Page() {
  return <LocusPage />;
}
