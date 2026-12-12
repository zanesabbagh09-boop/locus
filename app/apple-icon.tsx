import { ImageResponse } from "next/og";
import { MARK_LARGE, MARK_PATH, MARK_VIEWBOX } from "@/lib/locusMark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Home-screen icon for iPhones: the locus mark (the rose r = cos 5θ), white on black, with room around it
// for the rounded corners the phone cuts.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#000000", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="140" height="140" viewBox={MARK_VIEWBOX}>
          <path d={MARK_PATH} fill="none" stroke="#ffffff" strokeWidth={MARK_LARGE.stroke * 1.25} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="0" cy="0" r={MARK_LARGE.dot * 1.2} fill="#ffffff" />
        </svg>
      </div>
    ),
    size,
  );
}
