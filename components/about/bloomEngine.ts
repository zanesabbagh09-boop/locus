// The flower at the top of the about page, as plain drawing code (no React).
// A few thousand points gather into the locus mark (the rose r = cos 5θ around a centre dot),
// change rule and slide onto the rose r = |cos 4θ|, then lift into a flower with eight petals, one for each field.
// Everything is worked out from the time t, so the same t always draws the same frame
// (that's what lets the page pause it, replay it, or show one still frame).

const TAU = Math.PI * 2;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};
const inOut = (x: number) => {
  const u = clamp01(x);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

// When each part of the story happens (ms from the start).
export const STORY = {
  gather: 0, // dust gathers into the locus mark
  rose: 2600, // the rule changes: points slide onto r = |cos 4θ|
  bloom: 5400, // the rose lifts into three dimensions
  labels: 8400, // field names appear at the petal tips
  done: 9600, // from here on it just breathes and turns
};

// The caption under the flower for each part of the story.
export function storyStep(t: number): 0 | 1 | 2 | 3 {
  return t < STORY.rose ? 0 : t < STORY.bloom ? 1 : t < STORY.labels ? 2 : 3;
}

// Repeatable random numbers, so every visit draws the same flower.
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type BloomColors = {
  fields: string[]; // one per petal, in order around the flower
  text?: string[]; // the field names' colors, if they differ from the petals' (day: deeper, to read on white)
  names: string[]; // the field names written at the petal tips
  accent: string; // the heart of the flower (the locus mark) and its pollen
  bright: string; // the inner petals
  faint: string; // background dust
  ink: string; // the page behind it (a thin halo around the labels, so they read over the petals)
  mono: string; // font family for the labels
  day?: boolean; // the white theme: ink on paper, not light (normal compositing, a little more opaque, no glow)
};

// A post on the flower (Discover): where it sits on its field's petal. draw() writes back where it landed on screen.
export type BloomStar = {
  petal: number;
  u: number; // along the petal: 0 at the heart … 1 at the tip
  v: number; // across it: -1 … 1
  size: number; // radius in px
  alpha: number;
  x: number; // set by draw(): screen position, and closeness (-1 far … 1 near)
  y: number;
  near: number;
};

export type BloomView = {
  yaw: number; // radians added to the flower's turn (dragging it, or leaning toward the pointer)
  pitch: number; // radians added to how far you look down on it (once it's open)
  labels: boolean; // write the field names (off when the canvas is too narrow)
  zoom?: number; // 1 = fits the canvas
  dim?: (petal: number) => number; // 0 … 1 per petal: Discover fades the fields that are filtered out
  stars?: BloomStar[]; // posts, drawn on their petals
};

const PETALS = 8;
const HEART_STEPS = 180; // points along the mark's stroke at the open flower's heart
const MARK_SIZE = 0.68; // the mark's petal tips, as a share of the flower's rose
// Petal shapes. Angle from straight up = base + curl·u² (u: 0 at the heart … 1 at the tip), so the tips curl out.
const OUTER = { length: 1.04, width: 0.44, cup: 0.36, base: 0.86, curl: 0.56 };
const INNER = { length: 0.62, width: 0.3, cup: 0.5, base: 0.34, curl: 0.46 };
const ELEVATION = 0.94; // how far above the flower you look from, once it's open (π/2 = straight down)
const SPIN = TAU / 95_000; // one turn every ~95 s once it's open

// Soft round glows, drawn once per color and reused (much faster than canvas shadows).
const glows = new Map<string, HTMLCanvasElement>();
function glow(color: string) {
  let c = glows.get(color);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const clear = /^#[0-9a-f]{6}$/i.test(color) ? `${color}00` : "transparent"; // same color at 0 alpha: no gray fringe
    grad.addColorStop(0, color);
    grad.addColorStop(0.3, color);
    grad.addColorStop(1, clear);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glows.set(color, c);
  }
  return c;
}

export function makeBloom(total: number) {
  const rand = random(0x10c05);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(TAU * rand());

  const nOut = Math.round(total * 0.7);
  const nIn = Math.round(total * 0.16);
  const nDust = Math.round(total * 0.08);
  const nPollen = Math.max(40, total - nOut - nIn - nDust);
  const perLobe = Math.floor(nOut / PETALS);

  // Outer petals. Each point has a place on its lobe of the rose (s: -1 … 0 at the tip … 1),
  // and a place on the 3D petal: u along it (0 at the heart, 1 at the tip), v across it (-1 … 1).
  const O = {
    s: new Float32Array(perLobe * PETALS),
    v: new Float32Array(perLobe * PETALS),
    dust: new Float32Array(perLobe * PETALS * 3), // where it starts, scattered
    ring: new Float32Array(perLobe * PETALS * 2), // its spot on the mark's stroke: angle, radius
    delay: new Float32Array(perLobe * PETALS), // 0 … 1: when it sets off
    size: new Float32Array(perLobe * PETALS),
    alpha: new Float32Array(perLobe * PETALS),
  };
  for (let j = 0; j < perLobe * PETALS; j++) {
    const lobe = Math.floor(j / perLobe);
    // Spread evenly along the lobe (a little denser near the tip, where the curve turns).
    const k = (j % perLobe) / perLobe;
    const s = Math.sign(k - 0.5 || 1) * Math.pow(Math.abs(2 * k - 1), 0.85);
    O.s[j] = s + (rand() - 0.5) * 0.012;
    // Across the petal: edges and the middle vein drawn more densely, so the shape reads as a drawing.
    const r = rand();
    const across = r < 0.32 ? 1 - rand() * 0.04 : r < 0.44 ? rand() * 0.05 : r < 0.52 ? 0.55 + (rand() - 0.5) * 0.05 : Math.sqrt(rand());
    O.v[j] = (s < 0 ? -1 : 1) * across;
    const theta = (lobe * TAU) / PETALS + (s * Math.PI) / 8;
    const d = 0.1 + Math.sqrt(rand()) * 1.4;
    const a = rand() * TAU;
    O.dust[j * 3] = Math.cos(a) * d;
    O.dust[j * 3 + 1] = (rand() - 0.5) * 1.2;
    O.dust[j * 3 + 2] = Math.sin(a) * d;
    // Its spot on the mark's stroke, r = cos 5φ, with φ half its angle on the flower's rose (the mark's five
    // petals are traced in half a turn), kept as an angle and a radius ≥ 0.
    const phi = theta / 2 + gauss() * 0.004;
    const rho = Math.cos(5 * phi);
    O.ring[j * 2] = phi + (rho < 0 ? Math.PI : 0);
    O.ring[j * 2 + 1] = Math.max(0, Math.abs(rho) * MARK_SIZE + gauss() * 0.008);
    O.delay[j] = rand();
    O.size[j] = 0.9 + rand() * 0.9 + (across > 0.95 ? 0.35 : 0);
    O.alpha[j] = across > 0.95 ? 0.72 + rand() * 0.28 : 0.42 + rand() * 0.4;
  }

  // Inner petals: the mark's center dot, which opens into a smaller, paler ring of petals.
  const I = {
    petal: new Uint8Array(nIn),
    u: new Float32Array(nIn),
    v: new Float32Array(nIn),
    dust: new Float32Array(nIn * 3),
    dot: new Float32Array(nIn * 2), // its spot in the mark's center dot
    delay: new Float32Array(nIn),
    size: new Float32Array(nIn),
    alpha: new Float32Array(nIn),
  };
  for (let j = 0; j < nIn; j++) {
    I.petal[j] = j % PETALS;
    const r = rand();
    I.u[j] = Math.pow(rand(), 0.8);
    I.v[j] = (rand() < 0.5 ? -1 : 1) * (r < 0.45 ? 1 - rand() * 0.05 : rand());
    const d = 0.5 + rand() * 0.8;
    const a = rand() * TAU;
    I.dust[j * 3] = Math.cos(a) * d;
    I.dust[j * 3 + 1] = (rand() - 0.5) * 1.2;
    I.dust[j * 3 + 2] = Math.sin(a) * d;
    const rr = Math.abs(gauss()) * 0.07;
    const aa = rand() * TAU;
    I.dot[j * 2] = Math.cos(aa) * rr;
    I.dot[j * 2 + 1] = Math.sin(aa) * rr;
    I.delay[j] = rand();
    I.size[j] = 0.7 + rand() * 0.8;
    I.alpha[j] = 0.3 + rand() * 0.35;
  }

  // Background dust: faint, slowly drifting.
  const D = { p: new Float32Array(nDust * 3), tw: new Float32Array(nDust), size: new Float32Array(nDust) };
  for (let j = 0; j < nDust; j++) {
    const d = 0.9 + Math.pow(rand(), 0.6) * 1.4;
    const a = rand() * TAU;
    const y = (rand() - 0.5) * 1.6;
    D.p[j * 3] = Math.cos(a) * d;
    D.p[j * 3 + 1] = y;
    D.p[j * 3 + 2] = Math.sin(a) * d;
    D.tw[j] = rand() * TAU;
    D.size[j] = 0.6 + rand() * 0.9;
  }

  // Pollen: drifts up and out of the heart once the flower is open.
  const P = { a: new Float32Array(nPollen), period: new Float32Array(nPollen), off: new Float32Array(nPollen), reach: new Float32Array(nPollen) };
  for (let j = 0; j < nPollen; j++) {
    P.a[j] = rand() * TAU;
    P.period[j] = 3800 + rand() * 4200;
    P.off[j] = rand() * 8000;
    P.reach[j] = 0.25 + rand() * 0.6;
  }

  // A petal's middle line, sampled along its length. One buffer per petal, worked out once per frame.
  const SAMPLES = 24;
  const lines = Array.from({ length: PETALS * 2 + 1 }, () => new Float32Array((SAMPLES + 1) * 3)); // outer, inner, labels
  function spine(line: Float32Array, azimuth: number, length: number, open: (u: number) => number) {
    let x = 0;
    let y = 0;
    let z = 0;
    const ca = Math.cos(azimuth);
    const sa = Math.sin(azimuth);
    line[0] = line[1] = line[2] = 0;
    for (let k = 1; k <= SAMPLES; k++) {
      const a = open((k - 0.5) / SAMPLES); // angle from straight up
      const step = length / SAMPLES;
      x += Math.sin(a) * ca * step;
      y += Math.cos(a) * step;
      z += Math.sin(a) * sa * step;
      line[k * 3] = x;
      line[k * 3 + 1] = y;
      line[k * 3 + 2] = z;
    }
  }
  // A petal is widest a little past halfway, and comes to a soft point.
  const width = (u: number, w: number) => w * Math.pow(Math.sin(Math.PI * Math.pow(clamp01(u), 1.25)), 0.72);
  // One point on a petal (u along, v across), written into out[0..2].
  const at = new Float32Array(3);
  function onPetal(line: Float32Array, azimuth: number, u: number, v: number, w: number, cup: number, open: (u: number) => number) {
    const f = clamp01(u) * SAMPLES;
    const k = Math.min(SAMPLES - 1, Math.floor(f));
    const m = f - k;
    const cx = line[k * 3] + (line[k * 3 + 3] - line[k * 3]) * m;
    const cy = line[k * 3 + 1] + (line[k * 3 + 4] - line[k * 3 + 1]) * m;
    const cz = line[k * 3 + 2] + (line[k * 3 + 5] - line[k * 3 + 2]) * m;
    const a = open(u);
    const ca = Math.cos(azimuth);
    const sa = Math.sin(azimuth);
    const half = width(u, w) * v;
    const lift = cup * width(u, w) * v * v;
    // across = (-sin az, 0, cos az); up from the petal = (-cos az·cos a, sin a, -sin az·cos a)
    at[0] = cx - sa * half - ca * Math.cos(a) * lift;
    at[1] = cy + Math.sin(a) * lift;
    at[2] = cz + ca * half - sa * Math.cos(a) * lift;
  }

  const outerOpens: ((u: number) => number)[] = Array.from({ length: PETALS }, () => () => OUTER.base); // each petal's curl this frame
  const labelsAt: { petal: number; x: number; y: number; w: number; h: number }[] = []; // where the field names were last written (to click them)

  // Camera: turned by spin around the stem, looking down from elevation (π/2 = straight down).
  let cosS = 1;
  let sinS = 0;
  let cosE = 0;
  let sinE = 1;
  let S = 100;
  let cx0 = 0;
  let cy0 = 0;
  const proj = new Float32Array(3); // screen x, screen y, closeness (-1 far … 1 near)
  function project(x: number, y: number, z: number) {
    const x1 = x * cosS - z * sinS;
    const z1 = x * sinS + z * cosS;
    const depth = z1 * cosE + y * sinE;
    const p = 5 / (5 - depth);
    proj[0] = cx0 + x1 * S * p;
    proj[1] = cy0 - (y * cosE - z1 * sinE) * S * p;
    proj[2] = depth;
  }

  // The flower's turn at time t: still until it starts to open, then speeding up gently to a slow spin.
  function spinAt(t: number) {
    const t0 = STORY.bloom;
    const ramp = 3200;
    const swirl = 0.9 * inOut((t - t0) / 3400); // one sweeping turn while it opens
    if (t < t0) return 0.18;
    const e = t - t0;
    const spun = e < ramp ? (SPIN * e * e) / (2 * ramp) : SPIN * (ramp / 2 + e - ramp);
    return 0.18 + swirl + spun;
  }

  function draw(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, view: BloomView, colors: BloomColors) {
    ctx.clearRect(0, 0, w, h);
    const opening = inOut((t - STORY.bloom) / 3200); // 0 = flat rose seen from above, 1 = open flower
    const spin = spinAt(t) + view.yaw;
    // From straight above (the flat rose) down to the open flower's angle; dragging can go from side-on to straight down.
    const elevation = Math.min(Math.PI / 2, Math.max(0.12, Math.PI / 2 - (Math.PI / 2 - ELEVATION + view.pitch) * opening));
    cosS = Math.cos(spin);
    sinS = Math.sin(spin);
    cosE = Math.cos(elevation);
    sinE = Math.sin(elevation);
    S = Math.min(w * 0.42, h * 0.45) * (1 + 0.12 * opening) * (view.zoom ?? 1);
    const grow = Math.min(1.6, Math.max(1, S / 190)); // bigger canvas, slightly bigger points
    cx0 = w / 2;
    cy0 = h / 2 + S * 0.22 * opening; // the open flower is a cup: its heart sits a little below the middle

    // Night: light adds up on a dark page. Day: ink on white, each mark over the last, a little more opaque.
    const day = !!colors.day;
    const ink = day ? 1.6 : 1;
    ctx.globalCompositeOperation = day ? "source-over" : "lighter";

    // Background dust.
    ctx.fillStyle = colors.faint;
    for (let j = 0; j < nDust; j++) {
      const a = 0.12 + 0.12 * Math.sin(t / 900 + D.tw[j]);
      const drift = t * 0.00002;
      const x = D.p[j * 3] * Math.cos(drift) - D.p[j * 3 + 2] * Math.sin(drift);
      const z = D.p[j * 3] * Math.sin(drift) + D.p[j * 3 + 2] * Math.cos(drift);
      project(x, D.p[j * 3 + 1], z);
      ctx.globalAlpha = Math.min(1, (a) * ink);
      ctx.fillRect(proj[0], proj[1], D.size[j] * grow, D.size[j] * grow);
    }

    // A warm glow at the heart, brightest while it's the mark's center dot and once the flower is open.
    const heart = Math.max(smooth((t - 600) / 1400) * (1 - 0.6 * smooth((t - STORY.rose) / 1200)), smooth((t - STORY.bloom - 1500) / 2000));
    if (heart > 0 && !day) {
      project(0, 0.16 * opening, 0);
      const g = glow(colors.accent);
      const r = S * (0.42 - 0.12 * opening);
      ctx.globalAlpha = 0.2 * heart;
      ctx.drawImage(g, proj[0] - r, proj[1] - r, r * 2, r * 2);
    }

    // Outer petals, one color at a time.
    const breath = (i: number) => 0.035 * Math.sin(t / 2100 + i * 0.8);
    for (let lobe = 0; lobe < PETALS; lobe++) {
      const azimuth = (lobe * TAU) / PETALS;
      const b = breath(lobe);
      const open = (u: number) => OUTER.base + b + OUTER.curl * u * u;
      const line = lines[lobe];
      outerOpens[lobe] = open;
      const lit = view.dim ? view.dim(lobe) : 1;
      if (opening > 0) spine(line, azimuth, OUTER.length, open);
      ctx.fillStyle = colors.fields[lobe % colors.fields.length];
      for (let q = 0; q < perLobe; q++) {
        const j = lobe * perLobe + q;
        const s = O.s[j];
        // On the rose: angle and radius of the point's spot on lobe `lobe`.
        const theta = azimuth + (s * Math.PI) / 8;
        const rr = Math.cos((s * Math.PI) / 2);
        let x: number;
        let y = 0;
        let z: number;
        if (t < STORY.rose) {
          // dust → the mark's ring
          const k = smooth((t - O.delay[j] * 700) / 1300);
          const ra = O.ring[j * 2];
          const rd = O.ring[j * 2 + 1];
          x = O.dust[j * 3] + (Math.cos(ra) * rd - O.dust[j * 3]) * k;
          y = O.dust[j * 3 + 1] * (1 - k);
          z = O.dust[j * 3 + 2] + (Math.sin(ra) * rd - O.dust[j * 3 + 2]) * k;
        } else {
          // the ring → the rose, swept around like a plotter drawing r(θ)
          const sweep = ((theta % TAU) + TAU) % TAU;
          const k = inOut((t - STORY.rose - (sweep / TAU) * 900) / 1300);
          const ra = O.ring[j * 2];
          let da = theta - ra;
          da = ((da + Math.PI) % TAU + TAU) % TAU - Math.PI;
          const ang = ra + da * k;
          const rad = O.ring[j * 2 + 1] + (rr - O.ring[j * 2 + 1]) * k;
          x = Math.cos(ang) * rad;
          z = Math.sin(ang) * rad;
          if (opening > 0) {
            // the rose → the open petal: the base lifts first, the tip last
            const u = 1 - Math.abs(s);
            const m = inOut((t - STORY.bloom - 250 - u * 900) / 2300);
            if (m > 0) {
              onPetal(line, azimuth, u, O.v[j], OUTER.width, OUTER.cup, open);
              x += (at[0] - x) * m;
              y += (at[1] - y) * m;
              z += (at[2] - z) * m;
            }
          }
        }
        project(x, y, z);
        const near = proj[2];
        const base = 1 - (1 - smooth((1 - Math.abs(s)) / 0.22)) * 0.75 * opening; // every petal meets at the heart: dim the bases, or it's one hot spot
        ctx.globalAlpha = Math.min(1, (O.alpha[j] * base * lit * (0.55 + 0.45 * clamp01(0.5 + near * 0.6))) * ink);
        const sz = O.size[j] * grow * (1 + near * 0.18);
        ctx.fillRect(proj[0] - sz / 2, proj[1] - sz / 2, sz, sz);
      }
    }

    // Inner petals: the center dot until the flower opens, then a paler cup of petals around the heart.
    ctx.fillStyle = colors.bright;
    const innerOpen = inOut((t - STORY.bloom - 700) / 2600);
    const innerAngle = (petal: number) => {
      const b = breath(petal + 3) * 0.6;
      return (u: number) => INNER.base + b + INNER.curl * u * u;
    };
    const innerOpens = Array.from({ length: PETALS }, (_, petal) => innerAngle(petal));
    if (innerOpen > 0) for (let petal = 0; petal < PETALS; petal++) spine(lines[PETALS + petal], ((petal + 0.5) * TAU) / PETALS, INNER.length, innerOpens[petal]);
    for (let j = 0; j < nIn; j++) {
      const petal = I.petal[j];
      const azimuth = ((petal + 0.5) * TAU) / PETALS;
      let x: number;
      let y = 0;
      let z: number;
      const k = smooth((t - 300 - I.delay[j] * 800) / 1300);
      x = I.dust[j * 3] + (I.dot[j * 2] - I.dust[j * 3]) * k;
      y = I.dust[j * 3 + 1] * (1 - k);
      z = I.dust[j * 3 + 2] + (I.dot[j * 2 + 1] - I.dust[j * 3 + 2]) * k;
      if (innerOpen > 0) {
        onPetal(lines[PETALS + petal], azimuth, I.u[j], I.v[j], INNER.width, INNER.cup, innerOpens[petal]);
        const m = inOut(innerOpen * 1.15 - I.u[j] * 0.15);
        x += (at[0] - x) * m;
        y += (at[1] - y) * m;
        z += (at[2] - z) * m;
      }
      project(x, y, z);
      const base = 1 - (1 - smooth(I.u[j] / 0.25)) * 0.7 * innerOpen;
      ctx.globalAlpha = Math.min(1, (I.alpha[j] * base * (0.6 + 0.4 * clamp01(0.5 + proj[2] * 0.6)) * (t < STORY.bloom ? 1.25 : 1)) * ink);
      const sz = I.size[j] * grow;
      ctx.fillRect(proj[0] - sz / 2, proj[1] - sz / 2, sz, sz);
    }

    // Posts: glowing points resting on their petals.
    if (view.stars) {
      for (const star of view.stars) {
        if (opening <= 0.02) {
          star.x = star.y = NaN;
          continue;
        }
        const azimuth = (star.petal * TAU) / PETALS;
        onPetal(lines[star.petal], azimuth, star.u, star.v, OUTER.width, OUTER.cup, outerOpens[star.petal]);
        project(at[0], at[1] + 0.012, at[2]);
        star.x = proj[0];
        star.y = proj[1];
        star.near = proj[2];
        const a = star.alpha * opening * (view.dim ? view.dim(star.petal) : 1) * (0.6 + 0.4 * clamp01(0.5 + proj[2] * 0.6));
        const color = colors.fields[star.petal % colors.fields.length];
        const r = star.size * (1 + proj[2] * 0.15);
        ctx.globalAlpha = Math.min(1, (a * 0.55) * ink);
        ctx.drawImage(glow(color), star.x - r * 3.4, star.y - r * 3.4, r * 6.8, r * 6.8);
        ctx.globalAlpha = Math.min(1, (a) * ink);
        ctx.fillStyle = colors.bright;
        ctx.beginPath();
        ctx.arc(star.x, star.y, r * 0.62, 0, TAU);
        ctx.fill();
      }
    }

    // The heart: the locus mark itself, small, once the flower has opened around it.
    const mark = smooth((t - STORY.bloom - 1800) / 1600);
    if (mark > 0) {
      // its rose, r = cos 5φ, as one stroke (φ over half a turn draws all five petals), and its centre dot
      const r0 = 0.1;
      const yH = 0.06;
      const turn = t * 0.00018;
      ctx.globalAlpha = Math.min(1, (0.85 * mark) * ink);
      ctx.strokeStyle = colors.accent;
      ctx.fillStyle = colors.accent;
      ctx.lineWidth = Math.max(0.8, 0.0045 * S);
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let k = 0; k <= HEART_STEPS; k++) {
        const phi = (k / HEART_STEPS) * Math.PI;
        const r = r0 * Math.cos(5 * phi);
        project(Math.cos(phi + turn) * r, yH, Math.sin(phi + turn) * r);
        if (k === 0) ctx.moveTo(proj[0], proj[1]);
        else ctx.lineTo(proj[0], proj[1]);
      }
      ctx.closePath();
      ctx.stroke();
      project(0, yH, 0);
      ctx.beginPath();
      ctx.arc(proj[0], proj[1], Math.max(0.8, 0.012 * S), 0, TAU);
      ctx.fill();
    }

    // Pollen.
    const pollen = smooth((t - STORY.bloom - 2600) / 2000);
    if (pollen > 0) {
      ctx.fillStyle = colors.accent;
      for (let j = 0; j < nPollen; j++) {
        const life = ((t + P.off[j]) % P.period[j]) / P.period[j];
        const a = P.a[j] + life * 1.6;
        const r = 0.06 + life * P.reach[j];
        project(Math.cos(a) * r, 0.12 + life * 0.85, Math.sin(a) * r);
        ctx.globalAlpha = Math.min(1, (Math.sin(Math.PI * life) * 0.55 * pollen) * ink);
        ctx.fillRect(proj[0], proj[1], 1.3 * grow, 1.3 * grow);
      }
    }

    // Field names at the petal tips: front ones bright, back ones dim.
    const named = smooth((t - STORY.labels) / 1100);
    labelsAt.length = 0;
    if (view.labels && named > 0) {
      ctx.globalCompositeOperation = "source-over";
      ctx.font = `11.5px ${colors.mono}`;
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeStyle = colors.ink;
      for (let lobe = 0; lobe < PETALS; lobe++) {
        const azimuth = (lobe * TAU) / PETALS;
        const b = breath(lobe);
        const open = (u: number) => OUTER.base + b + OUTER.curl * u * u;
        const line = lines[PETALS * 2];
        spine(line, azimuth, OUTER.length * 1.1, open);
        onPetal(line, azimuth, 1, 0, 0, 0, open);
        project(at[0], at[1] + 0.04, at[2]);
        const [x, y, near] = proj;
        const side = x - cx0;
        ctx.textAlign = side < -S * 0.25 ? "right" : side > S * 0.25 ? "left" : "center";
        const label = colors.names[lobe % colors.names.length];
        const tw = ctx.measureText(label).width;
        let lx = x;
        if (ctx.textAlign === "right") lx = Math.max(tw + 4, x);
        else if (ctx.textAlign === "left") lx = Math.min(w - tw - 4, x);
        else lx = Math.min(w - tw / 2 - 4, Math.max(tw / 2 + 4, x));
        labelsAt.push({ petal: lobe, x: ctx.textAlign === "right" ? lx - tw : ctx.textAlign === "left" ? lx : lx - tw / 2, y: y - 9, w: tw, h: 18 });
        ctx.globalAlpha = named * (day ? 0.85 + 0.15 * clamp01(0.5 + near * 0.9) : 0.5 + 0.5 * clamp01(0.5 + near * 0.9)) * (view.dim ? 0.35 + 0.65 * view.dim(lobe) : 1); // (day: words fade less, faded color on white stops reading)
        ctx.strokeText(label, lx, y);
        ctx.fillStyle = (colors.text ?? colors.fields)[lobe % colors.fields.length];
        ctx.fillText(label, lx, y);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  return { draw, labelsAt, count: perLobe * PETALS + nIn + nDust + nPollen };
}
