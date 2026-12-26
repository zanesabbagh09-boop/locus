// npx -y tsx qa/world/seed.ts <folder>: what the test world starts with, written to <folder> (fixtures.json and the PDFs).
//
// 10 people, 60 papers over the eight fields, ideas, comments, follows and votes. The words come from what the repo
// already has: each paper's LaTeX is one of the templates (lib/templates) or a test paper, its title, author and abstract
// from the demo's generator (lib/dots/demo.ts). Some also hold a graph, a figure, or cite each other. Every paper is
// compiled with the site's own engine through the editor's wrapper, and read the way publishing reads one. A few drafts
// don't compile, on purpose. PDFs already in the folder are kept, so a second run is quick.
import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321"; // (the site's modules want an address; nothing is asked of it)
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "world-public-key";
import { openBrowser, serve, type Result } from "../../scripts/engine";
import { buildCompileInput } from "../../lib/design/buildCompileInput";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "../../lib/documents/defaults";
import { DAY, idea, paper, person, rng } from "../../lib/dots/demo";
import { FIELDS } from "../../lib/fields";
import { graphToLatex } from "../../lib/graphs/pgf";
import { sanitizeGraph } from "../../lib/graphs/sanitize";
import { TEMPLATES } from "../../lib/templates";
import { excerptFrom } from "../../lib/tex/abstract";
import { extractFragments } from "../../lib/publications/extractFragments";

const PAPERS = 60;
const out = path.resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw new Error("say where: npx -y tsx qa/world/seed.ts <folder>");
mkdirSync(out, { recursive: true });
const root = path.resolve(__dirname, "../..");
const now = Date.now();
const r = rng(20261226);
const iso = (ms: number) => new Date(ms).toISOString();
// The same id every run, so PDFs can be kept.
const uuid = (what: string) => {
  const h = crypto.createHash("sha256").update(what).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// ---------- people ----------
const names: string[] = [];
for (let i = 0; names.length < 10; i++) if (!names.includes(person(i).name)) names.push(person(i).name);
const people = names.map((name, i) => ({ id: uuid(`person ${i}`), name, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.test`, since: now - (300 - i * 25) * DAY }));

// ---------- papers ----------
const sources = [...TEMPLATES.filter((t) => !["cv", "letter"].includes(t.id)).map((t) => ({ source: t.source, design: { ...DEFAULT_DESIGN, ...t.design } })), { source: readFileSync(path.join(root, "scripts/papers/lists.tex"), "utf8"), design: DEFAULT_DESIGN }];
const CURVES = ["sin(x)", "x^2", "exp(-x^2)", "x^3 - x"];
const beforeEnd = (source: string, more: string) => source.replace(/\\end\s*\{document\}/, () => `${more}\n\\end{document}`);
const withPackage = (source: string, line: string) => source.replace(/(\\documentclass[^\n]*\n)/, (m) => `${m}${line}\n`);

const papers = Array.from({ length: PAPERS }, (_, i) => {
  const at = now - (0.3 + (i * i) / 14) * DAY; // a few today, thinning out over most of a year
  const made = paper(i, at, { field: FIELDS[i % FIELDS.length] });
  const author = people[(i * 7) % 10];
  const base = sources[i % sources.length];
  let source = base.source;
  const graph = i % 5 === 0 ? sanitizeGraph({ id: `g${i}`, title: "a curve", xLabel: "x", yLabel: "y", xMin: -3, xMax: 3, yMin: null, yMax: null, legend: false, grid: false, axes: "box", series: [{ kind: "function", expr: CURVES[(i / 5) % CURVES.length], label: "f" }] }) : null;
  if (graph) source = beforeEnd(withPackage(source, "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}"), `\\section{Graph}\n${graphToLatex(graph)}`);
  if (i % 7 === 3) source = beforeEnd(withPackage(source, "\\usepackage{tikz}"), "\\section{Figure}\n\\begin{figure}[h]\\centering\\begin{tikzpicture}\\draw (0,0) circle (1); \\draw[->] (0,0) -- (1,0); \\draw (2,0) rectangle (4,1);\\end{tikzpicture}\\caption{A figure.}\\end{figure}");
  const slug = `${made.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-${uuid(`slug ${i}`).slice(0, 4)}`;
  return { i, id: uuid(`paper ${i}`), documentId: uuid(`draft ${i}`), slug, at, title: made.title, abstract: made.abstract, field: made.field, author, source, design: base.design, graph };
});
// the newer half cite older ones
for (const p of papers.filter((x) => x.i % 2 === 0 && x.i < 40)) {
  const cited = [papers[p.i + 9], papers[p.i + 20]].filter((c) => c && !p.source.includes("thebibliography"));
  if (cited.length) p.source = beforeEnd(withPackage(p.source, "\\usepackage{url}"), `\\begin{thebibliography}{9}\n${cited.map((c, k) => `\\bibitem{ref${k}} ${c.author.name}. \\emph{${c.title}}. \\url{https://locus.pub/p/${c.slug}}`).join("\n")}\n\\end{thebibliography}`);
}
const citesOf = (source: string, own: string) => [...new Set([...source.matchAll(/locus\.pub\/p\/([a-z0-9-]+)/g)].map((m) => m[1]))].filter((s) => s !== own);
const sectionsOf = (source: string) => [...source.matchAll(/\\(?:sub)?section\*?\{([^}]*)\}/g)].map((m) => m[1].trim()).filter(Boolean).slice(0, 60);

async function compileAll() {
  const missing = papers.filter((p) => !existsSync(path.join(out, `${p.id}.pdf`)));
  if (missing.length === 0) return [];
  const site = await serve();
  const browser = await openBrowser();
  const failed: string[] = [];
  try {
    const page = await browser.context.newPage();
    await page.goto(site.origin);
    await page.waitForFunction("window.ready === true");
    await page.evaluate("window.startEngine()");
    for (const p of missing) {
      const input = buildCompileInput(p.source, p.design, { ...DEFAULT_METADATA, title: p.title, author: p.author.name, abstract: p.abstract });
      const said = (await page.evaluate(`window.compile(${JSON.stringify(input)}, true)`)) as Result;
      if (said.pdf) writeFileSync(path.join(out, `${p.id}.pdf`), Buffer.from(said.pdf));
      else failed.push(`${p.i} ${p.title}: ${String(said.error).slice(0, 160)}`);
      process.stdout.write(said.pdf ? "." : "x");
    }
  } finally {
    await browser.close();
    site.close();
  }
  console.log("");
  return failed;
}

// ---------- what they did ----------
const some = <T,>(list: T[], chance: number) => list.filter(() => r() < chance);
const ideas = Array.from({ length: 44 }, (_, k) => {
  const on = k % 4 === 3 ? null : papers[Math.floor(r() * r() * PAPERS)];
  const at = Math.max((on?.at ?? 0) + DAY / 20, now - (0.1 + k * k * 0.06) * DAY);
  const made = idea(k, at, null, on?.field ?? FIELDS[k % FIELDS.length]);
  const who = people[(k * 3 + 1) % 10];
  return { id: uuid(`idea ${k}`), author_id: who.id, author_name: who.name, field: made.field, body: made.body, builds_on: on?.id ?? null, created_at: iso(Math.min(at, now - 60_000)) };
});
const posts = [...papers.map((p) => ({ kind: "paper", id: p.id, by: p.author.id, at: p.at })), ...ideas.map((x) => ({ kind: "idea", id: x.id, by: x.author_id, at: Date.parse(x.created_at) }))];
const between = (at: number) => iso(at + (now - at) * r());
const endorsements = posts.flatMap((p) => some(people.filter((w) => w.id !== p.by), 0.1 + r() * 0.5).map((w) => ({ user_id: w.id, kind: p.kind, target_id: p.id, value: r() < 0.85 ? 1 : -1, created_at: between(p.at) })));
const comments = posts.flatMap((p, k) => (k % 3 ? [] : some(people, 0.2).map((w, n) => ({ id: uuid(`comment ${k} ${n}`), kind: p.kind, target_id: p.id, author_id: w.id, reply_to: null, body: idea(k + n, now, null, "Other").body, created_at: between(p.at) }))));
const follows = people.flatMap((a, i) => some(people.filter((b) => b !== a), 0.35 + (i % 3) * 0.1).map((b) => ({ follower_id: a.id, followee_id: b.id, created_at: iso(now - r() * 100 * DAY) })));
const broken = [
  ["an unclosed brace", (s: string) => beforeEnd(s, "\\section{Broken {brace}")],
  ["a command that isn't one", (s: string) => beforeEnd(s, "\\notacommand{x}")],
  ["an environment left open", (s: string) => beforeEnd(s, "\\begin{itemize}\\item one")],
] as const;

(async () => {
  const failed = await compileAll();
  const good = papers.filter((p) => existsSync(path.join(out, `${p.id}.pdf`)));
  const oldest = [...good].sort((a, b) => a.at - b.at);
  const kept = new Set(good.map((p) => p.id));
  const stands = (kind: string, id: string) => kind !== "paper" || kept.has(id);
  const metadata = (p: (typeof papers)[number]) => ({ title: p.title, author: p.author.name, abstract: p.abstract, field: p.field });
  const rows = {
    users: people.map((p) => ({ id: p.id, email: p.email, raw_user_meta_data: { full_name: p.name }, created_at: iso(p.since) })),
    profiles: people.map((p, i) => ({ id: p.id, display_name: p.name, bio: i % 3 === 2 ? null : `writes about ${FIELDS[i % FIELDS.length].toLowerCase()}.`, updated_at: iso(p.since) })),
    documents: [
      ...good.map((p) => ({ id: p.documentId, owner_id: p.author.id, source: p.source, metadata: metadata(p), design: p.design, graphs: p.graph ? { list: [p.graph], featuredId: p.graph.id } : null, created_at: iso(p.at - DAY), updated_at: iso(p.at) })),
      ...broken.map(([title, damage], k) => ({ id: uuid(`broken ${k}`), owner_id: people[k].id, source: damage(TEMPLATES[0].source), metadata: { ...DEFAULT_METADATA, title: `A draft with ${title}`, author: people[k].name }, design: DEFAULT_DESIGN, graphs: null, created_at: iso(now - 3 * DAY), updated_at: iso(now - DAY) })),
    ],
    publications: oldest.map((p, n) => ({ id: p.id, author_id: p.author.id, author_name: p.author.name, document_id: p.documentId, slug: p.slug, title: p.title, abstract: p.abstract, field: p.field, source: p.source, design: p.design, sections: sectionsOf(p.source), excerpt: excerptFrom(p.source), featured_graph: p.graph, fragments: extractFragments(p.source), pdf_path: `${p.author.id}/${p.id}.pdf`, published_at: iso(p.at), updated_at: iso(p.at), cites: citesOf(p.source, p.slug), photos: [], serial_no: n + 1 })),
    ideas: ideas.filter((x) => !x.builds_on || kept.has(x.builds_on)),
    endorsements: endorsements.filter((e) => stands(e.kind, e.target_id)),
    comments: comments.filter((c) => stands(c.kind, c.target_id)),
    follows,
  };
  const stored = good.map((p) => ({ bucket: "publications", path: `${p.author.id}/${p.id}.pdf`, file: `${p.id}.pdf`, type: "application/pdf" }));
  writeFileSync(path.join(out, "fixtures.json"), JSON.stringify({ rows, stored }));
  console.log(Object.entries(rows).map(([k, v]) => `${v.length} ${k}`).join(", "));
  if (failed.length) console.log(`${failed.length} papers didn't compile and were left out:\n${failed.join("\n")}`);
})();
