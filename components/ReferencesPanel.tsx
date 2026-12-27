"use client";

import { useEffect, useMemo, useState } from "react";
import ImportResult, { type Imported } from "@/components/ImportResult";
import { ERROR, Foot, HINT, More, Panel, Preview, Remove, Search, Section, TextBox } from "@/components/panel";
import Rose from "@/components/Rose";
import { listPublicationsBySlugs } from "@/lib/publications";
import { BIB_FILE, bibAuthors, bibPlain, citedKeys, parseBibtex, placesBibliography, type BibEntry } from "@/lib/references/bibtex";
import { addEntries, whatIs, withoutEntry } from "@/lib/references/lookup";
import { SITE_URL } from "@/lib/site";
import { bibtex } from "@/lib/social/cite";

// \references: one box that takes a DOI, a link, a title or BibTeX, and the paper's list. \insert puts what was found in
// the list; \cite beside each writes it where the cursor is (\cite{ in the LaTeX offers the same keys). The compiler runs
// BibTeX and prints the list at the end of the paper, unless the source says where with \bibliography{refs}.

const EXAMPLE = "@article{euler1740, author = {Euler, Leonhard}, title = {De summis serierum reciprocarum}, journal = {Commentarii academiae scientiarum Petropolitanae}, volume = {7}, pages = {123--134}, year = {1740}}";

type Found = { q: string; entries: string[]; error?: string };

// A DOI, a link or a title: ask, a moment after the typing stops.
function useLookup(text: string): Found & { busy: boolean } {
  const asked = whatIs(text);
  const q = asked.kind === "doi" ? asked.doi : asked.kind === "locus" ? `/p/${asked.slug}` : asked.kind === "title" && asked.title.length > 5 ? asked.title : "";
  const [found, setFound] = useState<Found>({ q: "", entries: [] });
  useEffect(() => {
    if (!q) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const done = (f: Omit<Found, "q">) => !stop.signal.aborted && setFound({ q, ...f });
      try {
        if (q.startsWith("/p/")) {
          const [paper] = await listPublicationsBySlugs([q.slice(3)]);
          return done(paper ? { entries: [bibtex(paper, SITE_URL)] } : { entries: [], error: "there's no paper on locus at that link." });
        }
        const r = await fetch(`/api/cite?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        const said = (await r.json()) as { entries?: string[]; error?: string };
        done({ entries: said.entries ?? [], error: said.error });
      } catch {
        done({ entries: [], error: "the lookup didn't answer. try again, or paste its bibtex." });
      }
    }, asked.kind === "title" ? 700 : 250);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [q, asked.kind]);
  if (!q) return { q, entries: [], busy: false };
  return found.q === q ? { ...found, busy: false } : { q, entries: [], busy: true };
}

function Source({ e }: { e: BibEntry }) {
  const who = bibAuthors(e);
  const year = e.fields.year ? ` (${bibPlain(e.fields.year)})` : "";
  const where = bibPlain(e.fields.journal || e.fields.booktitle || e.fields.publisher || e.fields.howpublished || "");
  return (
    <span className="text-[15px] leading-6 text-paper">
      {(who || year) && `${who}${year}. `}
      <i>{bibPlain(e.fields.title || "untitled")}</i>
      {where && <span className="text-soft">. {where}</span>}
    </span>
  );
}

export default function ReferencesPanel({ references, onChange, source, onCite, onImport }: { references: string; onChange: (text: string) => void; source: string; onCite: (key: string) => void; onImport?: (r: Imported) => void }) {
  const bib = useMemo(() => parseBibtex(references), [references]);
  const cited = useMemo(() => citedKeys(source), [source]);
  const known = new Set(bib.entries.map((e) => e.key));
  const missing = cited.filter((key) => !known.has(key));
  const [text, setText] = useState(() => (references.trim() ? "" : EXAMPLE));
  const [picked, setPicked] = useState(0);
  const [query, setQuery] = useState("");
  const [last, setLast] = useState<string | null>(null); // the one just put in

  const asked = whatIs(text);
  const lookup = useLookup(text);
  const pasted = asked.kind === "bibtex" ? parseBibtex(text) : null;
  const choices = pasted ? pasted.entries : lookup.entries.flatMap((raw) => parseBibtex(raw).entries);
  const one = Math.min(picked, choices.length - 1);
  const next = choices.length === 0 ? null : addEntries(references, pasted ? text : lookup.entries[one]);
  const error = pasted?.problems[0] ?? lookup.error ?? (asked.kind === "link" ? "that link doesn't say which paper it is. type the title, or its doi." : null);
  const had = next !== null && next.added.length === 0;

  const insert = () => {
    if (!next || had || lookup.busy) return;
    onChange(next.text);
    setLast(next.added[0]);
    setText("");
    setPicked(0);
    setQuery("");
  };
  const q = query.trim().toLowerCase();
  const shown = bib.entries.filter((e) => !q || `${e.key} ${bibPlain(Object.values(e.fields).join(" "))}`.toLowerCase().includes(q));
  const prints = placesBibliography(source) ? `printed at \\bibliography{${BIB_FILE}}` : "printed at the end of the paper";

  return (
    <Panel title="add a source" cmd="\references" onEnter={insert} foot={<Foot action="\insert" disabled={!next || had || lookup.busy} onPress={insert} note={had && text ? "% already in your list" : `% goes in your list, ${prints}`} />}>
      <TextBox
        label="paste a doi, a link, a title or bibtex"
        code
        rows={2}
        value={text}
        placeholder="10.1038/nature12373"
        error={error}
        onFocus={(box) => text === EXAMPLE && box.select()}
        onChange={(v) => {
          setText(v);
          setPicked(0);
        }}
      />
      {(choices.length > 0 || lookup.busy) && (
        <Preview>
          {lookup.busy ? (
            <Rose />
          ) : !pasted && choices.length > 1 ? (
            <div role="radiogroup" aria-label="Which one" className="flex w-full flex-col">
              {choices.map((e, i) => (
                <label key={e.key + i} className="flex cursor-pointer items-start gap-3 py-1.5">
                  <input type="radio" name="which" checked={i === one} onChange={() => setPicked(i)} className="mt-1.5 accent-[var(--color-accent)]" />
                  <Source e={e} />
                </label>
              ))}
            </div>
          ) : (
            <div className="flex w-full flex-col gap-2">
              {choices.slice(0, 5).map((e) => (
                <Source key={e.key} e={e} />
              ))}
              {choices.length > 5 && <p className={HINT}>% and {choices.length - 5} more</p>}
            </div>
          )}
        </Preview>
      )}

      {missing.length > 0 && <p className={ERROR}>cited in the paper, but not in your list: {missing.join(", ")}. they print as [?].</p>}
      {bib.entries.length > 0 && (
        <Section name="your list" aside={<span className="text-muted">{bib.entries.length}</span>}>
          {bib.entries.length > 6 && <Search label="Search your list" value={query} onChange={setQuery} />}
          <ul className="flex flex-col">
            {shown.map((e) => (
              <li key={e.key} className="flex flex-col gap-2 border-b border-rule py-3 @md:flex-row @md:items-start @md:gap-4">
                <div className="min-w-0 flex-1">
                  <Source e={e} />
                  <p className="mt-0.5 break-all font-mono text-[13px] text-muted">
                    {e.key}
                    {cited.includes(e.key) ? ", cited" : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <button type="button" autoFocus={e.key === last} onClick={() => onCite(e.key)} title={`Write \\cite{${e.key}} where the cursor is`} className="locus-control font-mono">
                    \cite
                  </button>
                  <Remove
                    what="remove"
                    label={`Remove ${e.key}`}
                    sure="yes, remove"
                    onRemove={() => onChange(withoutEntry(references, e))}
                  />
                </div>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className={`mt-2 ${HINT}`}>% nothing in your list matches that.</p>}
        </Section>
      )}

      <div>
        <More name="more: the whole list as bibtex" open={bib.problems.length > 0}>
          <TextBox label="your list" cmd={`${BIB_FILE}.bib`} code rows={6} value={references} placeholder={"@article{key,\n  author = {…},\n  title  = {…},\n  year   = {…}\n}"} error={bib.problems.join(" ") || null} onChange={onChange} />
        </More>
        {onImport && (
          <More name="more: state a result from another paper">
            <ImportResult onImport={onImport} />
          </More>
        )}
      </div>
    </Panel>
  );
}
