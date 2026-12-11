"use client";

import { FIELDS, FIELD_COLORS, fieldSlug } from "@/lib/fields";
import { TOO_CLOSE, derive, distance, resetFieldColors, setFieldColor, useFieldColorsSync, useFieldPicks, type Field } from "@/lib/fieldColors";

// \settings → \fieldcolors: your own color for each field. One pick per field; locus makes a night and a day
// version of it (lib/fieldColors.ts), and the previews show both, each on its own page color, live.

const PRESETS = ["#e5484d", "#f76b15", "#f5b700", "#8ec53f", "#30a46c", "#12a594", "#05a2c2", "#3e8ef7", "#6e56cf", "#ab4aba", "#ff5fa2", "#a0785a"];
const NAMES: Record<string, string> = {
  "#e5484d": "red", "#f76b15": "orange", "#f5b700": "amber", "#8ec53f": "lime", "#30a46c": "green", "#12a594": "teal",
  "#05a2c2": "cyan", "#3e8ef7": "blue", "#6e56cf": "violet", "#ab4aba": "purple", "#ff5fa2": "pink", "#a0785a": "brown",
};

// A petal of the \locus plant, small: points scattered over a lens, thicker down the rib and along the edges
// (the same build as the plant's petals, in miniature). Made once; drawn in whatever color it's given.
const PETAL = (() => {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const width = (u: number) => 0.34 * Math.sin(Math.PI * Math.min(1, u * 1.04)) ** 0.85;
  const at = (u: number, v: number): [number, number] => {
    // base at the lower left, tip at the upper right, a slight curl
    const [x, y] = [4 + 52 * u, 34 - 26 * u - 6 * Math.sin(Math.PI * u) * 0.4];
    const [nx, ny] = [0.45, 0.89]; // across the petal
    return [x + v * 30 * nx, y + v * 30 * ny];
  };
  const dots: { x: number; y: number; r: number; o: number }[] = [];
  for (let i = 0; i < 260; i++) {
    const u = rand() ** 0.7;
    const [x, y] = at(u, (rand() * 2 - 1) * width(u) * 0.96);
    dots.push({ x, y, r: 0.6 + rand() * 0.7, o: 0.45 + 0.45 * rand() });
  }
  for (let i = 0; i < 34; i++) {
    const u = (i + 0.5) / 34;
    for (const side of [-1, 1]) {
      const [x, y] = at(u, side * width(u));
      dots.push({ x, y, r: 0.55, o: 0.75 });
    }
    const [x, y] = at(u, (rand() - 0.5) * 0.02);
    dots.push({ x, y, r: 0.6, o: 0.8 });
  }
  const round = (n: number) => Math.round(n * 100) / 100; // (server and browser agree to the last digit only after rounding)
  return dots.map((d) => ({ x: round(d.x), y: round(d.y), r: round(d.r), o: round(d.o) }));
})();

function Petal({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 64 40" width="64" height="40" aria-hidden="true" className="shrink-0">
      {PETAL.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={color} opacity={d.o} />
      ))}
    </svg>
  );
}

// The field on each page color: night's version on black, day's on white (straight from the CSS variables, so
// it's exactly what the site will show).
function Preview({ field, page }: { field: Field; page: "night" | "day" }) {
  const slug = fieldSlug(field);
  const mark = `var(--field-${slug}-${page})`;
  const text = page === "night" ? mark : `var(--field-${slug}-day-text)`;
  return (
    <span className="flex flex-col gap-1.5 border px-2.5 pb-2 pt-1.5" style={{ background: page === "night" ? "#000" : "#fff", borderColor: page === "night" ? "#262626" : "#d9d9d9" }}>
      <span className="flex items-start justify-between gap-2">
        <Petal color={mark} />
        <span className="font-mono text-[10px] leading-none" style={{ color: page === "night" ? "#9e9e9e" : "#616161" }}>
          {page}
        </span>
      </span>
      <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[12px] leading-none">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: mark }} />
        <span style={{ color: text }}>{field.toLowerCase()}</span>
      </span>
    </span>
  );
}

const Chip = ({ hex }: { hex: string }) => <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full align-[0.05em]" style={{ background: hex }} />;

export default function FieldColorsSettings() {
  const picks = useFieldPicks();
  const sync = useFieldColorsSync();
  const chosen = FIELDS.filter((f) => picks[f]);
  // Each field's two versions as the site will draw them (a field you didn't change: the default palettes,
  // compared by their night color, where they're closest).
  const effective = Object.fromEntries(FIELDS.map((f) => [f, picks[f] ? derive(picks[f] as string) : null])) as Record<Field, ReturnType<typeof derive> | null>;
  const nightOf = (f: Field) => effective[f]?.night ?? FIELD_COLORS[f];
  const dayOf = (f: Field) => effective[f]?.day ?? null;
  const twins = (f: Field) =>
    FIELDS.filter((g) => g !== f && (picks[f] || picks[g])).filter((g) => {
      const near = distance(nightOf(f), nightOf(g)) < TOO_CLOSE;
      const [a, b] = [dayOf(f), dayOf(g)];
      return near || (a && b ? distance(a, b) < TOO_CLOSE : false);
    });

  return (
    <>
      <ul className="flex flex-col divide-y divide-rule border-y border-rule">
        {FIELDS.map((f) => {
          const pick = picks[f];
          const d = effective[f];
          const current = pick ?? FIELD_COLORS[f];
          const same = twins(f);
          return (
            <li key={f} className="grid gap-x-6 gap-y-3 py-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
              <div className="grid grid-cols-2 gap-2">
                <Preview field={f} page="night" />
                <Preview field={f} page="day" />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <label className="relative h-7 w-10 shrink-0 cursor-pointer border border-rule-strong" style={{ background: current }} title="any color">
                    <span className="sr-only">{f.toLowerCase()}: any color</span>
                    <input type="color" value={current} onChange={(e) => setFieldColor(f, e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                  </label>
                  <span className="flex flex-wrap gap-1.5" role="group" aria-label={`${f.toLowerCase()}: ready-made colors`}>
                    {PRESETS.map((hex) => {
                      const on = current === hex;
                      return (
                        <button key={hex} type="button" aria-pressed={on} aria-label={`${f.toLowerCase()}: ${NAMES[hex]}`} title={NAMES[hex]} onClick={() => setFieldColor(f, hex)} className={`h-5 w-5 border transition-transform hover:scale-110 ${on ? "border-accent outline outline-1 outline-offset-1 outline-accent" : "border-transparent"}`} style={{ background: hex }} />
                      );
                    })}
                  </span>
                  <button type="button" disabled={!pick} onClick={() => setFieldColor(f, null)} className="font-mono text-[12px] lowercase text-muted underline-offset-4 transition-colors hover:text-paper hover:underline disabled:opacity-40 disabled:hover:text-muted disabled:hover:no-underline">
                    reset
                  </button>
                </div>
                <p className="font-mono text-[11.5px] leading-5 text-muted">
                  {d ? (
                    <>
                      {pick} → night <Chip hex={d.night} />
                      {d.night === pick ? "as picked" : d.night} · day <Chip hex={d.day} />
                      {d.day === pick ? "as picked" : d.day}
                    </>
                  ) : (
                    "% the default"
                  )}
                </p>
                {d?.nightMoved && (
                  <p className="font-mono text-[11.5px] leading-5 text-hue-yellow">
                    ⚠ too dark to read on black as picked: night shows it lighter, <Chip hex={d.night} />
                    {d.night}.
                  </p>
                )}
                {d?.dayMoved && (
                  <p className="font-mono text-[11.5px] leading-5 text-hue-yellow">
                    ⚠ too light to read on white as picked: day shows it darker, <Chip hex={d.day} />
                    {d.day}.
                  </p>
                )}
                {same.length > 0 && (
                  <p className="font-mono text-[11.5px] leading-5 text-hue-yellow">
                    ⚠ looks almost the same as {same.map((g) => g.toLowerCase()).join(" and ")}: they&apos;ll be hard to tell apart.
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <button type="button" disabled={chosen.length === 0} onClick={resetFieldColors} className="border border-rule px-3 py-1.5 font-mono text-[12.5px] lowercase text-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-rule disabled:hover:text-soft">
          reset all to default
        </button>
        <span role="status" className="font-mono text-[11.5px] leading-5 text-muted">
          {sync === "account"
            ? "% kept on your account: they follow you to every device."
            : sync === "saving"
              ? "% saving to your account…"
              : sync === "unavailable"
                ? "% kept in this browser. your account can't keep them yet."
                : "% kept in this browser. sign in and they follow you to every device."}
        </span>
      </p>
    </>
  );
}
