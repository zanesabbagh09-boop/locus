import { PRESETS, fbdShapes } from "../lib/physics/fbd";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const box = (name: string) => {
  const s = fbdShapes({ ...PRESETS[0].body, name }).find((x) => x.t === "poly");
  return s && s.t === "poly" ? s.pts[1][0] : NaN; // the bottom-right corner's x = the half-width
};

check("$m$ keeps a square box (half-width 0.5)", near(box("$m$"), 0.5), String(box("$m$")));
check("a long name widens the box: 'mass' → 0.11·4 + 0.25 = 0.69", near(box("mass"), 0.69), String(box("mass")));
const n = fbdShapes({ ...PRESETS[0].body, name: "mass" }).find((x) => x.t === "arrow");
check("N still leaves the top edge of the wider box", n?.t === "arrow" && near(n.from[1], 0.5), JSON.stringify(n));
const dot = fbdShapes({ ...PRESETS[4].body, name: "ball" }).find((x) => x.t === "text");
check("point + only mg (270°): name goes in the gap, at 90° (above)", dot?.t === "text" && dot.angle === 90, JSON.stringify(dot));
const both = fbdShapes({ ...PRESETS[0].body, shape: "dot", name: "m" }).find((x) => x.t === "text");
check("point + up and down arrows: name goes to the side", both?.t === "text" && (both.angle === 180 || both.angle === 0), JSON.stringify(both));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
