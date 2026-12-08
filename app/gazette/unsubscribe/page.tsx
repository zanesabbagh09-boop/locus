import type { Metadata } from "next";
import Unsubscribe from "./Unsubscribe";

// Where the "stop getting it" link in a gazette email lands.
export const metadata: Metadata = { title: "stop the gazette", robots: { index: false } };

export default function Page() {
  return <Unsubscribe />;
}
