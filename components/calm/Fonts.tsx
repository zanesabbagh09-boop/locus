"use client";

import dynamic from "next/dynamic";

// The font box, in development only: a production build has neither it nor its fonts.
const Try = process.env.NODE_ENV === "production" ? null : dynamic(() => import("./FontTry"), { ssr: false });
export default function Fonts() {
  return Try && <Try />;
}
