// Probability distributions and simple statistics for graphs.
import type { DistributionName } from "./types";

// ---------- special functions ----------

// ln Γ(z) by the Lanczos approximation (about 15 correct digits). Γ extends the factorial: Γ(n) = (n − 1)!
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
export function logGamma(z: number): number {
  if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - logGamma(1 - z); // reflection formula
  z -= 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

// erf(x), Abramowitz & Stegun 7.1.26 (error below 1.5 × 10⁻⁷: far finer than a pixel).
function erf(x: number): number {
  const sign = Math.sign(x);
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - poly * Math.exp(-ax * ax));
}
const phi = (z: number) => Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI); // the standard bell curve
const Phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2)); // the area under it, left of z

// ---------- distributions ----------

type ParamSpec = { key: string; label: string; default: number };
export const DISTRIBUTIONS: Record<DistributionName, { label: string; discrete: boolean; params: ParamSpec[] }> = {
  normal: { label: "Normal (bell curve)", discrete: false, params: [{ key: "mu", label: "mean μ", default: 0 }, { key: "sigma", label: "std dev σ", default: 1 }] },
  "skew-normal": {
    label: "Skewed normal",
    discrete: false,
    params: [{ key: "xi", label: "location ξ", default: 0 }, { key: "omega", label: "spread ω", default: 1.5 }, { key: "alpha", label: "skew α (− left, + right)", default: 4 }],
  },
  gamma: { label: "Gamma", discrete: false, params: [{ key: "k", label: "shape k", default: 2 }, { key: "theta", label: "scale θ", default: 1 }] },
  exponential: { label: "Exponential", discrete: false, params: [{ key: "lambda", label: "rate λ", default: 1 }] },
  lognormal: { label: "Log-normal", discrete: false, params: [{ key: "mu", label: "μ (of ln x)", default: 0 }, { key: "sigma", label: "σ (of ln x)", default: 0.5 }] },
  t: { label: "Student's t", discrete: false, params: [{ key: "nu", label: "degrees of freedom ν", default: 5 }] },
  "chi-square": { label: "Chi-square", discrete: false, params: [{ key: "k", label: "degrees of freedom k", default: 3 }] },
  beta: { label: "Beta (x from 0 to 1)", discrete: false, params: [{ key: "a", label: "α", default: 2 }, { key: "b", label: "β", default: 5 }] },
  uniform: { label: "Uniform", discrete: false, params: [{ key: "a", label: "from a", default: 0 }, { key: "b", label: "to b", default: 1 }] },
  binomial: { label: "Binomial (counts)", discrete: true, params: [{ key: "n", label: "trials n", default: 10 }, { key: "p", label: "chance p", default: 0.5 }] },
  poisson: { label: "Poisson (counts)", discrete: true, params: [{ key: "lambda", label: "average λ", default: 4 }] },
};

// A parameter's value, or its default if missing.
function getter(dist: DistributionName, params: Record<string, number>) {
  return (key: string) => {
    const v = params[key];
    return typeof v === "number" && Number.isFinite(v) ? v : (DISTRIBUTIONS[dist].params.find((q) => q.key === key)?.default ?? NaN);
  };
}

// null if the parameters make sense; otherwise what to fix.
export function distributionProblem(dist: DistributionName, params: Record<string, number>): string | null {
  const v = getter(dist, params);
  const positive = (key: string, name: string) => (v(key) > 0 ? null : `${name} must be bigger than 0`);
  switch (dist) {
    case "normal":
    case "lognormal":
      return positive("sigma", "σ");
    case "skew-normal":
      return positive("omega", "ω");
    case "gamma":
      return positive("k", "k") ?? positive("theta", "θ");
    case "exponential":
      return positive("lambda", "λ");
    case "t":
      return positive("nu", "ν");
    case "chi-square":
      return positive("k", "k");
    case "beta":
      return positive("a", "α") ?? positive("b", "β");
    case "uniform":
      return v("b") > v("a") ? null : "b must be bigger than a";
    case "binomial":
      if (!(Number.isInteger(v("n")) && v("n") >= 0 && v("n") <= 1000)) return "n must be a whole number from 0 to 1000";
      return v("p") >= 0 && v("p") <= 1 ? null : "p must be between 0 and 1";
    case "poisson":
      return v("lambda") > 0 && v("lambda") <= 1000 ? null : "λ must be between 0 and 1000";
  }
}

function gammaPdf(x: number, k: number, theta: number) {
  if (x < 0) return 0;
  if (x === 0) return k === 1 ? 1 / theta : k < 1 ? NaN : 0;
  return Math.exp((k - 1) * Math.log(x) - x / theta - logGamma(k) - k * Math.log(theta));
}

// Height of the curve at x (continuous distributions).
export function pdf(dist: DistributionName, params: Record<string, number>, x: number): number {
  const v = getter(dist, params);
  switch (dist) {
    case "normal":
      return phi((x - v("mu")) / v("sigma")) / v("sigma");
    case "skew-normal": {
      const w = v("omega");
      const z = (x - v("xi")) / w;
      return (2 / w) * phi(z) * Phi(v("alpha") * z);
    }
    case "gamma":
      return gammaPdf(x, v("k"), v("theta"));
    case "exponential":
      return x < 0 ? 0 : v("lambda") * Math.exp(-v("lambda") * x);
    case "lognormal":
      return x <= 0 ? 0 : phi((Math.log(x) - v("mu")) / v("sigma")) / (x * v("sigma"));
    case "t": {
      const nu = v("nu");
      return Math.exp(logGamma((nu + 1) / 2) - logGamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log(1 + (x * x) / nu));
    }
    case "chi-square":
      return gammaPdf(x, v("k") / 2, 2);
    case "beta": {
      const a = v("a");
      const b = v("b");
      if (x <= 0 || x >= 1) return 0;
      return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - (logGamma(a) + logGamma(b) - logGamma(a + b)));
    }
    case "uniform":
      return x >= v("a") && x <= v("b") ? 1 / (v("b") - v("a")) : 0;
    default:
      return NaN; // counts use pmf
  }
}

// Chance of exactly k (discrete distributions).
export function pmf(dist: DistributionName, params: Record<string, number>, k: number): number {
  const v = getter(dist, params);
  if (dist === "binomial") {
    const n = v("n");
    const p = v("p");
    if (k < 0 || k > n) return 0;
    if (p === 0) return k === 0 ? 1 : 0;
    if (p === 1) return k === n ? 1 : 0;
    return Math.exp(logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
  }
  if (dist === "poisson") {
    const l = v("lambda");
    return k < 0 ? 0 : Math.exp(k * Math.log(l) - l - logGamma(k + 1));
  }
  return NaN;
}

// ---------- data ----------

// The smallest "nice" bar width (1, 2, 2.5 or 5 × a power of 10) that is at least raw. Whole numbers skip 2.5.
function niceWidth(raw: number, whole: boolean) {
  const mag = 10 ** Math.floor(Math.log10(raw));
  const steps = whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const w = (steps.find((k) => k * mag >= raw * (1 - 1e-9)) ?? 10) * mag;
  return whole ? Math.max(1, Math.round(w)) : w;
}

// The biggest round step every value is a multiple of (2, 4, 6 → 2; 1.5, 2, 2.5 → 0.5; 0.1, 0.3 → 0.1),
// or null for measurements like 4.137.
function gridStep(v: number[]): number | null {
  const nonzero = v.filter((x) => x !== 0);
  if (nonzero.length === 0) return 1;
  for (const q of [100, 50, 25, 20, 10, 5, 2, 1, 0.5, 0.25, 0.2, 0.1, 0.05, 0.02, 0.01]) {
    if (nonzero.every((x) => Math.abs(x / q - Math.round(x / q)) < 1e-6)) return q;
  }
  return null;
}

const MAX_BARS = 100;

// Raw values → bars. Each bar covers [edge, edge + width); a value right on an edge goes to the bar on its right.
// width: the author's bar width, or missing = automatic:
//   · counts, ratings and rounded readings (values on a grid that repeat: 2, 3, 4, 4, 4) → one bar per value,
//     centered on it
//   · anything else → about log2(n) + 1 bars (Sturges' rule), each a nice width (0.5, 1, 2, 5, 10, …), with edges
//     on round numbers: whole numbers get class edges like 39.5 | 49.5 (the classes 40–49, 50–59, …), other
//     values edges on multiples of the width (4.0 | 4.5 | 5.0)
// density: heights scaled so the total bar area is 1 (so a distribution curve can sit right on top).
export function histogram(values: number[], width: number | undefined, density: boolean) {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length === 0) return null;
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const span = hi - lo;
  const whole = v.every((x) => Number.isInteger(x));
  // edges on round numbers (see above)
  const aligned = (w: number) => {
    const offset = whole && Number.isInteger(w) ? -0.5 : whole ? -w / 2 : 0;
    return Math.floor((lo - offset) / w + 1e-9) * w + offset;
  };
  let w: number;
  let start: number;
  let perValue = false;
  const q = gridStep(v);
  if (typeof width === "number" && Number.isFinite(width) && width > 0) {
    w = span / width > MAX_BARS ? niceWidth(span / MAX_BARS, whole) : width; // too thin to draw: wider bars
    start = aligned(w);
  } else if (span === 0) {
    w = whole ? 1 : niceWidth(Math.abs(lo) / 10, false); // one value: one bar, centered on it
    start = lo - w / 2;
    perValue = true;
  } else if (q !== null && span / q <= 30 && new Set(v).size <= Math.max(6, v.length / 2)) {
    w = q;
    start = lo - q / 2;
    perValue = true;
  } else {
    w = niceWidth(span / Math.ceil(Math.log2(v.length) + 1), whole);
    if (span / w > MAX_BARS) w = niceWidth(span / MAX_BARS, whole);
    start = aligned(w);
  }
  const n = Math.floor((hi - start) / w + 1e-9) + 1;
  const counts = new Array<number>(n).fill(0);
  for (const x of v) counts[Math.min(n - 1, Math.max(0, Math.floor((x - start) / w + 1e-9)))]++;
  return {
    centers: counts.map((_, i) => start + w * (i + 0.5)),
    heights: counts.map((c) => (density ? c / (v.length * w) : c)),
    width: w,
    start, // left edge of the first bar
    end: start + n * w, // right edge of the last
    perValue, // one bar per distinct value
  };
}

// Least-squares line y = slope·x + intercept, and R² (1 = a perfect line).
export function linearFit(points: [number, number][]) {
  const n = points.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [x, y] of points) {
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
  }
  const d = n * sxx - sx * sx;
  if (d === 0) return null; // all x the same: no single line
  const slope = (n * sxy - sx * sy) / d;
  const intercept = (sy - slope * sx) / n;
  const meanY = sy / n;
  let ssTot = 0, ssRes = 0;
  for (const [x, y] of points) {
    ssTot += (y - meanY) ** 2;
    ssRes += (y - (slope * x + intercept)) ** 2;
  }
  return { slope, intercept, r2: ssTot === 0 ? 1 : 1 - ssRes / ssTot };
}

// ---------- ranges and box plots ----------

// P(a < X < b): area under the curve from a to b (Simpson's rule), or the sum of the bars a…b for counts.
export function probabilityBetween(dist: DistributionName, params: Record<string, number>, a: number, b: number): number {
  if (DISTRIBUTIONS[dist].discrete) {
    let sum = 0;
    for (let k = Math.max(0, Math.ceil(a)), n = 0; k <= b && n < 100000; k++, n++) sum += pmf(dist, params, k);
    return Math.min(1, sum);
  }
  if (!(b > a)) return 0;
  const n = 2000; // even, as Simpson's rule needs
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const y = pdf(dist, params, a + i * h);
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * (Number.isFinite(y) ? y : 0);
  }
  return Math.min(1, Math.max(0, (sum * h) / 3));
}

// Quantile by linear interpolation between the two nearest sorted values (the R / Excel default).
function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// The numbers a box plot draws. Whiskers reach the furthest values within 1.5 × IQR of the box (Tukey);
// anything beyond is an outlier dot.
export function boxStats(values: number[]) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const q1 = quantile(v, 0.25);
  const median = quantile(v, 0.5);
  const q3 = quantile(v, 0.75);
  const iqr = q3 - q1;
  const inside = v.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
  return {
    q1,
    median,
    q3,
    low: inside[0] ?? q1,
    high: inside[inside.length - 1] ?? q3,
    outliers: v.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr),
  };
}
