// Link-preview images (1200 × 630): what a locus link shows when it's pasted into iMessage, X, Slack, Discord…
// Drawn like the site at night: white on black, a dot in the field's color, \commands in the mono face, titles heavy and
// tight. A theorem keeps the type it's set in. Rendered by next/og, which only understands flexbox and plain CSS.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { FIELDS, fieldHex } from "@/lib/fields";
import { MARK_PATH, MARK_VIEWBOX, markWeight } from "@/lib/locusMark";

export const OG_SIZE = { width: 1200, height: 630 };

// (night's tokens, globals.css: a link preview has no theme, so it takes the default one)
const INK = "#000000";
const PAPER = "#ffffff";
const SOFT = "#bdbdbd";
const MUTED = "#9e9e9e";
const FAINT = "#616161";

// The fonts, read once per server. Text first, then the math symbols and the super/subscripts it lacks.
let fonts: Promise<{ name: string; data: Buffer; style: "normal" | "italic"; weight: 400 | 700 }[]> | null = null;
export function ogFonts() {
  fonts ??= (async () => {
    const dir = join(process.cwd(), "lib/og/fonts");
    const load = (file: string) => readFile(join(dir, file));
    const [sans, bold, firaExt, fira, plex, serif, italic, mono, math, scripts] = await Promise.all([
      load("og-haas.ttf"),
      load("og-haas-bold.ttf"),
      load("og-sans-bold-ext.woff"),
      load("og-sans-bold.woff"),
      load("og-plex.woff"),
      load("og-serif.ttf"),
      load("og-serif-italic.ttf"),
      load("og-mono.ttf"),
      load("og-math.otf"),
      load("og-scripts.ttf"),
    ]);
    return [
      { name: "Sans", data: sans, style: "normal" as const, weight: 400 as const },
      { name: "Sans", data: bold, style: "normal" as const, weight: 700 as const },
      { name: "SansExt", data: firaExt, style: "normal" as const, weight: 700 as const },
      { name: "Fira", data: fira, style: "normal" as const, weight: 700 as const },
      { name: "Plex", data: plex, style: "normal" as const, weight: 400 as const },
      { name: "Serif", data: serif, style: "normal" as const, weight: 400 as const },
      { name: "Serif", data: italic, style: "italic" as const, weight: 400 as const },
      { name: "Mono", data: mono, style: "normal" as const, weight: 400 as const },
      { name: "Math", data: math, style: "normal" as const, weight: 400 as const },
      { name: "Scripts", data: scripts, style: "normal" as const, weight: 400 as const },
    ];
  })();
  return fonts;
}

const SERIF = "Serif, Math, Scripts";
const MONO = "Plex, Mono, Math, Scripts";
const SANS = "Sans, SansExt, Fira, Serif, Math, Scripts"; // (a letter Alte Haas hasn't got is Fira's; then Computer Modern's)

// Cut at a word, with an ellipsis.
function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
}

// The locus mark: the rose r = cos 5θ around a centre dot (lib/locusMark.ts), heavier when it's small.
function Mark({ size, color }: { size: number; color: string }) {
  const w = markWeight(size * 0.45); // a share image is mostly seen shrunk to under half its size
  return (
    <svg width={size} height={size} viewBox={MARK_VIEWBOX}>
      <path d={MARK_PATH} fill="none" stroke={color} strokeWidth={w.stroke} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="0" cy="0" r={w.dot} fill={color} />
    </svg>
  );
}

function Footer({ path }: { path: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontFamily: MONO, fontSize: 26 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Mark size={44} color={PAPER} />
        <span style={{ color: PAPER }}>locus</span>
      </div>
      <span style={{ color: FAINT }}>{path}</span>
    </div>
  );
}

// "\paper ● mathematics" and, at the right, a date.
function Meta({ word, field, right }: { word: string; field?: string; right?: string }) {
  const color = field ? fieldHex(field) : MUTED;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 28, color }}>
      <span style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <span>{word}</span>
        {field && <span style={{ width: 16, height: 16, borderRadius: 8, background: color }} />}
        {field && <span>{field.toLowerCase()}</span>}
      </span>
      <span style={{ color: FAINT }}>{right ?? ""}</span>
    </div>
  );
}
const FRAME = { width: "100%", height: "100%", display: "flex", flexDirection: "column" as const, background: INK, padding: "56px 72px 48px" };

// A paper: \paper, its field and date, the title, who wrote it, the start of the abstract, and where it lives.
export function PaperImage({ title, field, author, date, summary, path }: { title: string; field: string; author: string; date: string; summary: string; path: string }) {
  const shown = clip(title || "Untitled", 150);
  const size = shown.length <= 40 ? 88 : shown.length <= 72 ? 70 : shown.length <= 110 ? 58 : 48;
  const room = size >= 70 ? 150 : size >= 58 ? 110 : 0; // how much abstract fits under it
  return (
    <div style={FRAME}>
      <Meta word={"\\paper"} field={field} right={date} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.035em", color: PAPER }}>{shown}</div>
        <div style={{ marginTop: 24, fontFamily: SANS, fontSize: 32, color: fieldHex(field) }}>{author}</div>
        {room > 0 && summary && <div style={{ marginTop: 18, fontFamily: SANS, fontSize: 26, lineHeight: 1.4, color: SOFT }}>{clip(summary, room)}</div>}
      </div>
      <Footer path={path} />
    </div>
  );
}

// A page with a name of its own: a field, or a person. The name huge, one line under it.
export function PageImage({ word, title, line, field, path }: { word: string; title: string; line: string; field?: string; path: string }) {
  const shown = clip(title, 60);
  return (
    <div style={FRAME}>
      <Meta word={word} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36, fontFamily: SANS, fontWeight: 700, fontSize: shown.length <= 18 ? 132 : shown.length <= 32 ? 96 : 68, lineHeight: 1, letterSpacing: "-0.045em", color: PAPER }}>
          {field && <span style={{ width: 44, height: 44, borderRadius: 22, background: fieldHex(field), flexShrink: 0 }} />}
          {shown}
        </div>
        {line && <div style={{ marginTop: 30, fontFamily: SANS, fontSize: 32, lineHeight: 1.35, color: SOFT, maxWidth: 940 }}>{clip(line, 130)}</div>}
      </div>
      <Footer path={path} />
    </div>
  );
}

// One statement from inside a paper, as a card: what it's called, the statement itself, and who proved it where.
// `statement` is plain text (math already turned into unicode: lib/tex/plain.ts). `display`: an equation, centered.
export function TheoremImage({ label, statement, display, field, author, paper, path, year }: { label: string; statement: string; display?: boolean; field: string; author: string; paper: string; path: string; year: string }) {
  const shown = clip(statement, 400);
  const size = display ? (shown.length <= 40 ? 72 : shown.length <= 90 ? 54 : 40) : shown.length <= 110 ? 50 : shown.length <= 200 ? 42 : shown.length <= 300 ? 35 : 30;
  return (
    <div style={FRAME}>
      <Meta word={display ? "\\equation" : "\\theorem"} field={field} right={year} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        {label && <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 40, letterSpacing: "-0.02em", color: PAPER }}>{label}</div>}
        <div style={{ marginTop: label ? 18 : 0, fontFamily: SERIF, fontStyle: display ? "normal" : "italic", fontSize: size, lineHeight: 1.3, color: PAPER }}>{shown}</div>
        <div style={{ marginTop: 26, fontFamily: SANS, fontSize: 28, color: SOFT }}>{clip(`${author}, in “${paper}”`, 90)}</div>
      </div>
      <Footer path={path} />
    </div>
  );
}

// The site itself (Discover, the about page, anything without its own picture): its first line, and the rose in dots,
// each petal in the colors of two fields.
const ROSE = Array.from({ length: 300 }, (_, i) => {
  const t = (i / 300) * Math.PI;
  const r = Math.cos(5 * t);
  return { x: 250 + 236 * r * Math.cos(t), y: 250 - 236 * r * Math.sin(t), color: fieldHex(FIELDS[Math.floor(((i / 300) * 10 + 0.5) % 10) % FIELDS.length]) };
});
export function SiteImage() {
  return (
    <div style={{ ...FRAME, position: "relative" }}>
      <svg width="500" height="500" viewBox="0 0 500 500" style={{ position: "absolute", right: 40, top: 40 }}>
        {ROSE.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={i % 3 === 0 ? 3.4 : 2} fill={p.color} />
        ))}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", fontFamily: SANS, fontWeight: 700, fontSize: 118, lineHeight: 0.95, letterSpacing: "-0.05em", color: PAPER }}>
        <span>every idea</span>
        <span>starts as</span>
        <span>a point.</span>
      </div>
      <Footer path="locus.pub" />
    </div>
  );
}
