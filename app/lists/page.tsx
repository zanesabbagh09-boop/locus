import type { Metadata } from "next";
import ListsPage from "./ListsPage";

// Reading lists: papers on locus, in the order they should be read.
export const metadata: Metadata = {
  title: "reading lists",
  description: "Reading lists on locus: papers in the order they should be read, made by the people who read them.",
  alternates: { canonical: "/lists" },
};

export default function Page() {
  return <ListsPage />;
}
