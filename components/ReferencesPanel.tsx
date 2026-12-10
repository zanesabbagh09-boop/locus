"use client";

import { useMemo } from "react";
import { ERROR, HINT, Heading, SMALL } from "@/components/panelUi";
import ImportResult, { type Imported } from "@/components/ImportResult";
import { BIB_FILE, bibAuthors, bibPlain, citedKeys, parseBibtex, placesBibliography } from "@/lib/references/bibtex";

// The \references tab: the paper's sources, as BibTeX (paste what Google Scholar, a journal or Zotero gives you).
// Each one is listed under the box with a button that cites it where the cursor is; \cite{ in the editor
// offers the same keys. The compiler runs BibTeX and prints the list at the end of the paper, unless the
// source says where it goes with \bibliography{refs}.

const EXAMPLE = `@article{euler1740,
  author  = {Euler, Leonhard},
  title   = {De summis serierum reciprocarum},
  journal = {Commentarii academiae scientiarum Petropolitanae},
  volume  = {7},
  pages   = {123--134},
  year    = {1740}
}`;

export default function ReferencesPanel({ references, onChange, source, onCite, onImport }: { references: string; onChange: (text: string) => void; source: string; onCite: (key: string) => void; onImport?: (r: Imported) => void }) {
  const bib = useMemo(() => parseBibtex(references), [references]);
  const cited = useMemo(() => citedKeys(source), [source]);
  const known = new Set(bib.entries.map((e) => e.key));
  const missing = cited.filter((key) => !known.has(key));
  const placed = placesBibliography(source);
  const count = bib.entries.length;

  return (
    <div className="@container h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <Heading cmd="\references" note={count ? `${count} ${count === 1 ? "source" : "sources"}, ${cited.filter((k) => known.has(k)).length} cited` : "the paper's sources, as BibTeX"} />

        <label className="block">
          <span className="mb-1.5 flex items-baseline justify-between gap-4 font-mono text-[12px] text-muted">
            {BIB_FILE}.bib
            {!references.trim() && (
              <button type="button" className={SMALL} onClick={() => onChange(EXAMPLE)}>
                start from an example
              </button>
            )}
          </span>
          <textarea
            value={references}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            rows={Math.min(22, Math.max(9, references.split("\n").length + 1))}
            placeholder={"@article{key,\n  author = {…},\n  title  = {…},\n  year   = {…}\n}"}
            className="w-full resize-y border border-rule bg-ink px-4 py-3 font-mono text-[13.5px] leading-6 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
          />
        </label>
        <p className={HINT}>
          % paste BibTeX here: Google Scholar&apos;s “cite → BibTeX”, a journal&apos;s “export citation”, or a Zotero export.
          <br />% {placed ? `the list prints where your source says \\bibliography{${BIB_FILE}}.` : `the list prints at the end of the paper. to put it somewhere else, write \\bibliography{${BIB_FILE}} there.`}
        </p>

        {bib.problems.map((problem) => (
          <p key={problem} className={ERROR}>
            fix first: {problem}
          </p>
        ))}
        {missing.length > 0 && (
          <p className={ERROR}>
            cited in the paper, but not here: {missing.map((k) => `\\cite{${k}}`).join(", ")}. they print as [?].
          </p>
        )}

        {count > 0 && (
          <ul className="flex flex-col border-t border-rule">
            {bib.entries.map((e) => {
              const used = cited.includes(e.key);
              const who = bibAuthors(e);
              const where = bibPlain(e.fields.journal || e.fields.booktitle || e.fields.publisher || e.fields.howpublished || "");
              return (
                <li key={e.key} className="flex items-start gap-4 border-b border-rule py-3">
                  <span aria-hidden="true" title={used ? "cited in the paper" : "not cited yet"} className={`mt-2 h-2 w-2 shrink-0 rounded-full ${used ? "bg-[#859900]" : "border border-rule-strong"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[12.5px] text-muted">
                      {e.key} <span className="text-muted">· @{e.type}</span>
                    </p>
                    <p className="mt-0.5 font-serif text-[16px] leading-6 text-paper">
                      {who && `${who}${e.fields.year ? ` (${bibPlain(e.fields.year)})` : ""}. `}
                      <i>{bibPlain(e.fields.title || "untitled")}</i>
                      {where && <span className="text-soft">. {where}</span>}
                    </p>
                  </div>
                  <button type="button" onClick={() => onCite(e.key)} title={`Write \\cite{${e.key}} where the cursor is`} className="shrink-0 border border-rule px-2.5 py-1 font-mono text-[12px] text-soft transition-colors hover:border-accent hover:text-accent">
                    \cite →
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {onImport && <ImportResult onImport={onImport} />}
      </div>
    </div>
  );
}
