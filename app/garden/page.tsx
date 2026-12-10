import type { Metadata } from "next";
import GardenPage from "./GardenPage";

export const metadata: Metadata = {
  title: "the garden",
  description: "Everyone who has made something on locus, each with a plant of their own, growing in one garden.",
};

export default function Page() {
  return <GardenPage />;
}
