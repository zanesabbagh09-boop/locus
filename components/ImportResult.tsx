"use client";

import { useState } from "react";
import MathText from "@/components/MathText";
import { HINT, Search } from "@/components/panel";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { bibtex, citeKey } from "@/lib/social/cite";
import { lastName, UPRIGHT } from "@/lib/publications/named";
import { SITE_URL } from "@/lib/site";
import Rose from "@/components/Rose";

// In the \references tab: take a result from another paper on locus and state it in yours, attributed.
// It writes the statement where your cursor is (as a quotation, so it needs no packages), with a \cite to
// the paper it's from, and adds that paper to your references. When you publish, the paper you cited
// shows yours under "cited by".

type Result = { key: string; paper: PublicationSummary; env: string; title: string; tex: string };
export type Imported = { latex: string; bibKey: string; bib: string };

function toImport(r: Result): Imported {
  const cite = { title: r.paper.title, authorName: r.paper.authorName, publishedAt: r.paper.publishedAt, slug: r.paper.slug };
  const bibKey = citeKey(cite);
  const year = new Date(r.paper.publishedAt).getFullYear();
  const name = r.title ? `${r.env} (${r.title}; ${lastName(r.paper.authorName)}, ${year} \\cite{${bibKey}})` : `${r.env} (${lastName(r.paper.authorName)}, ${year} \\cite{${bibKey}})`;
  const statement = UPRIGHT.has(r.env) ? r.tex : `\\emph{${r.tex}}`;
  return { latex: `\\begin{quote}\n\\textbf{${name}.} ${statement}\n\\end{quote}\n`, bibKey, bib: bibtex(cite, SITE_URL) };
}

export default function ImportResult({ onImport }: { onImport: (r: Imported) => void }) {
  const [results, setResults] = useState<Result[] | null>(null); // null: not asked for yet
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const papers = await listPublications().catch(() => []);
    setResults(papers.flatMap((paper) => paper.fragments.flatMap((f, k): Result[] => (f.kind === "theorem" ? [{ key: `${paper.id}:${k}`, paper, env: f.env, title: f.title, tex: f.tex }] : []))));
    setLoading(false);
  };
  const q = query.trim().toLowerCase();
  const shown = (results ?? []).filter((r) => !q || `${r.env} ${r.title} ${r.tex} ${r.paper.authorName} ${r.paper.title}`.toLowerCase().includes(q)).slice(0, 30);

  return (
    <div>
      {results === null && (
        <button type="button" onClick={load} disabled={loading} className="locus-control lowercase">
          {loading ? <><Rose label={null} /> opening</> : "browse the results on locus"}
        </button>
      )}
      {results !== null && (
        <>
          <Search label="Search the results" value={query} onChange={setQuery} />
          {results.length === 0 && <p className={`mt-3 ${HINT}`}>% no theorems on locus yet.</p>}
          <ul className="mt-2 divide-y divide-rule">
            {shown.map((r) => (
              <li key={r.key} className="flex items-start gap-4 py-3">
                <p className="min-w-0 flex-1 text-[15px] leading-6 text-soft">
                  <span className="line-clamp-2">
                    <b className="text-paper">{r.env}</b>
                    {r.title && (
                      <>
                        {" "}
                        (<MathText inline text={r.title} />)
                      </>
                    )}
                    <b className="text-paper">.</b> <MathText inline text={r.tex} />
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[13px] text-muted">
                    {r.paper.authorName}, {r.paper.title}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onImport(toImport(r));
                    setDone(r.key);
                    setTimeout(() => setDone((key) => (key === r.key ? null : key)), 1800);
                  }}
                  title="Write it where the cursor is, and add its paper to your references"
                  className="locus-control shrink-0 lowercase"
                >
                  {done === r.key ? "imported ✓" : "import"}
                </button>
              </li>
            ))}
          </ul>
          {results.length > 0 && shown.length === 0 && <p className={`mt-2 ${HINT}`}>% nothing matches that.</p>}
        </>
      )}
    </div>
  );
}
