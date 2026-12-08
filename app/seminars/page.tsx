import type { Metadata } from "next";
import SeminarsPage from "./SeminarsPage";

// Seminars: talks on papers, at set times, that anyone can join.
export const metadata: Metadata = {
  title: "seminars",
  description: "Seminars on locus: a talk on a paper at a set time. The host presents, the room follows the host's screen and asks questions.",
  alternates: { canonical: "/seminars" },
};

export default function Page() {
  return <SeminarsPage />;
}
