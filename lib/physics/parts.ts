// The parts of a circuit, read out of its circuitikz code so the panel can offer each one with its value. Changing one
// rewrites only its own to[…]; everything else in the code stays as it was written.
//   \draw (0,0) to[battery1, l=$V$] (0,3) to[R, l=$R$] (3,3) -- (3,0) -- (0,0);

export const PARTS: { kind: string; name: string; value: string }[] = [
  { kind: "R", name: "resistor", value: "$R$" },
  { kind: "C", name: "capacitor", value: "$C$" },
  { kind: "L", name: "inductor", value: "$L$" },
  { kind: "battery1", name: "battery", value: "$V$" },
  { kind: "V", name: "voltage source", value: "$V$" },
  { kind: "sV", name: "ac source", value: "$V(t)$" },
  { kind: "nos", name: "switch", value: "$S$" },
  { kind: "D", name: "diode", value: "$D$" },
  { kind: "leD", name: "led", value: "LED" },
  { kind: "ammeter", name: "ammeter", value: "" },
  { kind: "voltmeter", name: "voltmeter", value: "" },
];
const KNOWN = new Set(PARTS.map((p) => p.kind));

export type Part = { kind: string; value: string; start: number; end: number; options: string }; // start, end: inside the [ ]

const LABEL = /,\s*l[_^]?\s*=\s*([^,]*)/;
export function findParts(code: string): Part[] {
  const out: Part[] = [];
  for (const m of code.matchAll(/to\[([^[\]]*)\]/g)) {
    const kind = m[1].split(",")[0].trim();
    if (!KNOWN.has(kind)) continue;
    const start = m.index + 3;
    out.push({ kind, value: (LABEL.exec(m[1])?.[1] ?? "").trim(), start, end: start + m[1].length, options: m[1] });
  }
  return out;
}

export function changePart(code: string, part: Part, next: { kind?: string; value?: string }): string {
  let options = part.options;
  if (next.value !== undefined) {
    const at = LABEL.exec(options);
    if (!next.value) options = options.replace(LABEL, "");
    else if (at) options = options.slice(0, at.index) + at[0].slice(0, at[0].length - at[1].length) + next.value + options.slice(at.index + at[0].length);
    else options = options.replace(/^[^,]*/, (kind) => `${kind}, l=${next.value}`);
  }
  if (next.kind) options = options.replace(/^\s*[^,\s]+/, next.kind);
  return code.slice(0, part.start) + options + code.slice(part.end);
}

// What you see in the box and what's written: "10 kΩ" is $10\,\mathrm{k\Omega}$, "R_1" is $R_1$, a word is itself.
const UNIT = /^([\d.]+)\s*([pnµμumkMG]?)(Ω|Ω|ohms?|F|H|V|A|W|Hz)$/i;
export function writeValue(shown: string): string {
  const text = shown.replace(/,/g, ".").replace(/[[\]]/g, "");
  const t = text.trim();
  const unit = UNIT.exec(t);
  if (unit) {
    const name = /^(Ω|Ω|ohms?)$/i.test(unit[3]) ? "\\Omega" : /^hz$/i.test(unit[3]) ? "Hz" : unit[3].toUpperCase();
    const prefix = /^[µμu]$/.test(unit[2]) ? "\\mu " : unit[2];
    return `$${unit[1]}\\,\\mathrm{${prefix}${name}}$`;
  }
  if (!t || t.includes("$")) return text;
  return /^[A-Za-z]{2,}$/.test(t) || /\s\S/.test(t) ? text : `$${t}$`;
}
export function readValue(written: string): string {
  const m = /^\$([\s\S]*)\$$/.exec(written);
  if (!m || m[1].includes("$")) return written;
  const unit = /^([\d.]+)\\,\\mathrm\{([^{}]*)\}$/.exec(m[1]);
  return unit ? `${unit[1]} ${unit[2].replace("\\mu ", "µ").replace("\\Omega", "Ω")}` : m[1];
}

// One loop: the first part up the left side, the last down the right, the rest along the top. In that shape a part can be
// added or taken out, and the wires follow.
export function readLoop(code: string): string[] | null {
  const parts = [...code.matchAll(/to\[([^[\]]*)\]/g)].map((m) => m[1]);
  return parts.length >= 2 && writeLoop(parts) === code.trim() ? parts : null;
}
export function writeLoop(parts: string[]): string {
  const top = parts.slice(1, -1);
  const width = 3 * Math.max(1, top.length);
  const across = top.length ? top.map((p, i) => ` to[${p}] (${3 * (i + 1)},3)`).join("") : " -- (3,3)";
  return `\\draw (0,0) to[${parts[0]}] (0,3)${across} to[${parts.at(-1)}] (${width},0) -- (0,0);`;
}
export const LOOP_LIMIT = 6;
