// npm run taste: what Zane has said no to (TASTE.md), looked for in the code. It only finds what a pattern can find: the
// rest is read in TASTE.md and seen in a screenshot. Every finding is a file, a line and the rule it breaks.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = [...walk("app"), ...walk("components")].filter((f) => f.endsWith(".tsx") && !f.startsWith(join("app", "dev")));

// (arrows that mean a direction or a key, not "go here")
const REAL_ARROWS = ["components/ChemistryPanel.tsx", "components/PhysicsPanel.tsx", "components/PaperPages.tsx", "components/PaperPresent.tsx"];
const wordsOf = (line) => line.replace(/\{\/\*.*?\*\/\}/g, "").replace(/(^|\s)\/\/.*$/, "").replace(/^\s*\*.*$/, "");

const found = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  const say = (n, rule) => found.push(`${file}:${n + 1}  ${rule}`);
  let comment = false;
  lines.forEach((raw, n) => {
    if (/^\s*(\{?\/\*)/.test(raw)) comment = true;
    const line = comment ? "" : wordsOf(raw);
    if (/\*\//.test(raw)) comment = false;
    if (/[→←↗➜]/.test(line) && !REAL_ARROWS.includes(file.replaceAll("\\", "/"))) say(n, "no arrows on links or buttons");
    if (/ · |>·|·</.test(line)) say(n, "no dots between words: a comma, a colon or a line of its own");
    if (/border-l-[24]|border-l\b.*borderColor/.test(line)) say(n, "no colored or heavy left borders");
    if (/locus-below|IntersectionObserver[^]*opacity|animate-fade/.test(line)) say(n, "nothing fades in as you scroll");
    if (/drop-shadow|blur-\[|shadow-\[0_0_[1-9]/.test(line)) say(n, "no glows");
    if (/shadow-\[0_[1-9]/.test(line)) say(n, "no shadows");
    if (/text-\[(?:[89]|1[0-2])(?:\.\d+)?px\]|\btext-xs\b/.test(line)) say(n, "nothing smaller than 13px");
    if (/>[^<{]*\b(simply|seamless|effortless|endorse)\b[^<{]*</i.test(line)) say(n, "a word he doesn't use");
    if (/className="[^"]*\buppercase\b[^"]*\btracking-/.test(line) && !/TheoremCard|RefereeReports|ProblemsPage/.test(file)) say(n, "no tiny spaced capitals (a stamp or a theorem card's header only)");
    // a small label right over a page's title
    if (/<p className="locus-eyebrow/.test(line)) {
      const next = lines.slice(n + 1, n + 9).join("\n");
      const h = next.search(/<h[12]\b/);
      if (/<Link\b/.test(next.slice(0, Math.max(0, h)))) return; // (the way back up: a link, not a label)
      if (h >= 0 && !/<(p|section|ul|ol|dl|div|article)\b/.test(next.slice(0, h))) say(n, "no eyebrow over a heading");
    }
  });
}

if (found.length) {
  console.error(found.join("\n"));
  console.error(`\n${found.length} against TASTE.md`);
  process.exit(1);
}
console.log(`taste: ${files.length} files, nothing against TASTE.md that a pattern can see`);
