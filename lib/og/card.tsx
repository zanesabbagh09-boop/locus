// Link-preview images (1200 × 630): what a locus link shows when it's pasted into iMessage, X, Slack, Discord…
// Drawn like the site at night: white on black, a field-colored bar, \paper[field] in typewriter type, the title in
// Computer Modern. Rendered by next/og, which only understands flexbox and plain CSS.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { FIELDS, fieldHex } from "@/lib/fields";
import { MARK_PATH, MARK_VIEWBOX, markWeight } from "@/lib/locusMark";

export const OG_SIZE = { width: 1200, height: 630 };

// (night's tokens, globals.css: a link preview has no theme, so it takes the default one)
const INK = "#000000";
const PAPER = "#ffffff";
const ACCENT = "#ffffff";
const SOFT = "#bdbdbd";
const MUTED = "#9e9e9e";
const FAINT = "#616161";

// The fonts, read once per server. Text first, then the math symbols and the super/subscripts it lacks.
let fonts: Promise<{ name: string; data: Buffer; style: "normal" | "italic"; weight: 400 }[]> | null = null;
export function ogFonts() {
  fonts ??= (async () => {
    const dir = join(process.cwd(), "lib/og/fonts");
    const load = (file: string) => readFile(join(dir, file));
    const [serif, italic, mono, math, scripts] = await Promise.all([
      load("og-serif.ttf"),
      load("og-serif-italic.ttf"),
      load("og-mono.ttf"),
      load("og-math.otf"),
      load("og-scripts.ttf"),
    ]);
    return [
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
const MONO = "Mono, Math, Scripts";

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
        <Mark size={44} color={ACCENT} />
        <span style={{ color: PAPER }}>locus</span>
      </div>
      <span style={{ color: FAINT }}>{path}</span>
    </div>
  );
}

// A paper: \paper[field] · date, the title, who wrote it, the start of the abstract, and where it lives.
export function PaperImage({ title, field, author, date, summary, path }: { title: string; field: string; author: string; date: string; summary: string; path: string }) {
  const color = fieldHex(field);
  const shown = clip(title || "Untitled", 150);
  const size = shown.length <= 40 ? 76 : shown.length <= 72 ? 62 : shown.length <= 110 ? 52 : 44;
  const room = size >= 62 ? 150 : size >= 52 ? 110 : 0; // how much abstract fits under it
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: INK }}>
      <div style={{ width: 14, height: "100%", background: color }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "54px 72px 48px 64px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 28 }}>
          <span style={{ display: "flex" }}>
            <span style={{ color: MUTED }}>\paper</span>
            <span style={{ color: FAINT }}>[</span>
            <span style={{ color }}>{field.toLowerCase()}</span>
            <span style={{ color: FAINT }}>]</span>
          </span>
          <span style={{ color: FAINT }}>{date}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ fontFamily: SERIF, fontSize: size, lineHeight: 1.12, color: PAPER }}>{shown}</div>
          <div style={{ marginTop: 26, fontFamily: SERIF, fontStyle: "italic", fontSize: 32, color: SOFT }}>{`by ${author}`}</div>
          {room > 0 && summary && (
            <div style={{ marginTop: 22, fontFamily: SERIF, fontSize: 26, lineHeight: 1.45, color: MUTED }}>{clip(summary, room)}</div>
          )}
        </div>
        <Footer path={path} />
      </div>
    </div>
  );
}

// One statement from inside a paper, as a card: what it's called, the statement itself, and who proved it where.
// `statement` is plain text (math already turned into unicode: lib/tex/plain.ts). `display`: an equation, centered.
export function TheoremImage({ label, statement, display, field, author, paper, path, year }: { label: string; statement: string; display?: boolean; field: string; author: string; paper: string; path: string; year: string }) {
  const color = fieldHex(field);
  const shown = clip(statement, 400);
  const size = display ? (shown.length <= 40 ? 72 : shown.length <= 90 ? 54 : 40) : shown.length <= 110 ? 50 : shown.length <= 200 ? 42 : shown.length <= 300 ? 35 : 30;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: INK }}>
      <div style={{ width: 14, height: "100%", background: color }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "54px 72px 48px 64px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 28 }}>
          <span style={{ display: "flex" }}>
            <span style={{ color: MUTED }}>{display ? "\\equation" : "\\theorem"}</span>
            <span style={{ color: FAINT }}>[</span>
            <span style={{ color }}>{field.toLowerCase()}</span>
            <span style={{ color: FAINT }}>]</span>
          </span>
          <span style={{ color: FAINT }}>{year}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          {label && <div style={{ fontFamily: SERIF, fontSize: 40, color: ACCENT }}>{label}</div>}
          <div style={{ marginTop: label ? 18 : 0, fontFamily: SERIF, fontStyle: display ? "normal" : "italic", fontSize: size, lineHeight: 1.3, color: PAPER }}>
            {shown}
          </div>
          <div style={{ marginTop: 26, fontFamily: SERIF, fontSize: 28, color: SOFT }}>{clip(`— ${author}, in “${paper}”`, 90)}</div>
        </div>
        <Footer path={path} />
      </div>
    </div>
  );
}

// The site itself (Discover, the about page, anything without its own picture).
export function SiteImage() {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: INK, padding: "64px 80px 56px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
        <Mark size={132} color={ACCENT} />
        <span style={{ fontFamily: SERIF, fontSize: 150, color: ACCENT, lineHeight: 1 }}>locus</span>
      </div>
      <div style={{ marginTop: 42, fontFamily: SERIF, fontSize: 46, lineHeight: 1.3, color: PAPER, maxWidth: 960 }}>
        Write, publish, and discover mathematical and academic work.
      </div>
      <div style={{ display: "flex", gap: 28, marginTop: "auto", fontFamily: MONO, fontSize: 28 }}>
        {["\\discover", "\\library", "\\create"].map((cmd, i) => (
          <span key={cmd} style={{ color: i === 2 ? ACCENT : MUTED }}>
            {cmd}
          </span>
        ))}
        <span style={{ marginLeft: "auto", color: FAINT }}>locus.pub</span>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 10, display: "flex" }}>
        {FIELDS.map((f) => fieldHex(f)).map((c) => (
          <div key={c} style={{ flex: 1, background: c }} />
        ))}
      </div>
    </div>
  );
}
