import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Every 30°, one dot on a circle of radius 32 around the center (50, 50).
const DOTS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  return { cx: 50 + 32 * Math.cos(angle), cy: 50 + 32 * Math.sin(angle) };
});

// Home-screen icon for iPhones: the Equidistant mark, white on brand blue.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#111184", display: "flex" }}>
        <svg width="180" height="180" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="7" fill="#ffffff" />
          {DOTS.map((d, i) => (
            <circle key={i} cx={d.cx} cy={d.cy} r="5.5" fill="#ffffff" />
          ))}
        </svg>
      </div>
    ),
    size,
  );
}
