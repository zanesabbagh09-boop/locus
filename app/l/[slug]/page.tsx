import type { Metadata } from "next";
import ListPage from "./ListPage";

// One reading list: its papers, in order.
export const metadata: Metadata = { title: "a reading list", description: "A reading list on locus: papers in the order they should be read." };

export default function Page() {
  return <ListPage />;
}
