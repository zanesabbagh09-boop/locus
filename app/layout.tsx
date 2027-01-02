import type { Metadata } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import { Fira_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import Shortcuts from "@/components/Shortcuts";
import FocusKeeper from "@/components/FocusKeeper";
import CommandLine from "@/components/CommandLine";
import RememberPage from "@/components/RememberPage";
import PageTrail from "@/components/PageTrail";
import FieldColorsSync from "@/components/FieldColorsSync";
import PageFooter from "@/components/PageFooter";
import SiteFooter from "@/components/SiteFooter";
import Toast from "@/components/Toast";

// The interface face is Alte Haas Grotesk (Yann Le Coroller): headlines, titles and running text (--font-ui in
// globals.css). It has two weights: 400 is also what 500 gets, 700 what 600 gets, and its italic is slanted by the
// browser. Letters it lacks (ő, č, Greek) come from the Arial next/font fits to it. Freeware, passed on with its license,
// which is beside it in app/fonts. IBM Plex Mono is for \commands and code.
// (subsets: the files every page fetches before anything else.)
const haas = localFont({
  variable: "--font-haas",
  display: "swap",
  src: [
    { path: "./fonts/alte-haas-grotesk-400.woff2", weight: "400 500", style: "normal" },
    { path: "./fonts/alte-haas-grotesk-700.woff2", weight: "600 900", style: "normal" },
  ],
});
// Fira Sans, only for the poster covers that are set in it (lib/cover/posterFonts.ts): fetched when one is drawn.
const fira = Fira_Sans({
  variable: "--font-fira",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  display: "swap",
  preload: false,
});
const plex = IBM_Plex_Mono({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

// Computer Modern (Knuth's LaTeX font), self-hosted from app/fonts. OFL license in app/fonts/OFL.txt.
// Only inside paper content: first-page previews, typeset statements, sample pages (the font-serif utility). A page that
// has some fetches it then: these seven files are 1.3 MB, and held up every page's script. (The wordmark is an outline.)
const cmSerif = localFont({
  variable: "--font-cm-serif",
  display: "swap",
  preload: false,
  src: [
    { path: "./fonts/cmu-serif-500-roman.woff2", weight: "100 550", style: "normal" },
    { path: "./fonts/cmu-serif-500-italic.woff2", weight: "100 550", style: "italic" },
    { path: "./fonts/cmu-serif-700-roman.woff2", weight: "551 900", style: "normal" },
    { path: "./fonts/cmu-serif-700-italic.woff2", weight: "551 900", style: "italic" },
  ],
});

// CMU Typewriter: \texttt inside paper content.
const cmMono = localFont({
  variable: "--font-cm-mono",
  display: "swap",
  preload: false,
  src: [
    { path: "./fonts/cmu-typewriter-text-500-roman.woff2", weight: "100 550", style: "normal" },
    { path: "./fonts/cmu-typewriter-text-500-italic.woff2", weight: "100 550", style: "italic" },
    { path: "./fonts/cmu-typewriter-text-700-roman.woff2", weight: "551 900", style: "normal" },
  ],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL), // links in previews and tags are absolute: https://locus.pub/…
  title: { default: SITE_NAME, template: "%s | locus" },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { types: { "application/atom+xml": [{ url: "/feed.xml", title: "locus: new papers" }] } },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: SITE_NAME, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: SITE_NAME, description: SITE_DESCRIPTION },
};

// Runs before the page paints, so the wrong theme never flashes: night (black) or day (white). A choice made with the
// toggle is saved ("black" or "white"; older saves of "day" meant night); with none saved, the visitor's system
// setting decides, and keeps deciding if it changes while the page is open.
// (First: a link to one post from when Discover was at "/", /#post-<id>. Papers cite them, and no server sees what's after a #.)
const THEME_SCRIPT = `if(location.pathname==="/"&&/^#(post-|spark$)/.test(location.hash))location.replace("/discover"+location.search+location.hash);try{var d=document.documentElement,m=matchMedia("(prefers-color-scheme: light)"),pick=function(){var t=localStorage.getItem("locus-theme");d.dataset.theme=t==="white"?"white":t==="black"||t==="day"?"black":m.matches?"white":"black"};pick();m.addEventListener("change",pick);d.dataset.signed=/(^|; )sb-[^=;]*-auth-token/.test(document.cookie)?"in":"out"}catch(e){}`;
// It also notes whether this browser is signed in (the session's cookie is there), so a page that's laid out
// differently for someone signed in (Discover's hero is shorter) is right from the first paint: data-signed on <html>.
// …and your own field colors, if you chose any in \settings (lib/fieldColors.ts keeps them: [pick, night, day] per field).
const FIELD_COLORS_SCRIPT = `try{var r=document.documentElement,fc=JSON.parse(localStorage.getItem("locus-field-colors")||"{}"),h=/^#[0-9a-fA-F]{6}$/;for(var k in fc){var v=fc[k];if(/^[a-z-]+$/.test(k)&&v&&h.test(v[1])&&h.test(v[2])){r.style.setProperty("--user-field-"+k+"-night",v[1]);r.style.setProperty("--user-field-"+k+"-day",v[2])}}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${haas.variable} ${fira.variable} ${plex.variable} ${cmSerif.variable} ${cmMono.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + FIELD_COLORS_SCRIPT }} />
      </head>
      {/* One column under the top bar, at least the window's height: the page takes the free space and the footer
          follows it, so on a short page the footer rests at the bottom of the window, and on a long one after the
          content. (The footer reads the address, so on a page whose address isn't known ahead it streams in.) */}
      <body className="flex min-h-dvh flex-col">
        <div className="flex flex-1 flex-col">{children}</div>
        <Suspense fallback={null}>
          <PageFooter>
            <SiteFooter />
          </PageFooter>
        </Suspense>
        {/* reads the address, so it streams in rather than holding up prerendering */}
        <Suspense fallback={null}>
          <RememberPage />
          <PageTrail />
        </Suspense>
        {/* your field colors follow your account */}
        <FieldColorsSync />
        {/* press \ anywhere: the whole site by command */}
        <CommandLine />
        {/* press ? anywhere: the site's keys (/ search, j and k, l, g d, g l, g w, c) */}
        <Shortcuts />
        {/* the keyboard's place on the page isn't lost when what it was on goes */}
        <FocusKeeper />
        {/* what just happened, in one line */}
        <Toast />
      </body>
    </html>
  );
}
