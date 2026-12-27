import type { Metadata } from "next";
import Ways from "../Ways";

export const metadata: Metadata = { title: "about, 1 of 3", robots: { index: false } };

export default function Page() {
  return <Ways v={1} />;
}
