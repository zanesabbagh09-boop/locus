import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Computer Modern (Knuth's LaTeX font), self-hosted from app/fonts. OFL license in app/fonts/OFL.txt.
const cmSerif = localFont({
  variable: "--font-cm-serif",
  display: "swap",
  src: [
    { path: "./fonts/cmu-serif-500-roman.woff2", weight: "100 550", style: "normal" },
    { path: "./fonts/cmu-serif-500-italic.woff2", weight: "100 550", style: "italic" },
    { path: "./fonts/cmu-serif-700-roman.woff2", weight: "551 900", style: "normal" },
    { path: "./fonts/cmu-serif-700-italic.woff2", weight: "551 900", style: "italic" },
  ],
});

// CMU Typewriter: the \texttt font, for \discover-style commands.
const cmMono = localFont({
  variable: "--font-cm-mono",
  display: "swap",
  src: [
    { path: "./fonts/cmu-typewriter-text-500-roman.woff2", weight: "100 550", style: "normal" },
    { path: "./fonts/cmu-typewriter-text-500-italic.woff2", weight: "100 550", style: "italic" },
    { path: "./fonts/cmu-typewriter-text-700-roman.woff2", weight: "551 900", style: "normal" },
  ],
});

export const metadata: Metadata = {
  title: { default: "locus", template: "%s · locus" },
  description: "Write, publish, and discover mathematical and academic work.",
};

// Runs before the page paints: applies the saved theme, so night never flashes blue first.
// (Older saves said "day": that slot is night now.)
const THEME_SCRIPT = `try{var t=localStorage.getItem("locus-theme");if(t==="black"||t==="day")document.documentElement.dataset.theme="black"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${cmSerif.variable} ${cmMono.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
