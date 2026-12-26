import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FEATURES } from "@/lib/features";
import SeminarsPage from "./SeminarsPage";

// Seminars: talks on papers, at set times, that anyone can join.
export const metadata: Metadata = {
  title: "seminars",
  description: "Seminars on locus: a talk on a paper at a set time. The host presents, the room follows the host's screen and asks questions.",
  alternates: { canonical: "/seminars" },
};

export default function Page() {
  if (!FEATURES.seminars) notFound(); // switched off in lib/features.ts: the ordinary 404 until it's back on
  return <SeminarsPage />;
}
