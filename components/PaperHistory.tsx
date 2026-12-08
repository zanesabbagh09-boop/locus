"use client";

import { useEffect, useState } from "react";
import { HINT } from "@/components/panelUi";
import { diffLines, listVersions, versionSources, type DiffLine, type PaperVersion } from "@/lib/publications/versions";

// A paper's history: every version it's had, what its author said changed, each version's own PDF, and
// what changed in the source between any version and the one before it. Shown once a paper has a second version.

const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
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

export default function PaperHistory({ paperId, updatedAt }: { paperId: string; updatedAt: number }) {
  const [versions, setVersions] = useState<PaperVersion[]>([]);
  const [open, setOpen] = useState(false);
  const [diff, setDiff] = useState<{ version: number; lines: (DiffLine | null)[]; added: number; removed: number } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    listVersions(paperId)
      .then((list) => !cancelled && setVersions(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paperId, updatedAt]);

  const latest = versions[versions.length - 1];
  if (!latest || latest.version < 2) return null;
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

  return (
    <div className="mt-5 border-l-2 border-rule-strong pl-4 font-mono text-[12.5px]">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-faint">
        <span className="text-paper">v{latest.version}</span>
        <span>{shortDate(latest.createdAt)}</span>
        {latest.note && <span className="font-serif text-[15.5px] italic text-soft">“{latest.note}”</span>}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-accent underline-offset-4 hover:underline">
          {open ? "hide the history" : `the history (${versions.length} ${versions.length === 1 ? "version" : "versions"}) ›`}
        </button>
      </p>
      {open && (
        <ol className="mt-3 flex flex-col gap-2">
          {[...versions].reverse().map((v) => (
            <li key={v.version}>
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-faint">
                <span className={v === latest ? "text-paper" : "text-soft"}>v{v.version}</span>
                <span>{shortDate(v.createdAt)}</span>
                {v.note && <span className="font-serif text-[15px] italic text-soft">“{v.note}”</span>}
                <a href={v.pdfUrl} target="_blank" rel="noopener" className="underline-offset-4 hover:text-accent hover:underline">
                  its pdf ↗
                </a>
                {kept.has(v.version - 1) && (
                  <button type="button" onClick={() => compare(v.version)} disabled={busy !== null} aria-expanded={diff?.version === v.version} className="underline-offset-4 hover:text-accent hover:underline">
                    {busy === v.version ? "comparing…" : diff?.version === v.version ? "hide what changed" : `what changed since v${v.version - 1}`}
                  </button>
                )}
              </p>
              {diff?.version === v.version && (
                <div className="mt-2 max-h-[420px] overflow-auto border border-rule bg-panel py-2 text-[12px] leading-5">
                  <p className="px-3 pb-1 text-faint">
                    % <span className="text-[#859900]">+{diff.added}</span> <span className="text-[#dc322f]">−{diff.removed}</span> lines of source
                    {diff.added + diff.removed === 0 && ": the source is the same (the design or the figures changed)"}
                  </p>
                  {diff.lines.map((line, i) =>
                    line === null ? (
                      <p key={i} className="px-3 text-faint">
                        ⋯
                      </p>
                    ) : (
                      <p key={i} className={`whitespace-pre-wrap px-3 [overflow-wrap:anywhere] ${line.kind === "new" ? "bg-[rgba(133,153,0,0.14)] text-paper" : line.kind === "gone" ? "bg-[rgba(220,50,47,0.12)] text-soft line-through decoration-[rgba(220,50,47,0.5)]" : "text-faint"}`}>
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
          {!kept.has(1) && <li className={HINT}>% v1 was published before versions were kept.</li>}
        </ol>
      )}
    </div>
  );
}
