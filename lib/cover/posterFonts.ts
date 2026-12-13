// The poster covers' typefaces, loaded when a poster is first drawn (not with the site): three open-licence
// families from public/fonts/cover (OFL.txt there), and the site's own two, already on the page.
import type { Faces } from "./poster";

const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

const FILES: { family: string; weight: number; file: string }[] = [
  { family: "Cormorant Garamond", weight: 400, file: "cormorant-garamond" },
  { family: "Cormorant Garamond", weight: 700, file: "cormorant-garamond" },
  { family: "Playfair Display", weight: 700, file: "playfair-display" },
  { family: "Playfair Display", weight: 900, file: "playfair-display" },
  { family: "League Gothic", weight: 400, file: "league-gothic" },
];

let loading: Promise<Faces> | null = null;

// A family the site already loads, by the CSS variable next/font gave it.
function siteFamily(variable: string, fallback: string): string {
  const value = getComputedStyle(document.body).getPropertyValue(variable).trim();
  return value ? `${value}, ${fallback}` : fallback;
}

export function loadPosterFonts(): Promise<Faces> {
  loading ??= (async () => {
    const faces: FontFace[] = [];
    for (const f of FILES)
      for (const [subset, range] of [["latin", LATIN], ["latin-ext", LATIN_EXT]] as const)
        faces.push(new FontFace(f.family, `url(/fonts/cover/${f.file}-${subset}-${f.weight}-normal.woff2) format("woff2")`, { weight: String(f.weight), style: "normal", unicodeRange: range }));
    // (a canvas doesn't wait for a font the way a page does: each must be in before the first drawing)
    await Promise.all(faces.map((face) => face.load().then((ready) => document.fonts.add(ready), () => {})));
    const cm = siteFamily("--font-cm-serif", 'Georgia, "Times New Roman", serif');
    const fira = siteFamily("--font-fira", "system-ui, sans-serif");
    await Promise.all([`700 40px ${cm}`, `700 40px ${fira}`, `500 40px ${fira}`, `400 40px ${fira}`].map((spec) => document.fonts.load(spec).catch(() => [])));
    return {
      cormorant: { family: '"Cormorant Garamond", Georgia, serif', title: 400, small: 700 },
      playfair: { family: '"Playfair Display", Georgia, serif', title: 900, small: 700 },
      gothic: { family: '"League Gothic", "Arial Narrow", sans-serif', title: 400, small: 400 },
      cm: { family: cm, title: 700, small: 700 },
      fira: { family: fira, title: 700, small: 500 },
    };
  })();
  loading.catch(() => (loading = null)); // failed: try again next time
  return loading;
}
