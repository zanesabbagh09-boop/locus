"use client";

import { useEffect, useState } from "react";
import DotFrame from "@/components/dots/DotFrame";
import DotTimeline from "@/components/dots/DotTimeline";
import { diffLines, listVersions, versionSources, type DiffLine, type PaperVersion } from "@/lib/publications/versions";
import Rose from "@/components/Rose";
import { tickHere, whenFull } from "@/lib/date";
import When from "@/components/When";

// A paper's history: every version it's had as a dot on a line of time, what its author said changed, each
// version's own PDF, and what changed in the source between any version and the one before it. Shown once a paper
// has a second version. However many versions there are, the line draws the latest DOTS of them and the list opens
// with the latest ROWS; the rest are a press away.

const DOTS = 24;
const ROWS = 4;
const MORE = 20; // how many older versions one press adds
const CONTEXT = 2; // unchanged lines kept around each change

// Only the changes, with a little of what's around them.
function hunks(lines: DiffLine[]): (DiffLine | null)[] {
  const keep = lines.map(() => false);
  lines.forEach((line, i) => {
    if (line.kind === "same") return;
    for (let k = Math.max(0, i - CONTEXT); k <= Math.min(lines.length - 1, i + CONTEXT); k++) keep[k] = true;
  });
  const out: (DiffLine | null)[] = [];
  lines.forEach((line, i) => {
    if (keep[i]) out.push(line);
    else if (out.length && out[out.length - 1] !== null) out.push(null); // a gap
  });
  return out;
}

export default function PaperHistory({
  paperId,
  updatedAt,
  color,
  sample,
  className = "",
}: {
  paperId: string;
  updatedAt: number;
  color: string; // the paper's field color: its dots
  sample?: PaperVersion[]; // made-up versions (?demo, in development): shown in place of the paper's own
  className?: string;
}) {
  const [read, setRead] = useState<PaperVersion[]>([]);
  const [shown, setShown] = useState(ROWS); // how many rows are listed: the latest few, then a screenful more at a time
  const [diff, setDiff] = useState<{ version: number; lines: (DiffLine | null)[]; added: number; removed: number } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    listVersions(paperId)
      .then((list) => !cancelled && setRead(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paperId, updatedAt, sample]);

  const versions = sample ?? read;
  const latest = versions[versions.length - 1];
  // (one version, or a paper from before versions were kept: one line, so its date's link still has somewhere to go)
  if (!latest || latest.version < 2)
    return updatedAt ? (
      <section id="history" aria-label="Versions" className={`${className} scroll-mt-20`}>
        <p className="locus-hair locus-meta flex flex-wrap gap-x-6 pt-5 text-muted">
          <span className="locus-eyebrow">versions</span>
          <span>% one so far, <When at={updatedAt} /></span>
        </p>
      </section>
    ) : null;
  const compare = async (version: number) => {
    if (diff?.version === version) return setDiff(null);
    setBusy(version);
    try {
      const sources = await versionSources(paperId, [version - 1, version]);
      const lines = diffLines(sources[version - 1] ?? "", sources[version] ?? "");
      setDiff({ version, lines: hunks(lines), added: lines.filter((l) => l.kind === "new").length, removed: lines.filter((l) => l.kind === "gone").length });
    } catch {
      setDiff(null);
    } finally {
      setBusy(null);
    }
  };
  const kept = new Set(versions.map((v) => v.version));
  const dots = versions.slice(-DOTS);
  const from = dots[0].createdAt;
  const to = Math.max(now, latest.createdAt);
  const newestFirst = [...versions].reverse();
  const rows = newestFirst.slice(0, shown);
  const count = `${versions.length} ${versions.length === 1 ? "version" : "versions"}`;

  return (
    <section id="history" aria-labelledby="history-head" className={`${className} scroll-mt-20`}>
      <div className="locus-hair locus-grid gap-y-8 pt-10">
        <div className="col-span-12 lg:col-span-4">
          <h2 id="history-head" className="locus-eyebrow">
            history{sample && " (sample)"}
          </h2>
          <p className="locus-title mt-4">v{latest.version}</p>
        </div>
        <DotFrame className="col-span-12 lg:col-span-8" caption={dots.length < versions.length ? `the last ${dots.length} of ${count}` : count}>
          <DotTimeline
            rows={[{ key: "v", label: "", color, text: "var(--color-soft)" }]}
            items={dots.map((v) => ({ id: String(v.version), row: "v", at: v.createdAt, title: `v${v.version}, ${whenFull(v.createdAt)}${v.note ? `: ${v.note}` : ""}`, href: sample ? undefined : v.pdfUrl }))}
            from={from}
            to={to}
            ticks={[
              { at: from, label: tickHere(from) },
              { at: to, label: "today" },
            ]}
            label={`${count} of this paper, from ${whenFull(from)} to today`}
          />
        </DotFrame>
      </div>

      <ol className="mt-8 border-b border-rule">
        {rows.map((v) => (
          <li key={v.version} className="border-t border-rule py-1">
            <p className="locus-meta flex min-h-10 flex-wrap items-center gap-x-4 text-muted">
              <span className={`w-10 ${v === latest ? "text-paper" : "text-soft"}`}>v{v.version}</span>
              <When at={v.createdAt} />
              {v.note && <span className="min-w-0 font-sans text-[16px] text-soft">“{v.note}”</span>}
              <span className="ml-auto flex flex-wrap items-center gap-x-4">
                {kept.has(v.version - 1) && !sample && (
                  <button type="button" onClick={() => compare(v.version)} disabled={busy !== null} aria-expanded={diff?.version === v.version} className="inline-flex min-h-10 items-center gap-2 text-soft underline decoration-current/40 underline-offset-4 hover:text-paper hover:decoration-current">
                    {busy === v.version ? (
                      <>
                        <Rose label={null} /> comparing
                      </>
                    ) : diff?.version === v.version ? (
                      "hide what changed"
                    ) : (
                      `what changed since v${v.version - 1}`
                    )}
                  </button>
                )}
                {sample ? (
                  <span className="text-soft">its pdf</span>
                ) : (
                  <a href={v.pdfUrl} className="locus-link">
                    its pdf
                  </a>
                )}
              </span>
            </p>
            {diff?.version === v.version && (
              <div className="mt-3 max-h-[420px] overflow-auto border border-rule py-2 font-mono text-[12px] leading-5">
                <p className="px-3 pb-1 text-muted">
                  % +{diff.added} −{diff.removed} lines of source
                  {diff.added + diff.removed === 0 && ": the source is the same (the design or the figures changed)"}
                </p>
                {diff.lines.map((line, i) =>
                  line === null ? (
                    <p key={i} className="px-3 text-muted">
                      ⋯
                    </p>
                  ) : (
                    <p key={i} className={`whitespace-pre-wrap px-3 [overflow-wrap:anywhere] ${line.kind === "new" ? "bg-panel text-paper" : line.kind === "gone" ? "text-muted line-through" : "text-muted"}`}>
                      <span aria-hidden="true" className="mr-2 inline-block w-3 select-none text-center no-underline">
                        {line.kind === "new" ? "+" : line.kind === "gone" ? "−" : ""}
                      </span>
                      {line.text || " "}
                    </p>
                  ),
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
      {/* the rest, a screenful at a time */}
      <p className="locus-meta mt-1 flex flex-wrap items-center gap-x-6 text-muted">
        {shown < versions.length && (
          <button type="button" onClick={() => setShown(shown + MORE)} className="locus-link">
            {Math.min(MORE, versions.length - shown)} older <span aria-hidden="true">↓</span>
          </button>
        )}
        {shown > ROWS && (
          <button type="button" onClick={() => setShown(ROWS)} className="locus-link">
            only the latest {ROWS} <span aria-hidden="true">↑</span>
          </button>
        )}
        {shown < versions.length && <span>% {shown} of {count}</span>}
        {!kept.has(1) && <span>% v1 predates versions</span>}
      </p>
    </section>
  );
}
