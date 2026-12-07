import localFont from "next/font/local";

// Two of the \design panel's fonts, loaded on the about page only, so its design demo can show them
// (the others are Computer Modern, which every page has, or fonts most computers already have).
// Latin subsets from Fontsource. SIL Open Font License: see fonts/README.txt.
export const ebGaramond = localFont({
  variable: "--font-eb-garamond",
  display: "swap",
  preload: false, // only needed once the demo reaches it
  src: [
    { path: "./fonts/eb-garamond-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/eb-garamond-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/eb-garamond-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

export const firaSans = localFont({
  variable: "--font-fira-sans",
  display: "swap",
  preload: false,
  src: [
    { path: "./fonts/fira-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/fira-sans-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "./fonts/fira-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});
