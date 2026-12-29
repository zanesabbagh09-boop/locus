
"use client";

import { snapshotOf } from "@/lib/documents/snapshot";
import { namedIn } from "@/lib/documents/named";
import { OPENINGS } from "@/lib/templates";
import { Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import Editor, { type Monaco } from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import { setupLatex } from "@/lib/editor/latex";
import { labelsOf, registerCompletion, setCompletionContext } from "@/lib/editor/complete";
import { lineExtent, lineToPdf, parseSyncTex, pdfToLine, type PdfSpot, type SyncMap } from "@/lib/editor/synctex";
import { BIB_FILE, bibAuthors, bibForCompile, bibPlain, parseBibtex, withBibliography } from "@/lib/references/bibtex";
import ReferencesPanel from "@/components/ReferencesPanel";
import { readTexLog } from "@/lib/compiler/texErrors";
import LocusMark from "@/components/LocusMark";
import GraphsPanel from "@/components/GraphsPanel";
import CoverPanel from "@/components/CoverPanel";
import SelectionToolbar, { type Anchor } from "@/components/SelectionToolbar";
import { analyze, applyFormat, type Analysis, type Format, type FormatKind } from "@/lib/latex/formatSelection";
import { sourceRangeFor } from "@/lib/editor/pdfSelection";
import { createPortal } from "react-dom";
import { coverFromSource, withCover, type Cover } from "@/lib/cover/cover";
import { isPoster } from "@/lib/cover/poster";
import { usePosterPage } from "@/lib/cover/usePosterPage";
import { insertSpot } from "@/lib/latex/insertSpot";
import { ensurePackage, syncFragmentFonts } from "@/lib/latex/fragmentFonts";
import ChemistryPanel, { CHEM_START, type ChemDraft } from "@/components/ChemistryPanel";
import ImagesPanel from "@/components/ImagesPanel";
import PhysicsPanel, { PHYSICS_START, type PhysicsDraft } from "@/components/PhysicsPanel";
import EditorToolbar from "@/components/EditorToolbar";
import Meaning from "@/components/Meaning";
import OneTimeHint from "@/components/OneTimeHint";
import { useMenu } from "@/lib/keyboard";
import { countWords } from "@/lib/tex/words";
import { makeFormula, makeList } from "@/lib/editor/insert";
import { usePicked } from "@/lib/editor/usePicked";
import DesignPanel from "@/components/DesignPanel";
import { useSettings } from "@/lib/settings/useSettings";
import { graphImageName, graphToLatex } from "@/lib/graphs/pgf";
import { graphImage } from "@/lib/graphs/image";
import { isPoints } from "@/lib/graphs/points";
import { EMPTY_GRAPHS, type DocumentGraphs } from "@/lib/graphs/types";
import { PGFPLOTS_PREAMBLE } from "@/lib/graphs/pgf";
import { HAS_MHCHEM, MHCHEM_PREAMBLE } from "@/lib/chem/reaction";
import { GRAPHICX_PREAMBLE, HAS_GRAPHICX, referencedImages } from "@/lib/images/figure";
import { loadImage } from "@/lib/images/store";
import { CHEMFIG_PREAMBLE, HAS_CHEMFIG } from "@/lib/chem/structure";
import { HAS_TIKZ, TIKZ_PREAMBLE } from "@/lib/physics/fbd";
import { CIRCUITIKZ_PREAMBLE, HAS_CIRCUITIKZ } from "@/lib/physics/circuit";
import { USES_CHEMFIG, loadTexHelper } from "@/lib/tex/helpers";
import type { CompileInput } from "@/lib/compiler";
import { findGraphInSource, replaceGraphInSource, removeGraphFromSource } from "@/lib/graphs/paper";
import { finishGraphs, prepareGraphs, type Prepared } from "@/lib/compiler/figures";
import { rebuildFromPublished } from "@/lib/publications/status";
import { Fields } from "@/components/Pick";
import { documentPaint, fieldHex, fieldsOf } from "@/lib/fields";
import { compiler, engineIsHere, engineShouldWait, stopCompile, warmEngine } from "@/lib/compiler";
import { notesOn } from "@/lib/compiler/notes";
import { getEngineStatus } from "@/lib/compiler/engineStatus";
import EngineLine, { engineWords, useEngineStatus } from "@/components/EngineLine";
import PdfViewer from "@/components/PdfViewer";
import PublishBar from "@/components/PublishBar";
import UnsavedBar from "@/components/UnsavedBar";
import LiveBar from "@/components/LiveBar";
import Wordmark from "@/components/Wordmark";
import DownloadMenu, { safeTitle } from "@/components/DownloadMenu";
import Scriptorium from "@/components/Scriptorium";
import { inSource } from "@/lib/design/inSource";
import { buildCompileInput, type DesignSettings } from "@/lib/design/buildCompileInput";
import { useParams } from "next/navigation";
import type { TheoremDocument } from "@/lib/documents";
import { adoptDraft } from "@/lib/documents/adopt";
import { openDraft, type DraftSaver, type SaveState } from "@/lib/documents/openDraft";
import { useTheme } from "@/lib/useTheme";
import { setEditorPrefs, useEditorPrefs, type EditorPrefs } from "@/lib/editorPrefs";
import { useFieldColors } from "@/lib/fieldColors";
import type { PaperOrigin } from "@/lib/documents/types";
import Rose from "@/components/Rose";



const starterCode = String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}

% Title, author and abstract come from the side panel; font, margins and page numbers from the toolbar.
% To set one here instead, write it yourself, e.g. \title{...}

\begin{document}

\maketitle

\section{Introduction}

Begin writing your article here.

\section{Main Discussion}

\section{Conclusion}

\end{document}`;

// The paper's outline: every \part … \subsubsection, with its line, for the side panel.
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const HEADING = /^\s*\\(part|chapter|section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\s*\{(.*)\}/;
const LEVEL: Record<string, number> = { part: 0, chapter: 0, section: 0, subsection: 1, subsubsection: 2 };
function outlineOf(source: string) {
  return source.split("\n").flatMap((text, i) => {
    const m = text.match(HEADING);
    if (!m) return [];
    const title = m[2].replace(/\\label\s*\{[^}]*\}?/g, "").replace(/\\[a-zA-Z@]+\*?\s*/g, "").replace(/[{}$]/g, "").trim();
    return [{ level: LEVEL[m[1]] ?? 0, title: title || "untitled", line: i + 1 }];
  });
}

// A safe file name from the title: "On Biofilms!" → "on-biofilms".
// width / height of the page, for a cover picture to fill it without stretching
const pageAspectOf = (paper: string, orientation: string) => {
  const r = paper === "a4paper" ? 210 / 297 : 8.5 / 11;
  return orientation === "landscape" ? 1 / r : r;
};

// One of \maketitle's fields in the side panel, labelled like the LaTeX it fills in.
function Meta({ label, after, children }: { label: ReactNode; after?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block font-mono text-[14px]">{label}</span>
        {children}
      </label>
      {after && <p className="mt-1.5 font-mono text-[14px]">{after}</p>}
    </div>
  );
}
const META_INPUT = "w-full border border-rule bg-transparent px-3 py-2 text-[16px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
const CMD = "text-hue-blue"; // the editor's color for \commands
// (the page is drawn on the server first, where there is no matchMedia)
const lessMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const HEAD_BTN = "flex min-h-10 items-center gap-2 border border-rule px-3 pointer-coarse:min-h-11 font-mono text-[14px] text-accent transition-colors hover:border-accent";
const MENU_ITEM = "min-h-10 px-3 py-2 pointer-coarse:min-h-11 text-left font-mono text-[14px] text-soft transition-colors hover:bg-panel hover:text-paper";
const EDITOR_TABS = [
  ["latex", "\\latex"],
  ["graphs", "\\graphs"],
  ["cover", "\\cover"],
  ["chemistry", "\\chemistry"],
  ["physics", "\\physics"],
  ["images", "\\images"],
  ["references", "\\references"],
] as const;
const bodyLine = (tex: string) => tex.slice(0, Math.max(0, tex.search(/^[^%\n]*\\begin\s*\{document\}/m))).split("\n").length;
const WRITE_OVER = ["Begin writing your article here.", ...OPENINGS]; // the lines of a fresh paper, or a starter, that are there to be written over
// What each panel is for, on its tab.
const TAB_SAYS: Record<(typeof EDITOR_TABS)[number][0], string> = {
  latex: "What you write",
  graphs: "Draw a graph and put it in the paper",
  cover: "A picture for the top of the paper",
  chemistry: "Reactions and molecules",
  physics: "Force diagrams and circuits",
  images: "Photos and pictures for the paper",
  references: "What the paper cites",
};
// The + after the tabs: \chemistry and \physics, off until they're wanted. Picking one switches it on and opens it.
function MoreTabs({ prefs, onOpen, onClosed }: { prefs: EditorPrefs; onOpen: (tab: keyof EditorPrefs) => void; onClosed: (tab: keyof EditorPrefs) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useMenu(ref, open, () => setOpen(false));
  return (
    <div ref={ref} className="relative shrink-0 self-center">
      <button type="button" title="More tabs" aria-label="More tabs" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-10 w-10 items-center justify-center font-mono text-[16px] pointer-coarse:h-11 pointer-coarse:w-11 text-soft transition-colors hover:text-paper">
        +
      </button>
      {open && (
        <div data-menu="" className="absolute right-0 top-full z-30 min-w-[230px] border border-rule-strong bg-ink p-1.5">
          {(["chemistry", "physics"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              aria-pressed={prefs[tab]}
              onClick={() => {
                setOpen(false);
                setEditorPrefs({ [tab]: !prefs[tab] });
                if (prefs[tab]) onClosed(tab);
                else onOpen(tab);
              }}
              className={`flex w-full items-baseline justify-between gap-4 ${MENU_ITEM}`}
            >
              {`\\${tab}`}
              <span className="text-muted">{prefs[tab] ? "take away" : "add"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
// The \keys list in the header: [what you press, what it does].
const EDITOR_KEYS: [string, string][] = [
  ["⌘↵", "compile now (⌘S does too; ctrl on Windows)"],
  ["\\", "autocomplete: commands, \\begin{ with its \\end, \\ref{ and \\cite{"],
  ["click a line", "lights that line in the pdf"],
  ["click the pdf", "goes to that line of the source"],
  ["⌥↵", "shows your line in the pdf, even when the pdf is hidden"],
  ["⌘⇧F", "focus mode: just the source, and a candle to write by"],
  ["drag the divider", "more room for the source, or for the pdf"],
  ["‹", "puts the project panel away"],
  ["esc, then tab", "leaves the source for the next button"],
];
const LAYOUT = "locus-editor-layout"; // where the panel sizes are remembered (this browser)
const PDF_WIDTH = 42; // the PDF's share of the width, in percent, until the divider is dragged
const NO_PACKAGE = { line: "", test: /^/ }; // for snippets that need nothing loaded (a \cite)

// The paper's words while the editor itself is still on its way: there to be read, where they'll be.
function SourceWhileLoading({ text, size }: { text: string; size: number }) {
  return (
    <div className="flex h-full w-full flex-col self-start overflow-hidden bg-ink">
      <p role="status" className="sr-only">opening the editor</p>
      <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap py-5 pl-[58px] pr-4 font-mono text-soft" style={{ fontSize: size, lineHeight: `${Math.round(size * 1.65)}px` }}>
        {text}
      </pre>
    </div>
  );
}

function ArticlePage() {
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const theme = useTheme();
  const prefs = useEditorPrefs(); // which optional tabs (chemistry, physics) are turned on in \settings
  const [code, setCode] = useState(starterCode);
const [draftLoaded, setDraftLoaded] = useState(false);
const [opened, setOpened] = useState<string | null>(null); // the source as it was when it was opened
const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
const [editorShown, setEditorShown] = useState(false);
const [editorReady, setEditorReady] = useState(false); // Monaco is up
const [saveState, setSaveState] = useState<SaveState | null>(null); // null: the draft is still being read
const [title, setTitle] = useState("Untitled Article");
const [author, setAuthor] = useState("Your Name");
const [abstract, setAbstract] = useState("");
const [fields, setFields] = useState<string[]>([]); // what it's about, in the order picked
const field = fields[0] ?? ""; // the first: its color
const [references, setReferences] = useState(""); // the paper's sources, as BibTeX (the \references tab)
const [activeEditorTab, setActiveEditorTab] = useState<"latex" | "design" | "graphs" | "cover" | "chemistry" | "physics" | "images" | "references">("latex");
// The layout: how wide the PDF is, whether the project panel is out, and focus mode (just the source).
const [pdfWidth, setPdfWidth] = useState(PDF_WIDTH);
const [projectOpen, setProjectOpen] = useState(true);
const [focus, setFocus] = useState(false);
const [candle, setCandle] = useState(false); // a candle is burning in focus mode: the lights go down around the page
useEffect(() => {
  const frame = requestAnimationFrame(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT) ?? "null");
      if (saved && typeof saved.pdf === "number") setPdfWidth(Math.min(70, Math.max(22, saved.pdf)));
      if (saved && saved.project === false) setProjectOpen(false);
    } catch {}
  });
  return () => cancelAnimationFrame(frame);
}, []);
const rememberLayout = (pdf: number, project: boolean) => {
  try {
    localStorage.setItem(LAYOUT, JSON.stringify({ pdf, project }));
  } catch {}
};
// Narrow screens show one pane at a time (phones: project, editor or pdf; tablets: editor or pdf, beside the project).
// Wide screens show them all, and ignore this.
const [pane, setPane] = useState<"project" | "editor" | "pdf">("editor");
// A tab turned off in \settings while it's open (say, from another window) falls back to the LaTeX editor.
const editorTab = (activeEditorTab === "chemistry" && !prefs.chemistry) || (activeEditorTab === "physics" && !prefs.physics) ? "latex" : activeEditorTab;
const [chemDraft, setChemDraft] = useState<ChemDraft>(CHEM_START); // the \chemistry tab's boxes, kept while the page is open
const [physicsDraft, setPhysicsDraft] = useState<PhysicsDraft>(PHYSICS_START); // the same for \physics
const [graphs, setGraphs] = useState<DocumentGraphs>(EMPTY_GRAPHS);
const cursorOffsetRef = useRef<number | null>(null); // where the cursor last was in the LaTeX (for Insert)

const [backgroundColor, setBackgroundColor] = useState("#FFFFFF");
const [textColor, setTextColor] = useState("#111111");
const [fontFamily, setFontFamily] = useState("Computer Modern");
const [lineSpacing, setLineSpacing] = useState("1.0");
const [paragraphSpacing, setParagraphSpacing] = useState("0pt");
const [textAlignment, setTextAlignment] = useState("left");
const [pageMargin, setPageMargin] = useState("1in");
const [paperSize, setPaperSize] = useState("letterpaper");
const [pageOrientation, setPageOrientation] = useState("portrait");
const [showPageNumbers, setShowPageNumbers] = useState(true);
const [pageNumberPosition, setPageNumberPosition] = useState("center");
const [startingPageNumber, setStartingPageNumber] = useState("1");
const [graphInk, setGraphInk] = useState<"black" | "field">("black"); // points graphs in the PDF
const [fontSize, setFontSize] = useState("12pt");
// the editor's text size and wrapping, from \settings (its own 14.5px, wrapped, until you've saved settings)
const yours = useSettings();
const editorLook = yours.row ? { size: yours.settings.editorFontSize, wrap: yours.settings.editorWrap } : { size: 14.5, wrap: true };
// ---------- Which document is open (from the URL /documents/[id]) ----------
const params = useParams<{ id: string }>();
const documentId = params.id;
const [notFound, setNotFound] = useState(false);
const createdAtRef = useRef(Date.now()); // original creation time, kept when saving
const originRef = useRef<PaperOrigin | undefined>(undefined); // where an imported draft came from (its license), kept when saving
const kindRef = useRef<"coursework" | undefined>(undefined); // made from a coursework template (for the library), kept when saving
const lastSavedRef = useRef(""); // last content given to the saver, so just opening a document does not count as an edit
const saverRef = useRef<DraftSaver | null>(null);
const [reads, setReads] = useState(0); // one more: read the draft again (a newer copy was saved somewhere else)

// A paper nobody has written in yet opens with its "Begin writing…" line picked: the first thing typed takes its place.
usePicked(editorRef, WRITE_OVER, draftLoaded && editorReady && editorShown ? documentId : null);

// ---------- Load the document ----------
useEffect(() => {
  // (coming back to this page with something still unsaved: what's on screen is the newest there is)
  if (saverRef.current?.id === documentId && saverRef.current.unsaved) return saverRef.current.flush();
  let cancelled = false;
  (async () => {
    if (!UUID.test(documentId)) return setNotFound(true); // (a cut-off or mistyped address)
    // Back from signing in, to publish or to add a picture: the draft written before comes along.
    const address = new URL(window.location.href);
    const publishing = address.searchParams.has("publish");
    if (publishing || address.searchParams.has("keep")) {
      await adoptDraft(documentId).catch(() => {}); // (it stays in this browser, and the library offers it)
      if (cancelled) return;
      address.searchParams.delete("publish");
      address.searchParams.delete("keep");
      window.history.replaceState(null, "", address); // (null: Next takes this address as its own, and doesn't put the old one back)
      if (publishing) setPublishOpen(true);
    }
    // A paper you published whose draft is missing: the draft is made again from the published copy.
    const opened = (await openDraft(documentId)) ?? ((await rebuildFromPublished(documentId).catch(() => undefined)) && (await openDraft(documentId)));
    if (cancelled) return;
    if (!opened) {
      setNotFound(true);
      return;
    }
    const { doc, saver } = opened;
    saver.onState = setSaveState;
    saverRef.current = saver;
    createdAtRef.current = doc.createdAt;
    originRef.current = doc.metadata.origin;
    kindRef.current = doc.metadata.kind;
    lastSavedRef.current = snapshotOf({ source: doc.source, metadata: { ...doc.metadata, ...namedIn(doc.source, doc.metadata) }, design: doc.design, graphs: doc.graphs ?? EMPTY_GRAPHS });

    setCode(doc.source);
    // The editor is uncontrolled: put the loaded text into it now if it is open, or the moment it mounts
    // (Monaco often finishes starting after the draft has loaded, created from the starter text).
    const model = editorRef.current?.getModel();
    if (model) model.setValue(doc.source);
    else loadedSourceRef.current = doc.source;
    setTitle(doc.metadata.title);
    setAuthor(doc.metadata.author);
    setAbstract(doc.metadata.abstract);
    setFields(fieldsOf(doc.metadata));
    setReferences(doc.metadata.references ?? "");
    setGraphs(doc.graphs ?? EMPTY_GRAPHS);
    setBackgroundColor(doc.design.backgroundColor);
    setTextColor(doc.design.textColor);
    setFontFamily(doc.design.fontFamily);
    setFontSize(doc.design.fontSize);
    setLineSpacing(doc.design.lineSpacing);
    setParagraphSpacing(doc.design.paragraphSpacing);
    setTextAlignment(doc.design.textAlignment);
    setPageMargin(doc.design.pageMargin);
    setPaperSize(doc.design.paperSize);
    setPageOrientation(doc.design.pageOrientation);
    setShowPageNumbers(doc.design.showPageNumbers);
    setPageNumberPosition(doc.design.pageNumberPosition);
    setStartingPageNumber(doc.design.startingPageNumber);
    setGraphInk(doc.design.graphInk === "field" ? "field" : "black");

    setOpened(doc.source);
    setDraftLoaded(true);
    setSaveState({ is: "saved" });
  })();
  return () => {
    cancelled = true;
  };
}, [documentId, reads]);

// Leaving with something unsaved: it's saved on the way out, or (closing the tab) the browser asks first. Coming back
// to this tab, or to a connection: try again, and if the draft was changed elsewhere meanwhile, show that copy.
useEffect(() => {
  const back = () => {
    if (document.visibilityState !== "visible") return saverRef.current?.flush();
    const saver = saverRef.current;
    saver?.flush();
    saver?.isBehind().then((yes) => yes && saver === saverRef.current && setReads((n) => n + 1), () => {});
  };
  const ask = (e: BeforeUnloadEvent) => {
    if (saverRef.current?.unsaved) e.preventDefault();
  };
  window.addEventListener("online", back);
  window.addEventListener("focus", back);
  document.addEventListener("visibilitychange", back);
  window.addEventListener("beforeunload", ask);
  return () => {
    window.removeEventListener("online", back);
    window.removeEventListener("focus", back);
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("beforeunload", ask);
    saverRef.current?.flush();
  };
}, []);

// ---------- Autosave: 0.6 s after the last change (lib/documents/openDraft.ts) ----------
useEffect(() => {
  if (!draftLoaded) return;

  const content = {
    source: code,
    metadata: { ...namedIn(code, { title, author }), abstract, field, ...(fields.length > 1 ? { fields } : {}), ...(references.trim() ? { references } : {}), ...(originRef.current ? { origin: originRef.current } : {}), ...(kindRef.current ? { kind: kindRef.current } : {}) },
    design: {
      backgroundColor,
      textColor,
      fontFamily,
      fontSize,
      lineSpacing,
      paragraphSpacing,
      textAlignment,
      pageMargin,
      paperSize,
      pageOrientation,
      showPageNumbers,
      pageNumberPosition,
      startingPageNumber,
      ...(graphInk === "field" ? { graphInk } : {}), // (only when set: older drafts stay as they were)
    },
    graphs,
  };
  const snapshot = snapshotOf(content);
  if (snapshot === lastSavedRef.current) return; // nothing changed since the last time
  lastSavedRef.current = snapshot;
  saverRef.current?.change({ id: documentId, createdAt: createdAtRef.current, updatedAt: Date.now(), ...content });
}, [
  draftLoaded,
  documentId,
  code,
  references,
  title,
  author,
  abstract,
  field,
  fields,
  backgroundColor,
  textColor,
  fontFamily,
  fontSize,
  lineSpacing,
  paragraphSpacing,
  textAlignment,
  pageMargin,
  paperSize,
  pageOrientation,
  showPageNumbers,
  pageNumberPosition,
  startingPageNumber,
  graphInk,
  graphs,
]);
// ---------- Insert a graph from the GRAPHS tab ----------
// After the line the cursor is on, or the nearest place after it a figure can stand (lib/latex/insertSpot.ts); at the
// end of the paper when the cursor was never put anywhere. Adds pgfplots to the preamble if the paper does not load it
// yet, then switches back to the LaTeX tab, at the new graph; the PDF goes to it once it's compiled.

// The package each kind of snippet needs in the preamble.
const PGFPLOTS = { line: PGFPLOTS_PREAMBLE, test: /\\usepackage(\[[^\]]*\])?\{[^}]*pgfplots/ };
const MHCHEM = { line: MHCHEM_PREAMBLE, test: HAS_MHCHEM };
const GRAPHICX = { line: GRAPHICX_PREAMBLE, test: HAS_GRAPHICX };
const CHEMFIG = { line: CHEMFIG_PREAMBLE, test: HAS_CHEMFIG };
const TIKZ = { line: TIKZ_PREAMBLE, test: HAS_TIKZ };
const CIRCUITIKZ = { line: CIRCUITIKZ_PREAMBLE, test: HAS_CIRCUITIKZ };

// Change the source from outside the typing: into Monaco's model when the editor is open (only the
// part that differs, so the cursor and undo history survive; Monaco then reports it to React), else into state.
function changeSource(update: (current: string) => string) {
  const ed = editorRef.current;
  const model = ed?.getModel();
  if (!ed || !model) {
    setCode(update);
    return;
  }
  const current = model.getValue();
  const next = update(current);
  if (next === current) return;
  let start = 0;
  while (start < current.length && start < next.length && current[start] === next[start]) start++;
  let endOld = current.length;
  let endNew = next.length;
  while (endOld > start && endNew > start && current[endOld - 1] === next[endNew - 1]) {
    endOld--;
    endNew--;
  }
  const from = model.getPositionAt(start);
  const to = model.getPositionAt(endOld);
  ed.pushUndoStop();
  ed.executeEdits("locus", [{ range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column }, text: next.slice(start, endNew) }]);
  ed.pushUndoStop();
}

function insertGraph(latex: string) {
  showGraphRef.current = /\\label\{fig:([^}]+)\}/.exec(latex)?.[1] ?? null;
  insertSnippet(latex, PGFPLOTS);
}

// Put LaTeX into the paper and make sure the preamble loads the package it needs.
// inline: exactly at the cursor (a reaction inside a sentence). Otherwise on its own lines, never inside another block.
function insertSnippet(latex: string, pkg: { line: string; test: RegExp }, inline = false) {
  const cursorAt = cursorOffsetRef.current; // read once, out here: React may run the function below twice, and it moves the cursor
  changeSource((current) => {
    let source = current;
    const beginTag = "\\begin{document}";
    const begin = source.indexOf(beginTag);
    const end = source.lastIndexOf("\\end{document}");
    let at = cursorAt;
    if (at === null || begin === -1 || at < begin + beginTag.length || (end !== -1 && at > end)) {
      at = end !== -1 ? end : source.length;
    }
    if (!inline) at = insertSpot(source, cursorAt).at;
    const piece = inline ? latex : "\n" + latex + "\n";
    source = source.slice(0, at) + piece + source.slice(at);
    let after = at + piece.length; // the next Insert goes right after this one
    if (!pkg.test.test(source) && begin !== -1) {
      source = source.slice(0, begin) + pkg.line + "\n\n" + source.slice(begin);
      after += pkg.line.length + 2; // everything below moved down by the added lines
    }
    cursorOffsetRef.current = after;
    if (!inline) arriveRef.current = source.slice(0, after - latex.length - 1).split("\n").length;
    return source;
  });
  setActiveEditorTab("latex");
}

const [isCompiling, setIsCompiling] = useState(false);
const [slowCompile, setSlowCompile] = useState(false); // it has been at it a while: \compile becomes \stop
const [goodLog, setGoodLog] = useState(""); // what TeX said about the PDF on screen (its warnings)
const [compileError, setCompileError] = useState("");
const [pdfUrl, setPdfUrl] = useState<string | null>(null);
const [pages, setPages] = useState<number | null>(null);
const [page, setPage] = useState(1); // the PDF page in view
const [compileMs, setCompileMs] = useState<number | null>(null); // how long the last good compile took
const [cursor, setCursor] = useState({ line: 1, col: 1 });
// Monaco's first frames are drawn before it has settled (5px tall, then its text 50-80px low until its fonts are in),
// so it's kept invisible until its text sits where it will stay: the code appears in place, without a jump.
// Source ↔ PDF: SyncTeX's map from the latest good compile, and the spot the PDF was last asked to show.
const syncRef = useRef<SyncMap | null>(null);
const [canSync, setCanSync] = useState(false);
const [pdfMark, setPdfMark] = useState<(PdfSpot & { n: number; quiet?: boolean; url?: string; down?: number; unlit?: boolean }) | null>(null);
const latestJumpRef = useRef<(line: number) => void>(() => {});
const latestShowRef = useRef<(line?: number, quiet?: boolean) => void>(() => {});
const latestFocusRef = useRef<() => void>(() => {});
const arriveRef = useRef<number | null>(null); // the first line of what was just inserted: the editor opens there
const showGraphRef = useRef<string | null>(null); // a graph just inserted, for the PDF to go to when it's in it
const loadedSourceRef = useRef<string | null>(null); // a loaded draft waiting for the editor to mount
// The site's mono (IBM Plex Mono) for the code. Read from the page's CSS once, in the browser.
const monoFont = useMemo(
  () => (typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--font-plex").trim()) || "ui-monospace, monospace",
  [],
);
const monacoRef = useRef<Monaco | null>(null);
// Live preview bookkeeping (refs: remembered between renders, never redraw the screen)
const compilingRef = useRef(false); // is a compile running right now?
const compileStartRef = useRef(0);
const lastTriedRef = useRef(""); // the input of the last compile, whether it worked or not
const firstDoneRef = useRef(false); // has any compile finished (a PDF or a TeX error)? until then, compiles don't wait for typing to pause
const pendingRef = useRef(false); // did something change while it was running?
const latestCompileRef = useRef<() => void>(() => {}); // always points at the newest handleCompile
const latestFinishRef = useRef<() => Promise<boolean>>(async () => false); // compiles the graphs waiting (lib/compiler/figures.ts)
const phoneMenuRef = useRef<HTMLDetailsElement>(null); // the phone menu (\\download closes it)
const finishingRef = useRef(false); // is that scheduled or running?
const [drafting, setDrafting] = useState(false); // the PDF on screen has draft graphs (not for download or publishing yet)

// ---------- Publishing ----------
const [publishOpen, setPublishOpen] = useState(false);
const lastGoodInputRef = useRef(""); // the compile input behind the PDF currently on screen
const [cutOff, setCutOff] = useState(false); // the connection went before the paper had ever compiled: part of LaTeX is missing
const latestCutOffRef = useRef(false);
const droppedAtRef = useRef(-1); // when the connection last went
useEffect(() => {
  const gone = () => (droppedAtRef.current = performance.now());
  const back = () => latestCutOffRef.current && latestCompileRef.current();
  window.addEventListener("offline", gone);
  window.addEventListener("online", back);
  return () => {
    window.removeEventListener("offline", gone);
    window.removeEventListener("online", back);
  };
}, []);

const designSettings = {
  backgroundColor,
  textColor,
  fontFamily,
  fontSize,
  lineSpacing,
  paragraphSpacing,
  textAlignment,
  pageMargin,
  paperSize,
  pageOrientation,
  showPageNumbers,
  pageNumberPosition,
  startingPageNumber,
  graphInk,
};
// The \design panel changes settings through this one door; each goes to its own state.
const setDesign = (p: Partial<DesignSettings>) => {
  if (p.backgroundColor !== undefined) setBackgroundColor(p.backgroundColor);
  if (p.textColor !== undefined) setTextColor(p.textColor);
  if (p.fontFamily !== undefined) setFontFamily(p.fontFamily);
  if (p.fontSize !== undefined) setFontSize(p.fontSize);
  if (p.lineSpacing !== undefined) setLineSpacing(p.lineSpacing);
  if (p.paragraphSpacing !== undefined) setParagraphSpacing(p.paragraphSpacing);
  if (p.textAlignment !== undefined) setTextAlignment(p.textAlignment);
  if (p.pageMargin !== undefined) setPageMargin(p.pageMargin);
  if (p.paperSize !== undefined) setPaperSize(p.paperSize);
  if (p.pageOrientation !== undefined) setPageOrientation(p.pageOrientation);
  if (p.showPageNumbers !== undefined) setShowPageNumbers(p.showPageNumbers);
  if (p.pageNumberPosition !== undefined) setPageNumberPosition(p.pageNumberPosition);
  if (p.startingPageNumber !== undefined) setStartingPageNumber(p.startingPageNumber);
  if (p.graphInk !== undefined) setGraphInk(p.graphInk);
};

// The draft exactly as it is on screen right now.
function getPublishDocument(): TheoremDocument {
  return {
    id: documentId,
    createdAt: createdAtRef.current,
    updatedAt: Date.now(),
    source: code,
    metadata: { ...namedIn(code, { title, author }), abstract, field, ...(fields.length > 1 ? { fields } : {}), ...(references.trim() ? { references } : {}), ...(originRef.current ? { origin: originRef.current } : {}), ...(kindRef.current ? { kind: kindRef.current } : {}) },
    design: designSettings,
    graphs,
  };
}

// The compile project: wrapper + your LaTeX + design file, plus the bytes of every uploaded image the paper uses.
// Its graphs go in compiled where they are (lib/compiler/figures.ts), else drawn in place (points graphs as drafts).
const compileMeta = () => ({ title, author, abstract, fieldColor: field ? fieldHex(field, true) : undefined });
async function buildInput(prepared?: Prepared): Promise<CompileInput> {
  const meta = compileMeta();
  const ready = prepared ?? prepareGraphs(code, graphs.list, designSettings, meta);
  const input = buildCompileInput(ready.source, designSettings, meta);
  const files: CompileInput["files"] = { ...input.files, ...ready.files };
  const names = referencedImages(code);
  const loaded = await Promise.all(names.map((n) => loadImage(documentId, n).then((l) => l.bytes, () => null)));
  names.forEach((n, k) => {
    const bytes = loaded[k];
    if (bytes) files[n] = bytes; // a missing one: LaTeX's error will name the file
  });
  // Graphs exported as pictures (heavy points graphs): drawn here, at 300 dpi, in the paper's graph ink.
  const pictured = graphs.list.filter((g) => g.image && isPoints(g) && findGraphInSource(code, g.id) !== null);
  if (pictured.length) {
    const ink = { ink: graphInk === "field" && field ? fieldHex(field, true) : "#000000", text: textColor };
    const made = await Promise.all(pictured.map((g) => graphImage(g, ink).catch(() => null)));
    pictured.forEach((g, k) => {
      const bytes = made[k];
      if (bytes) files[graphImageName(g)] = bytes;
    });
  }
  if (references.trim()) {
    files[`${BIB_FILE}.bib`] = bibForCompile(references); // BibTeX reads it
    const main = files["main.tex"];
    if (typeof main === "string") files["main.tex"] = withBibliography(main, code, references); // a style, and the list at the end, unless the source says otherwise
  }
  if (USES_CHEMFIG.test(code)) {
    const kv = await loadTexHelper("simplekv.tex"); // chemfig needs it; the compiler's bundles don't have it
    if (kv) files["simplekv.tex"] = kv;
  }
  return { ...input, files };
}

// A short fingerprint of a project (images counted by size, not their bytes), to tell if the PDF on screen is current.
function inputKey(input: CompileInput) {
  return JSON.stringify(input, (_, v) => (v instanceof Uint8Array ? `bytes:${v.length}` : v));
}

// The preview PDF, but only if it matches what is on screen and has no errors. null: it's still catching up.
async function pdfIfCurrent(): Promise<Blob | null> {
  const current = inputKey(await buildInput());
  if (compileError && !isCompiling && current === lastTriedRef.current) throw new Error("Fix the LaTeX errors shown in the preview first.");
  if (!pdfUrl || isCompiling || drafting || current !== lastGoodInputRef.current) return null;
  return (await fetch(pdfUrl)).blob();
}
const pdfIfCurrentRef = useRef(pdfIfCurrent);
useEffect(() => {
  pdfIfCurrentRef.current = pdfIfCurrent;
});
// The same, waited for: publishing right after an edit means "with that edit in it".
async function getPublishablePdf(): Promise<Blob> {
  const asleep = Date.now() + 900_000;
  for (let until = Date.now() + 120_000; Date.now() < until; await new Promise((r) => setTimeout(r, 300))) {
    // (a first paper waits for TeX to come down, on however slow a line; the last of it comes during the first compile,
    // so that one isn't timed either. The two minutes are for a paper that has compiled before.)
    const { phase } = getEngineStatus();
    if (!lastGoodInputRef.current && Date.now() < asleep) until = Date.now() + 120_000;
    const pdf = await pdfIfCurrentRef.current();
    if (pdf) return pdf;
    if (phase === "failed") throw new Error("TeX didn't download, so there's no pdf to publish yet. Check your connection and try again.");
  }
  throw new Error("The preview hasn't finished. Try again when it has.");
}

// Where each line of the source landed in the PDF on screen: [page, points down the page], for \replay.
// Lines before \begin{document} set nothing. (The PDF is current whenever publishing is allowed: see above.)
function getPublishableSync(): ([number, number] | null)[] | null {
  const map = syncRef.current;
  if (!map) return null;
  const lines = code.split("\n");
  const body = lines.findIndex((l) => /\\begin\s*\{document\}/.test(l));
  return lines.map((_, i) => {
    if (i <= body) return null;
    const spot = lineExtent(map, i + 1);
    return spot ? [spot.page, Math.round(spot.y)] : null;
  });
}

async function handleCompile() {
  // The TeX engine didn't download: typing doesn't try again on every key (the preview offers \retry).
  if (getEngineStatus().phase === "failed") return;
  // A compile is already running: note that another one is needed, and stop here.
  // The running compile will start a fresh one when it finishes.
  if (compilingRef.current) {
    pendingRef.current = true;
    // The text has changed under a compile that's far longer than the last: it may never end, and the new text may be
    // the fix. (Never within 20 s: an old laptop on a long paper is only slow.)
    if (performance.now() - compileStartRef.current > Math.max(20_000, (compileMs ?? 15_000) * 3)) stopCompile();
    return;
  }
  compilingRef.current = true;
  compileStartRef.current = performance.now();
  const slow = setTimeout(() => setSlowCompile(true), 8000);
  setIsCompiling(true);
  setCompileError("");
  setCutOff(false);
  latestCutOffRef.current = false;
  const started = performance.now();

  try {
    // Build the project: wrapper + untouched source + the two generated files the wrapper loads (symbols, design).
    const prepared = prepareGraphs(code, graphs.list, designSettings, compileMeta());
    const input = await buildInput(prepared);

    lastTriedRef.current = inputKey(input);
    const result = await compiler.compile(input);

    if (!result.ok) {
      if (getEngineStatus().phase === "failed") return; // the engine didn't download: the preview says so, with \retry
      if (!lastGoodInputRef.current && (!navigator.onLine || droppedAtRef.current > compileStartRef.current)) {
        setCutOff(true);
        latestCutOffRef.current = true;
        if (navigator.onLine) pendingRef.current = true; // it's back already: once more
        return;
      }
      firstDoneRef.current = true;
      setCompileError(`${result.error}\n${result.log}`);
      return;
    }

    firstDoneRef.current = true;
    lastGoodInputRef.current = inputKey(input); // this exact input produced the PDF on screen
    setDrafting(prepared.drafts > 0);
    if (prepared.waiting > 0) finishLater();
    setPdfUrl((old) => {
      if (old && old !== result.pdfUrl) URL.revokeObjectURL(old); // free the paper's previous PDF
      return result.pdfUrl;
    });
    setPages(result.pages);
    setGoodLog(result.log);
    setCompileMs(performance.now() - started);
    syncRef.current = result.synctex ? parseSyncTex(result.synctex) : null;
    setCanSync(syncRef.current !== null);
    const added = showGraphRef.current && syncRef.current ? findGraphInSource(code, showGraphRef.current) : null;
    if (added && syncRef.current) {
      // Its caption, low in the panel, so the graph above it is in view. (Asked again when the graph's own page is in.)
      const lineOf = (at: number) => code.slice(0, at).split("\n").length;
      const caption = code.slice(added.start, added.end).lastIndexOf("\\caption");
      const spot = lineToPdf(syncRef.current, lineOf(caption === -1 ? added.end : added.start + caption));
      if (spot) setPdfMark((before) => ({ ...spot, n: (before?.n ?? 0) + 1, url: result.pdfUrl, down: 0.8, unlit: caption === -1 }));
      if (prepared.waiting === 0) showGraphRef.current = null;
    }
  } catch {
    setCompileError("Could not connect to the compilation service.");
  } finally {
    clearTimeout(slow);
    setSlowCompile(false);
    setIsCompiling(false);
    compilingRef.current = false;

    // Something changed while we were compiling: compile again with the newest content.
    if (pendingRef.current) {
      pendingRef.current = false;
      latestCompileRef.current();
    }
  }
}
// Keep latestCompileRef pointing at the newest handleCompile (which sees the newest state).
useEffect(() => {
  latestCompileRef.current = handleCompile;
  latestFinishRef.current = () => finishGraphs(code, graphs.list, designSettings, compileMeta());
});

// Graphs not compiled yet (new, or just changed) are compiled once the editor has been idle a moment, in the
// background; then the paper is compiled again with them. A compile asked for meanwhile waits its turn.
function finishLater() {
  if (finishingRef.current) return;
  finishingRef.current = true;
  setTimeout(async () => {
    if (compilingRef.current) {
      finishingRef.current = false;
      finishLater();
      return;
    }
    compilingRef.current = true;
    let built = false;
    try {
      built = await latestFinishRef.current();
    } catch {
      // (the graphs stay drawn in place)
    } finally {
      compilingRef.current = false;
      finishingRef.current = false;
    }
    if (built || pendingRef.current) {
      pendingRef.current = false;
      latestCompileRef.current();
    }
  }, 600);
}

// The TeX engine starts once the words are there to be read: on a first visit it's 40 MB and more, and beside it
// the editor took half a minute. On a phone or a slow line it waits for the first change, or for \compile.
const engine = useEngineStatus();
const [asked, setAsked] = useState(false); // the engine has been started, or may be
useEffect(() => {
  if (asked) return void warmEngine().catch(() => {}); // (a failure shows in the preview, with \retry)
  if (!editorReady || engineShouldWait()) return;
  const soon = requestAnimationFrame(() => setAsked(true));
  return () => cancelAnimationFrame(soon);
}, [asked, editorReady]);
useEffect(() => {
  // (Monaco comes from another server: if it doesn't come at all, the paper is still set)
  const late = setTimeout(() => !engineShouldWait() && setAsked(true), engineIsHere() ? 0 : 12_000);
  return () => clearTimeout(late);
}, []);
const changed = publishOpen || (draftLoaded && opened !== null && code !== opened); // (publishing needs the pdf)
useEffect(() => {
  if (!changed || asked) return;
  const soon = requestAnimationFrame(() => setAsked(true));
  return () => cancelAnimationFrame(soon);
}, [changed, asked]);
const retryEngine = () => {
  warmEngine().then(
    () => latestCompileRef.current(),
    () => {},
  );
};
// (it had failed for want of a connection: by itself, once there is one)
const onBackOnline = useEffectEvent(() => {
  const now = getEngineStatus();
  if (now.phase === "failed" && now.offline) retryEngine();
});
useEffect(() => {
  const back = () => onBackOnline();
  window.addEventListener("online", back);
  return () => window.removeEventListener("online", back);
}, []);

// LIVE PREVIEW: when the source or any design setting changes,
// wait until changes pause for 1 second, then compile. (The very first compile doesn't wait.)
useEffect(() => {
  if (!draftLoaded || !asked) return; // don't compile before the saved draft has loaded, or fetch the engine unasked

  const timer = setTimeout(
    () => {
      latestCompileRef.current();
    },
    firstDoneRef.current ? 1000 : 0,
  );

  // If anything changes again before 1 second passes, cancel this timer.
  // A new one starts, so we only compile once typing pauses.
  return () => clearTimeout(timer);
}, [
  draftLoaded,
  asked,
  code,
  references,
  abstract,
  backgroundColor,
  textColor,
  fontFamily,
  fontSize,
  lineSpacing,
  paragraphSpacing,
  textAlignment,
  pageMargin,
  paperSize,
  pageOrientation,
  showPageNumbers,
  pageNumberPosition,
  startingPageNumber,
  graphInk,
  graphs, // (a graph exported as a picture changes without its LaTeX changing)
  field,
  title,
  author,
]);
  // \cover: the cover's block in the source, written again from the panel's settings (lib/cover/cover.ts), with
  // the packages it needs added once (graphicx for its pictures, a font's package in the fonts block).
  const own = useMemo(() => inSource(code), [code]); // what its LaTeX says about the page itself: that wins over \design
  const paperIn = own.paper ?? paperSize;
  const sideways = own.landscape ? "landscape" : pageOrientation;
  const cover = useMemo(() => coverFromSource(code), [code]);
  const coverMeta = () => ({ title, author, abstract, textColor, pageAspect: pageAspectOf(paperIn, sideways) });
  function writeCover(source: string, next: Cover | null) {
    let out = withCover(source, next, coverMeta());
    if (next && (isPoster(next.layout) ? next.page : next.smallImage || next.background)) out = ensurePackage(out, GRAPHICX_PREAMBLE, HAS_GRAPHICX);
    return syncFragmentFonts(out);
  }
  function setCover(next: Cover | null) {
    changeSource((current) => writeCover(current, next));
  }
  // A poster cover's page 1: drawn here and stored with the paper's images whenever the poster changes.
  const posterPage = usePosterPage({
    cover,
    title,
    author,
    pageColor: backgroundColor,
    textColor,
    pageAspect: pageAspectOf(paperIn, sideways),
    documentId,
    ready: draftLoaded,
    onPage: (page, pageOf) =>
      changeSource((current) => {
        const c = coverFromSource(current);
        return c && isPoster(c.layout) ? writeCover(current, { ...c, page, pageOf }) : current;
      }),
  });
  // The paper's title, author or abstract (or its page shape or text color) changed: a cover that uses them follows.
  useEffect(() => {
    if (!draftLoaded) return;
    changeSource((current) => {
      const c = coverFromSource(current);
      return c ? writeCover(current, c) : current;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when those change
  }, [title, author, abstract, textColor, paperIn, sideways, draftLoaded]);

  // \download → everything: the paper's LaTeX (as <title>.tex), a main.tex that loads the design file and reads it
  // (so the folder compiles as it is: pdflatex main.tex), the design file, every image the paper uses and its
  // bibliography. The graphs stay in the LaTeX, as drawn; the compiled graph pages the editor uses aren't included.
  async function everythingFiles() {
    const input = await buildInput({ source: code, files: {}, drafts: 0, waiting: 0 });
    const name = safeTitle(title);
    const enc = new TextEncoder();
    return Object.entries(input.files).flatMap(([path, data]) => {
      if (path.startsWith("locus-graphs-")) return [];
      const file = path === "source.tex" ? `${name}.tex` : path;
      const text = path === "main.tex" && typeof data === "string" ? data.replace("\\input{source.tex}", () => `\\input{${name}.tex}`) : data;
      return [{ name: file, data: typeof text === "string" ? enc.encode(text) : text }];
    });
  }


  // What went wrong in the last compile, in plain words (null when it worked).
  // The paper's text helps point at a culprit TeX can't place (a } missing at the very end).
  const problem = useMemo(() => (compileError ? readTexLog(compileError.split("\n")[0], compileError, code, { title, author, abstract }) : null), [compileError, code, title, author, abstract]);
  const outline = useMemo(() => outlineOf(code), [code]);
  const words = useMemo(() => countWords(code), [code]);
  const currentSection = outline.filter((o) => o.line <= cursor.line).at(-1)?.line ?? null;
  const notes = useMemo(() => (problem ? [] : notesOn(code, goodLog)), [problem, code, goodLog]);
  const problemLine = problem && problem.file === "source.tex" && problem.line ? problem.line : null;

  // A red squiggle under the line the error is on (and its message on hover).
  function markProblem() {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    const line = problemLine && problemLine <= model.getLineCount() ? problemLine : null;
    monaco.editor.setModelMarkers(
      model,
      "latex",
      line && problem
        ? [{ startLineNumber: line, endLineNumber: line, startColumn: model.getLineFirstNonWhitespaceColumn(line) || 1, endColumn: model.getLineMaxColumn(line), message: problem.friendly, severity: monaco.MarkerSeverity.Error }]
        : notes
            .filter((n) => n.line <= model.getLineCount())
            .map((n) => ({ startLineNumber: n.line, endLineNumber: n.line, startColumn: n.from, endColumn: n.to, message: n.text, severity: monaco.MarkerSeverity.Warning })),
    );
  }
  const markProblemRef = useRef(markProblem);
  useEffect(() => {
    markProblemRef.current = markProblem;
    markProblem();
  });

  // Put the cursor on a line of the source (switching back to the LaTeX tab, and on narrow screens the editor, if needed).
  function jumpTo(line: number) {
    setPane("editor");
    const go = () => {
      const ed = editorRef.current;
      if (!ed) return;
      ed.revealLineInCenter(line);
      ed.setPosition({ lineNumber: line, column: 1 });
      ed.focus();
    };
    if (editorTab !== "latex") {
      setActiveEditorTab("latex");
      setTimeout(go, 400);
    } else go();
  }

  // A line of the source, shown in the PDF: lit with a band that fades, and scrolled to.
  // Every click in the source does this quietly (the page only moves if the line is out of view, and no panel
  // is switched). The footer's button and ⌥↵ ask outright: they bring the PDF out if it's hidden.
  function showInPdf(line = cursor.line, quiet = false) {
    const map = syncRef.current;
    const spot = map && line >= bodyLine(code) ? lineToPdf(map, line) : null; // (the preamble set nothing)
    if (!spot) return;
    if (!quiet) {
      setFocus(false); // the PDF is hidden in focus mode
      if (window.innerWidth < 1024) setPane("pdf"); // narrow screens show one pane at a time
    }
    setPdfMark((before) => ({ ...spot, n: (before?.n ?? 0) + 1, quiet }));
  }
  // A click in the PDF: go to the line of the source that set that spot.
  const pickInPdf = useCallback((spot: PdfSpot) => {
    const line = syncRef.current && pdfToLine(syncRef.current, spot);
    if (line) latestJumpRef.current(line);
  }, []);
  // ---------- The toolbar by a selection: bold, italic, size, color… for just that text ----------
  // (lib/latex/formatSelection.ts writes the LaTeX.) The selection is kept as offsets in the source, so it works
  // from the PDF preview too, even with another panel open instead of the source.
  const [selTool, setSelTool] = useState<{ anchor: Anchor; analysis: Analysis; from: "editor" | "pdf" } | null>(null);
  const selRangeRef = useRef<[number, number] | null>(null);
  const formattingRef = useRef(false); // the toolbar is changing the source (so the change doesn't close it)
  const currentSource = () => editorRef.current?.getModel()?.getValue() ?? code;

  // Where the editor's selection is on screen: from its first line to its last (null when scrolled out of sight).
  function editorAnchor(): Anchor | null {
    const ed = editorRef.current;
    const sel = ed?.getSelection();
    const node = ed?.getDomNode();
    if (!ed || !sel || !node) return null;
    const a = ed.getScrolledVisiblePosition(sel.getStartPosition());
    const b = ed.getScrolledVisiblePosition(sel.getEndPosition());
    if (!a || !b) return null;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) return null; // the editor is hidden (a phone showing the PDF)
    const top = box.top + a.top;
    const bottom = box.top + b.top + b.height;
    if (bottom < box.top + 4 || top > box.bottom - 4) return null;
    return { left: box.left + a.left, top: Math.max(top, box.top), bottom: Math.min(bottom, box.bottom) };
  }
  function selectEditorRange(start: number, end: number, reveal = false) {
    const ed = editorRef.current;
    const model = ed?.getModel();
    if (!ed || !model) return;
    const p = model.getPositionAt(start);
    const q = model.getPositionAt(end);
    const range = { startLineNumber: p.lineNumber, startColumn: p.column, endLineNumber: q.lineNumber, endColumn: q.column };
    ed.setSelection(range);
    if (reveal) ed.revealRangeInCenterIfOutsideViewport(range);
  }
  // The editor's selection, settled: the toolbar by it, or none.
  function readEditorSelection() {
    const ed = editorRef.current;
    const model = ed?.getModel();
    const sel = ed?.getSelection();
    if (!ed || !model || !sel || sel.isEmpty()) {
      setSelTool((t) => (t?.from === "editor" ? null : t));
      return;
    }
    const range: [number, number] = [model.getOffsetAt(sel.getStartPosition()), model.getOffsetAt(sel.getEndPosition())];
    const anchor = editorAnchor();
    selRangeRef.current = range;
    setSelTool(anchor ? { anchor, analysis: analyze(model.getValue(), ...range), from: "editor" } : null);
  }
  // Text selected in the PDF: SyncTeX finds its line, and the words are found near it; the editor selects them too.
  function readPdfSelection(picked: { page: number; x: number; y: number; text: string; box: Anchor }) {
    const map = syncRef.current;
    const line = map && pdfToLine(map, picked);
    const src = currentSource();
    const range = line ? sourceRangeFor(src, line, picked.text) : null;
    selRangeRef.current = range;
    if (!range) {
      setSelTool({ anchor: picked.box, analysis: { ok: false, reason: "couldn't find that in the source" }, from: "pdf" });
      return;
    }
    selectEditorRange(...range, true);
    setSelTool({ anchor: picked.box, analysis: analyze(src, ...range), from: "pdf" });
  }
  // Put a format on the selection (or take it off, or change it). The same text stays selected.
  function formatSelection(f: Format) {
    const range = selRangeRef.current;
    if (!range) return;
    const src = currentSource();
    const a = analyze(src, ...range);
    if (!a.ok) {
      setSelTool((t) => (t ? { ...t, analysis: a } : t));
      return;
    }
    const done = applyFormat(src, a.sel, f);
    formattingRef.current = true;
    changeSource(() => done.source);
    formattingRef.current = false;
    selRangeRef.current = [done.start, done.end];
    selectEditorRange(done.start, done.end);
    setSelTool((t) => (t ? { anchor: t.from === "editor" ? (editorAnchor() ?? t.anchor) : t.anchor, analysis: analyze(done.source, done.start, done.end), from: t.from } : t));
  }
  // ⌘B, ⌘I, ⌘U in the source: the editor's selection, then the format (or why it can't be).
  function formatKey(kind: FormatKind) {
    readEditorSelection();
    if (editorRef.current?.getSelection()?.isEmpty() === false) formatSelection({ kind });
  }
  const closeSelTool = useCallback(() => setSelTool(null), []);
  const pickTextInPdf = useCallback((picked: { page: number; x: number; y: number; text: string; box: Anchor }) => latestFormatRef.current.pdf(picked), []);
  type PdfPicked = { page: number; x: number; y: number; text: string; box: Anchor };
  const latestFormatRef = useRef<{ read: () => void; key: (kind: FormatKind) => void; pdf: (picked: PdfPicked) => void; edited: () => void; fromEditor: () => boolean }>({ read() {}, key() {}, pdf() {}, edited() {}, fromEditor: () => false });
  useEffect(() => {
    latestFormatRef.current = {
      read: readEditorSelection,
      key: formatKey,
      pdf: readPdfSelection,
      fromEditor: () => selTool?.from === "editor",
      edited: () => {
        if (!formattingRef.current) setSelTool(null);
      },
    };
  });

  // Focus mode: just the source, centered. ⌘⇧F, or \focus in the header.
  const toggleFocus = () => setFocus((on) => !on);
  const toggleProject = () => {
    rememberLayout(pdfWidth, !projectOpen);
    setProjectOpen(!projectOpen);
  };
  useEffect(() => {
    latestJumpRef.current = jumpTo;
    latestShowRef.current = showInPdf;
    latestFocusRef.current = toggleFocus;
  });
  // What autocomplete offers after \ref{ and \cite{: this paper's labels and references.
  useEffect(() => {
    setCompletionContext({
      labels: labelsOf(code),
      cites: parseBibtex(references).entries.map((e) => ({ key: e.key, detail: [bibAuthors(e), e.fields.year, bibPlain(e.fields.title ?? "")].filter(Boolean).join(", ").slice(0, 80) })),
    });
  }, [code, references]);

  // ⌘↵ / Ctrl+↵ compiles from anywhere on the page (the editor handles its own, plus ⌘S).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        latestFocusRef.current();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        latestCompileRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Little height (a phone on its side, or with its keyboard up): everything but the text and the top bar steps aside.
  const shell = useRef<HTMLElement>(null);
  useEffect(() => {
    const view = window.visualViewport;
    const fit = () => {
      const el = shell.current;
      const h = view?.height ?? window.innerHeight;
      if (!el || (view && view.scale > 1.05)) return; // (pinched in: that isn't a smaller screen)
      el.toggleAttribute("data-short", h < 520);
      el.style.height = h < window.innerHeight - 80 ? `${h}px` : ""; // (iPhones lay the keyboard over the page)
    };
    fit();
    const target = view ?? window;
    target.addEventListener("resize", fit);
    return () => target.removeEventListener("resize", fit);
  }, [notFound]);

  const saving = saveState === null || saveState.is === "saving";
  const unsaved = saveState !== null && !saving && saveState.is !== "saved";
  const saveLabel = saveState === null ? "loading" : unsaved ? "not saved" : saveState.is;

  if (notFound) {
    return (
      <main className="locus-read min-h-screen bg-ink text-paper">
        <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
          <h1 className="locus-head">document not found.</h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-soft">
            deleted, or made in another browser.
          </p>
          <Link href="/library" className="mt-6 inline-block text-sm font-medium underline underline-offset-4">
            back to my library
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main ref={shell} data-editor="" style={documentPaint(documentId, fields) as React.CSSProperties} className="locus-read group/ed flex h-dvh flex-col overflow-hidden bg-ink text-paper">
      {/* (the page's heading, for a screen reader: the title is shown in the header as a word, not as one) */}
      <h1 className="sr-only">{title.trim() || "Untitled Article"}, in the editor</h1>
      <header className={`relative flex h-14 shrink-0 group-data-[short]/ed:h-11 items-center justify-between gap-3 border-b-2 [border-image:var(--ombre)_1] px-4 transition-opacity duration-700 md:gap-6 md:px-5 ${candle ? "opacity-30 focus-within:opacity-100 hover:opacity-100" : ""}`}>
        <div className="flex min-w-0 items-center gap-3 md:gap-5">
          <Link href="/" aria-label="locus: home" className="flex min-h-10 shrink-0 items-center pointer-coarse:min-h-11 gap-2 text-accent">
            <LocusMark size={26} />
            <Wordmark className="text-[20px]! max-lg:hidden!" />
          </Link>
          <nav className="flex min-w-0 items-center gap-2.5 font-mono text-[14px]">
            <Link href="/library" className="hidden min-h-10 items-center text-accent underline-offset-[7px] hover:underline lg:inline-flex">
              {"\\library"}
            </Link>
            <span aria-hidden="true" className="h-3 w-3 shrink-0 [background:var(--ombre)]" />
            <span className="truncate font-sans text-[19px] font-bold tracking-[-0.02em] text-paper">{title.trim() || "untitled"}</span>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="mr-1 flex items-center gap-2 font-mono text-[14px] text-muted md:mr-2" aria-live="polite" title={saveLabel}>
            {saving ? <Rose label={null} /> : <span className={`h-1.5 w-1.5 rounded-full ${unsaved ? "bg-error" : "bg-paper"}`} />}
            <span className={unsaved ? "text-error" : "hidden md:inline"}>{saveLabel}</span>
          </span>
          <button
            onClick={slowCompile ? stopCompile : asked ? handleCompile : () => setAsked(true)}
            disabled={isCompiling && !slowCompile}
            title={slowCompile ? "Stop this compile" : "Compile now (⌘↵)"}
            className="flex min-h-10 items-center gap-2 border border-accent bg-accent px-3 pointer-coarse:min-h-11 font-mono text-[14px] text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-70"
          >
            {isCompiling ? <><Rose label={null} /> {slowCompile ? "\\stop" : "\\compiling"}</> : "\\compile"}
            <kbd className="hidden font-mono text-[14px] opacity-60 lg:inline">⌘↵</kbd>
          </button>
          <div className="hidden items-center gap-2 md:flex">
            {/* what the editor can do, at a glance */}
            <details
              className="relative max-lg:hidden"
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }}
            >
              <summary title="What the editor can do" className={`${HEAD_BTN} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                \keys
              </summary>
              <div className="absolute right-0 top-full z-40 mt-1 w-[360px] border border-rule-strong bg-ink p-4">
                <p className="font-mono text-[14px] text-muted">% the editor, at a glance</p>
                <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
                  {EDITOR_KEYS.map(([key, what]) => (
                    <div key={key} className="contents">
                      <dt className="whitespace-nowrap font-mono text-[14px] text-accent">{key}</dt>
                      <dd className="text-[15px] leading-5 text-soft">{what}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </details>
            <button onClick={toggleFocus} aria-pressed={focus} title={focus ? "Bring the panels back (⌘⇧F)" : "Just the source (⌘⇧F)"} className={`${HEAD_BTN} ${focus ? "border-accent text-accent" : ""}`}>
              {focus ? "\\unfocus" : "\\focus"}
            </button>
            <button onClick={() => setPublishOpen(true)} className={HEAD_BTN}>
              {"\\publish"}
            </button>
            <DownloadMenu title={title} pdfUrl={pdfUrl && !problem ? pdfUrl : null} drafting={drafting} tex={() => code} everything={everythingFiles} />
          </div>
          {/* Phones: publish and downloads fold into one menu. */}
          <details ref={phoneMenuRef} className="relative md:hidden">
            <summary aria-label="More" title="More" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center border border-rule font-mono text-[16px] text-soft transition-colors hover:border-accent hover:text-accent [&::-webkit-details-marker]:hidden">
              ⋯
            </summary>
            <div className="absolute right-0 top-full z-40 mt-1 flex w-52 flex-col border border-rule-strong bg-ink p-1.5">
              <button
                onClick={(e) => {
                  e.currentTarget.closest("details")?.removeAttribute("open");
                  setPublishOpen(true);
                }}
                className={MENU_ITEM}
              >
                {"\\publish"}
              </button>
              <DownloadMenu
                inline
                title={title}
                pdfUrl={pdfUrl && !problem ? pdfUrl : null}
                drafting={drafting}
                tex={() => code}
                everything={everythingFiles}
                onPicked={() => phoneMenuRef.current?.removeAttribute("open")}
              />
            </div>
          </details>
        </div>
        {/* while compiling: a light running along the bottom edge */}
        {isCompiling && <span aria-hidden="true" className="locus-progress absolute inset-x-0 -bottom-0.5 h-0.5" />}
      </header>

      {saveState && (
        <UnsavedBar
          state={saveState}
          onTheirs={() => {
            saverRef.current?.drop();
            setReads((n) => n + 1);
          }}
          onMine={() => void saverRef.current?.keepMine()}
        />
      )}
      {draftLoaded && (
        <LiveBar documentId={documentId} getDocument={getPublishDocument} getPdf={getPublishablePdf} getSync={getPublishableSync} publishOpen={publishOpen} />
      )}

      {publishOpen && (
        <PublishBar
          getDocument={getPublishDocument}
          getPdf={getPublishablePdf}
          getSync={getPublishableSync}
          broken={!!problem && !isCompiling}
          first={!pdfUrl}
          front={{ title, author, fields, setTitle, setAuthor, setFields }}
          onClose={() => setPublishOpen(false)}
        />
      )}

      {/* Narrow screens: one pane at a time. Tablets keep the project panel beside it, so only editor / pdf. */}
      <div role="tablist" aria-label="Panes" className={`${focus ? "hidden" : "flex"} h-11 shrink-0 items-stretch gap-1 border-b border-rule px-3 font-mono text-[14px] lg:hidden`}>
        {(["project", "editor", "pdf"] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={pane === p}
            onClick={() => setPane(p)}
            className={`${p === "project" ? "md:hidden" : ""} flex items-center gap-1.5 border-b-2 px-3 transition-colors ${
              pane === p ? "[border-image:var(--ombre)_1] text-paper" : "border-transparent text-muted hover:text-soft"
            }`}
          >
            {"\\" + p}
            {p === "pdf" && (problem ? <span className="h-1.5 w-1.5 rounded-full bg-error" title="The latest change didn't compile" /> : isCompiling ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : null)}
          </button>
        ))}
        {problem && pane !== "pdf" && (
          <button type="button" onClick={() => setPane("pdf")} className="ml-auto flex items-center gap-1.5 self-center truncate text-[14px] text-error hover:underline">
            1 error{problemLine ? `, l.${problemLine}` : ""}
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className={`${pane === "project" && !focus ? "flex w-full" : "hidden"} shrink-0 flex-col overflow-y-auto border-r border-rule group-data-[short]/ed:md:w-[200px] ${focus || !projectOpen ? "md:hidden" : "md:flex md:w-[272px]"}`}>
          {/* The file, and its outline: click a heading to go to it. */}
          <div className="border-b border-rule px-5 py-5">
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-[19px] font-bold tracking-[-0.02em]">sections</span>
              <span className="text-[15px] tabular-nums text-muted">{words.toLocaleString()} words</span>
            </p>
            {outline.length > 0 ? (
              <ol className="-mx-2 mt-3 flex flex-col">
                {outline.map((o) => {
                  const here = currentSection === o.line && editorTab === "latex";
                  return (
                    <li key={o.line}>
                      <button
                        type="button"
                        onClick={() => jumpTo(o.line)}
                        className={`group flex min-h-9 w-full items-center gap-2.5 px-2 py-1 text-left pointer-coarse:min-h-11 text-[16px] transition-colors ${here ? "[background:var(--wash)] font-bold text-paper" : "text-soft hover:bg-panel hover:text-paper"}`}
                        style={{ paddingLeft: 8 + o.level * 14 }}
                      >
                        <span className={`h-2 w-2 shrink-0 ${here ? "[background:var(--ombre)]" : "bg-rule-strong"}`} />
                        <span className="truncate">{o.title.toLowerCase()}</span>
                        <span className="ml-auto shrink-0 font-mono text-[14px] font-normal text-muted opacity-0 transition-opacity group-hover:opacity-100">l.{o.line}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="mt-4 font-mono text-[14px] leading-5 text-muted">add a \section{"{…}"} and it shows up here.</p>
            )}
          </div>

          {/* \maketitle's fields, labelled like the LaTeX they fill in. */}
          <div className="flex flex-col gap-5 px-5 py-5">
            <p className="font-mono text-[14px] leading-5 text-muted">% fills \maketitle</p>
            <Meta label={<span className={CMD}>\title</span>}>
              <input disabled={!draftLoaded} value={draftLoaded ? title : ""} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled Article" className={META_INPUT} />
            </Meta>
            <Meta label={<span className={CMD}>\author</span>}>
              <input disabled={!draftLoaded} value={draftLoaded ? author : ""} onChange={(e) => setAuthor(e.target.value)} placeholder="Your Name" className={META_INPUT} />
            </Meta>
            <Meta
              label={<><span className="text-hue-green">\begin</span><span className="text-muted">{"{"}</span><span className="text-hue-violet">abstract</span><span className="text-muted">{"}"}</span></>}
              after={<><span className="text-hue-green">\end</span><span className="text-muted">{"{"}</span><span className="text-hue-violet">abstract</span><span className="text-muted">{"}"}</span></>}
            >
              <textarea disabled={!draftLoaded} value={draftLoaded ? abstract : ""} onChange={(e) => setAbstract(e.target.value)} placeholder="Summarize your article..." rows={5} className={`${META_INPUT} resize-y text-[15px] leading-6`} />
            </Meta>
            <div>
              <p className="mb-1.5 font-mono text-[14px]">
                <span className={CMD}>\field</span>
                <span className="text-muted"> % where it shows up on discover</span>
              </p>
              <Fields value={fields} onChange={setFields} disabled={!draftLoaded} />
            </div>
          </div>
        </aside>

        <section className={`${focus || pane === "editor" ? "flex" : pane === "project" ? "hidden md:flex" : "hidden"} min-w-0 flex-1 flex-col bg-panel lg:flex ${focus ? "mx-auto max-w-[940px] border-x border-rule" : ""}`}>
          {/* focus mode is the scriptorium: light a candle, write until it burns down */}
          {focus && <Scriptorium words={words} onBurning={setCandle} />}
          <div className="flex h-[45px] shrink-0 items-end justify-between gap-1 border-b border-rule px-3">
            <div className="locus-more flex h-full min-w-0 items-end overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {/* the project panel, put away or brought back (remembered) */}
              {!focus && (
                <button
                  type="button"
                  onClick={toggleProject}
                  aria-expanded={projectOpen}
                  aria-label={projectOpen ? "Hide the project panel" : "Show the project panel"}
                  title={projectOpen ? "Hide the project panel" : "Show the project panel"}
                  className="mr-1 hidden h-10 w-8 items-center justify-center border border-transparent font-mono text-[15px] text-muted transition-colors hover:border-rule hover:text-accent md:flex"
                >
                  {projectOpen ? "‹" : "›"}
                </button>
              )}
              {EDITOR_TABS.filter(([key]) => (key === "chemistry" ? prefs.chemistry : key === "physics" ? prefs.physics : true)).map(([key, label]) => {
                const on = editorTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    title={TAB_SAYS[key]}
                    onClick={(e) => {
                      setActiveEditorTab(key);
                      e.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
                    }}
                    className={`h-full shrink-0 px-3 font-mono text-[14px] transition-colors ${on ? "[background:var(--ombre)] font-bold text-ink" : "text-soft hover:text-paper"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <MoreTabs prefs={prefs} onOpen={setActiveEditorTab} onClosed={(tab) => editorTab === tab && setActiveEditorTab("latex")} />
            <span className="ml-auto shrink-0 pb-3 pl-2 font-mono text-[14px] text-muted max-sm:hidden">{editorTab === "latex" ? "source.tex" : editorTab === "references" ? `${BIB_FILE}.bib` : ""}</span>
          </div>

          <div className="min-h-0 flex-1">
  {editorTab === "references" ? (
    <ReferencesPanel references={references} onChange={setReferences} source={code} onCite={(key) => insertSnippet(`\\cite{${key}}`, NO_PACKAGE, true)}
      onImport={(r) => {
        // a result from another paper: its statement where the cursor is, its paper in the references
        insertSnippet(r.latex, NO_PACKAGE);
        setReferences((bib) => (bib.includes(`{${r.bibKey},`) ? bib : `${bib.trim()}${bib.trim() ? "\n\n" : ""}${r.bib}\n`));
      }}
    />
  ) : editorTab === "physics" ? (
    <PhysicsPanel
      draft={physicsDraft}
      onDraft={setPhysicsDraft}
      source={code}
      cursor={cursorOffsetRef.current}
      onChangeSource={setCode}
      onInsert={(latex) => insertSnippet(latex, latex.includes("{circuitikz}") ? CIRCUITIKZ : TIKZ)}
    />
  ) : editorTab === "images" ? (
    <ImagesPanel
      documentId={documentId}
      source={code}
      cursor={cursorOffsetRef.current}
      onInsert={(latex) => insertSnippet(latex, GRAPHICX)}
      onUpdateInPaper={(id, latex) => setCode((c) => replaceGraphInSource(c, id, latex) ?? c)}
      onRemoveFromPaper={(id) => setCode((c) => removeGraphFromSource(c, id) ?? c)}
    />
  ) : editorTab === "chemistry" ? (
    <ChemistryPanel
      draft={chemDraft}
      onDraft={setChemDraft}
      source={code}
      cursor={cursorOffsetRef.current}
      onChangeSource={setCode}
      onInsert={(latex, inline) => insertSnippet(latex, latex.includes("\\chemfig") ? CHEMFIG : MHCHEM, inline)}
    />
  ) : editorTab === "cover" ? (
    <CoverPanel cover={cover} defaults={{ title, author, abstract, colors: { page: backgroundColor, text: textColor } }} documentId={documentId} fieldColor={fieldHex(field || "Mathematics", theme === "white")} pageAspect={pageAspectOf(paperIn, sideways)} page={posterPage} onChange={setCover} onDone={() => setActiveEditorTab("latex")} />
  ) : editorTab === "graphs" ? (
    <GraphsPanel
      graphs={graphs}
      color={fieldHex(field)}
      onChange={setGraphs}
      onInsert={insertGraph}
      source={code}
      cursor={cursorOffsetRef.current}
      design={designSettings}
      onUpdateInPaper={(id, latex) => setCode((c) => replaceGraphInSource(c, id, latex) ?? c)}
    />
  ) : editorTab !== "design" ? (
    <div className="flex h-full flex-col">
    {/* the first time only: where to type, and what \publish does */}
    <OneTimeHint id="editor" className="border-x-0! border-t-0! group-data-[short]/ed:hidden">
      % write between \begin{"{document}"} and \end{"{document}"}, and the page follows. \publish puts it on locus.
    </OneTimeHint>
    <EditorToolbar
      own={own}
      onList={() => makeList(editorRef.current)}
      onFormula={() => makeFormula(editorRef.current)}
      fontFamily={fontFamily} setFontFamily={setFontFamily}
      fontSize={fontSize} setFontSize={setFontSize}
      textColor={textColor} setTextColor={setTextColor}
      backgroundColor={backgroundColor} setBackgroundColor={setBackgroundColor}
      lineSpacing={lineSpacing} setLineSpacing={setLineSpacing}
      pageMargin={pageMargin} setPageMargin={setPageMargin}
      paperSize={paperSize} setPaperSize={setPaperSize}
      pageOrientation={pageOrientation} setPageOrientation={setPageOrientation}
      showPageNumbers={showPageNumbers} setShowPageNumbers={setShowPageNumbers}
      pageNumberPosition={pageNumberPosition} setPageNumberPosition={setPageNumberPosition}
      graphs={graphs.list}
      inPaper={graphs.list.filter((g) => findGraphInSource(code, g.id)).map((g) => g.id)}
      onInsertGraph={(g) => insertGraph(graphToLatex(g))}
      onOpenGraphs={() => setActiveEditorTab("graphs")}
      onAllSettings={() => setActiveEditorTab("design")}
    />
    <div className={`min-h-0 flex-1 ${editorShown ? "" : "[&_.monaco-editor]:invisible"}`}>
    <Editor
      height="100%"
      language="latex"
      theme={theme === "white" ? "locus-white" : "locus-black"}
      beforeMount={(monaco) => {
        setupLatex(monaco);
        registerCompletion(monaco);
      }}
      // Uncontrolled: Monaco owns the text while it is open, and tells React about each change.
      // (Passing value={code} back in let a render with a keystroke-old value reset the whole
      // document mid-typing, which threw the cursor to the end; see changeSource for edits from outside.)
      defaultValue={code}
      onChange={(value) => setCode(value ?? "")}
      loading={<SourceWhileLoading text={draftLoaded ? code : ""} size={editorLook.size} />}
      onMount={(editor, monaco) => {
        editorRef.current = editor;
        setEditorReady(true);
        setEditorShown(false);
        const started = performance.now();
        const settled = () => {
          const box = editor.getDomNode();
          const text = box?.querySelector(".monaco-scrollable-element");
          if (!box || !text || box.offsetHeight < 10) return false;
          return Math.abs(text.getBoundingClientRect().top - box.getBoundingClientRect().top) < 2;
        };
        // Back from another tab: where you were, or at what was just inserted.
        const arrive = () => {
          const at = cursorOffsetRef.current;
          const model = editor.getModel();
          const line = arriveRef.current;
          arriveRef.current = null;
          if (at === null || !model || editor.hasTextFocus()) return;
          const position = model.getPositionAt(at);
          editor.setPosition(position);
          setCursor({ line: position.lineNumber, col: position.column });
          if (line === null) editor.revealPositionInCenter(position);
          else editor.revealLineNearTop(line);
          if (line !== null && window.innerWidth >= 1024) editor.focus(); // (a phone's keyboard would cover it)
        };
        const check = () => {
          if (settled() || performance.now() - started > 1500)
            requestAnimationFrame(() => {
              arrive(); // (it has its size now: before that, it can't scroll to a line)
              setEditorShown(true);
            }); // (whatever happens, not later than that)
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
        if (loadedSourceRef.current !== null) {
          if (editor.getValue() !== loadedSourceRef.current) editor.getModel()?.setValue(loadedSourceRef.current);
          loadedSourceRef.current = null;
        }
        editor.onDidDispose(() => {
          if (editorRef.current === editor) editorRef.current = null;
        });
        monacoRef.current = monaco;
        // Remember the cursor position (Insert in the other tabs puts things there), and show it in the status bar.
        let shownLine = 0; // the line last lit in the PDF by a click
        editor.onDidChangeCursorPosition((e) => {
          const position = editor.getPosition();
          const model = editor.getModel();
          if (position && model && e.reason !== monaco.editor.CursorChangeReason.ContentFlush) cursorOffsetRef.current = model.getOffsetAt(position); // (a flush: the draft being loaded, not you)
          if (position) setCursor({ line: position.lineNumber, col: position.column });
          // A click on another line: light that line in the PDF. (Typing and the arrow keys leave the PDF alone.)
          if (e.source === "mouse" && position && position.lineNumber !== shownLine) {
            shownLine = position.lineNumber;
            latestShowRef.current(position.lineNumber, true);
          } else if (e.source !== "mouse") shownLine = 0;
        });
        // A selection, once it settles (the mouse let go, or shift-arrows paused): the format toolbar by it.
        let dragging = false;
        let settle: number | undefined;
        const readSoon = (ms: number) => {
          window.clearTimeout(settle);
          settle = window.setTimeout(() => latestFormatRef.current.read(), ms);
        };
        editor.onMouseDown(() => {
          dragging = true;
        });
        editor.onMouseUp(() => {
          dragging = false;
          readSoon(0);
        });
        editor.onDidChangeCursorSelection((e) => {
          if (e.source === "api") return; // the toolbar or the preview selecting
          if (e.selection.isEmpty()) readSoon(0);
          else if (!dragging) readSoon(250);
        });
        editor.onDidScrollChange(() => {
          if (latestFormatRef.current.fromEditor()) readSoon(60); // follow the text; a toolbar by the PDF stays put
        });
        editor.onDidChangeModelContent(() => latestFormatRef.current.edited());
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB, () => latestFormatRef.current.key("bold"));
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI, () => latestFormatRef.current.key("italic"));
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyU, () => latestFormatRef.current.key("underline"));
        // ⌘↵ compiles now; ⌘S too (instead of the browser's "save page").
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => latestCompileRef.current());
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => latestCompileRef.current());
        // ⌥↵ shows the cursor's line in the PDF; ⌘⇧F is focus mode.
        editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.Enter, () => latestShowRef.current());
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () => latestFocusRef.current());
        // Measure the typewriter font again once it has loaded, so the cursor lines up with the letters.
        document.fonts?.ready.then(() => monaco.editor.remeasureFonts());
        markProblemRef.current();
        // Tab indents, so there's another way out: Escape, then Tab (or shift Tab). \keys and the box's name say so.
        let leaving = false;
        editor.onKeyDown((e) => {
          const key = e.browserEvent.key;
          if (key === "Tab" && leaving) e.stopPropagation(); // the browser's own Tab then goes on to the next thing
          else if (key !== "Shift") leaving = key === "Escape";
        });
        editor.onDidFocusEditorText(() => (leaving = false));
      }}
      options={{
        ariaLabel: "The paper's LaTeX. Press Escape, then Tab, to leave",
        minimap: { enabled: false },
        // text size and wrapping: \settings → \writing (until you've saved settings, the editor's own 14.5px)
        fontSize: editorLook.size,
        lineHeight: Math.round(editorLook.size * 1.65),
        lineNumbers: "on",
        lineNumbersMinChars: 3,
        lineDecorationsWidth: 14,
        glyphMargin: false,
        wordWrap: editorLook.wrap ? "on" : "off",
        automaticLayout: true,
        scrollBeyondLastLine: false,
        wordBasedSuggestions: "off", // (only LaTeX is suggested: guessing at ordinary words took the Enter that ends a line)
        padding: { top: 20, bottom: 20 },
        tabSize: 2,
        fontFamily: monoFont,
        renderLineHighlight: "all",
        cursorBlinking: lessMotion() ? "solid" : "smooth",
        cursorSmoothCaretAnimation: lessMotion() ? "off" : "on",
        smoothScrolling: true,
        guides: { indentation: false },
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, useShadows: false },
      }}
    />
    </div>
    </div>
  ) : (
    <DesignPanel own={own} source={code} title={title} author={author} abstract={abstract} points={graphs.list.some(isPoints)} design={designSettings} onChange={setDesign} onBack={() => setActiveEditorTab("latex")} />
  )}
</div>

          <footer className="flex h-8 shrink-0 group-data-[short]/ed:hidden items-center justify-between gap-4 overflow-hidden whitespace-nowrap border-t border-rule px-4 font-mono text-[14px] text-muted">
            <span className="truncate">
              ln {cursor.line}, col {cursor.col}
              <span className="hidden sm:inline">, {words.toLocaleString()} words</span>
              {canSync && editorTab === "latex" && (
                <button type="button" onClick={() => showInPdf()} title="Show this line in the PDF (⌥↵). Clicking a line lights it there too." className="ml-3 hidden transition-colors hover:text-accent sm:inline">
                  show in pdf
                </button>
              )}
            </span>
            <span className="flex items-center gap-4">
              {problem ? (
                <button type="button" onClick={() => problemLine && jumpTo(problemLine)} className="flex items-center gap-1.5 text-error hover:underline">
                  <span className="h-1.5 w-1.5 rounded-full bg-error" />1 error{problemLine ? `, l.${problemLine}` : ""}
                </button>
              ) : (
                <span className="flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${pdfUrl ? "bg-paper" : engine.phase === "failed" ? "bg-error" : "bg-rule-strong"}`} />
                  {pdfUrl ? "compiles" : engineWords(engine, isCompiling) ? <EngineLine compiling={isCompiling} onRetry={retryEngine} /> : "not compiled yet"}
                </span>
              )}
              <span className="hidden xl:inline">latex, utf-8</span>
            </span>
          </footer>
        
        </section>

        {/* the divider: drag it to give the PDF more or less room (double-click: back to where it was) */}
        {!focus && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the PDF"
            title="Drag to resize. Double-click to reset."
            tabIndex={0}
            aria-valuenow={Math.round(pdfWidth)}
            aria-valuemin={22}
            aria-valuemax={70}
            onKeyDown={(e) => {
              const by = { ArrowLeft: 3, ArrowRight: -3 }[e.key];
              if (!by) return;
              e.preventDefault();
              const width = Math.min(70, Math.max(22, pdfWidth + by));
              setPdfWidth(width);
              rememberLayout(width, projectOpen);
            }}
            className="relative z-10 -mx-[3px] hidden w-[7px] shrink-0 cursor-col-resize touch-none transition-colors hover:bg-accent/40 active:bg-accent/70 lg:block"
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const row = e.currentTarget.parentElement?.getBoundingClientRect();
              if (row) setPdfWidth(Math.min(70, Math.max(22, ((row.right - e.clientX) / row.width) * 100)));
            }}
            onPointerUp={(e) => {
              e.currentTarget.releasePointerCapture(e.pointerId);
              rememberLayout(pdfWidth, projectOpen);
            }}
            onDoubleClick={() => {
              setPdfWidth(PDF_WIDTH);
              rememberLayout(PDF_WIDTH, projectOpen);
            }}
          />
        )}
        <aside
          className={`${focus ? "hidden" : `${pane === "pdf" ? "flex min-w-0 flex-1" : "hidden"} lg:flex lg:w-[var(--pdf)] lg:flex-none lg:shrink-0`} flex-col border-l border-rule`}
          style={{ "--pdf": `${pdfWidth}%` } as CSSProperties}
        >
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-rule px-4 font-mono text-[14px]">
            <span className="hidden text-soft lg:inline">{"\\pdf"}</span>
            <span className="flex items-center gap-2 text-[14px] text-muted">
              {isCompiling ? (
                <>
                  <Rose label={null} />
                  compiling
                </>
              ) : pdfUrl ? (
                `${pages ?? "?"} ${pages === 1 ? "page" : "pages"}${compileMs ? `, compiled in ${(compileMs / 1000).toFixed(1)}s` : ""}`
              ) : (
                "not compiled yet"
              )}
              <Meaning of="compile" className="max-lg:hidden" />
            </span>
          </div>

          {cutOff && (
            <p role="status" className="shrink-0 border-b border-rule bg-panel px-4 py-3 font-mono text-[14px] leading-5 text-soft">
              % you&apos;re offline, and part of LaTeX hasn&apos;t arrived. it compiles when you&apos;re back.
            </p>
          )}

          {/* The latest compile failed: what went wrong, in plain words, and where. */}
          {problem && (
            <div className="shrink-0 border-b border-rule bg-[color-mix(in_oklab,var(--color-ink),var(--color-error)_9%)] px-4 py-3">
              <p className="flex flex-wrap items-baseline gap-x-2 font-mono text-[14px]">
                <span className="h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full bg-error" />
                <span className="text-error">{"\\error"}</span>
                <span className="text-muted">{pdfUrl ? "your latest change didn't compile: below is the last version that did" : "nothing to show until this is fixed"}</span>
              </p>
              <p className="mt-2 text-[16px] leading-6 text-paper">{problem.friendly}</p>
              {problemLine && (
                <button
                  type="button"
                  onClick={() => jumpTo(problemLine)}
                  className="mt-2.5 flex w-full items-baseline gap-3 border border-error/60 bg-ink px-3 py-1.5 text-left font-mono text-[14px] transition-colors hover:bg-panel"
                >
                  <span className="shrink-0 text-error">l.{problemLine}</span>
                  <span className="truncate text-soft">{(code.split("\n")[problemLine - 1] ?? "").trim() || problem.near}</span>
                  <span className="ml-auto shrink-0 text-muted">go to line</span>
                </button>
              )}
              <details className="mt-2 font-mono text-[14px] text-muted">
                <summary className="cursor-pointer select-none hover:text-soft">full log</summary>
                <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap text-muted">{compileError}</pre>
              </details>
            </div>
          )}

          {/* It compiled, but something in it probably isn't what was meant (lib/compiler/notes.ts). */}
          {notes.length > 0 && (
            <ul aria-label="Worth a look" className="max-h-24 shrink-0 overflow-y-auto border-b border-rule bg-panel px-4 py-2 font-mono text-[14px]">
              {notes.map((n) => (
                <li key={`${n.line}:${n.from}`} className="flex items-baseline gap-3">
                  <button type="button" onClick={() => jumpTo(n.line)} className="flex min-w-0 flex-1 items-baseline gap-3 py-0.5 text-left text-soft transition-colors hover:text-paper">
                    <span className="shrink-0 text-paper">l.{n.line}</span>
                    <span>{n.text}</span>
                  </button>
                  {n.fix === "list" && editorTab === "latex" && (
                    <button type="button" onClick={() => makeList(editorRef.current, n.line)} className="locus-link shrink-0 text-paper">
                      make it a list
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {/* The PDF, on a dark desk. */}
          <div className="locus-desk locus-desk-dots relative min-h-0 flex-1">
            {pdfUrl ? (
              <PdfViewer url={pdfUrl} onPageCount={setPages} onPage={setPage} onPick={pickInPdf} onSelectText={canSync ? pickTextInPdf : undefined} mark={pdfMark} />
            ) : !problem ? (
              <div className="absolute inset-0 flex items-center justify-center p-8">
                <div className="flex aspect-[8.5/11] w-full max-w-[340px] flex-col items-center justify-center gap-4 border border-dashed border-rule-strong px-8 text-center">
                  {engine.phase !== "failed" && (isCompiling || !draftLoaded) ? <Rose size="page" pad={false} label={null} className="text-accent" /> : <LocusMark size={34} className="text-accent opacity-60" />}
                  <p className="font-mono text-[14px] text-soft">{engine.phase !== "failed" && (isCompiling || !draftLoaded) ? "\\compiling" : "\\pdf"}</p>
                  <p className="font-mono text-[14px] leading-5 text-muted">
                    {engineWords(engine, isCompiling) ? (
                      <>
                        <EngineLine compiling={isCompiling} onRetry={retryEngine} rose={false} />
                        {engine.phase === "downloading" && <span className="mt-2 block">only the first time. keep writing.</span>}
                      </>
                    ) : draftLoaded && !asked && engineShouldWait() ? (
                      <>
                        TeX is 60 MB, once per device. it comes when you change something, or{" "}
                        <button type="button" onClick={() => setAsked(true)} className="locus-link min-h-6 text-soft">
                          now
                        </button>
                      </>
                    ) : (
                      "your pdf shows up here as you write."
                    )}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex h-8 shrink-0 items-center justify-between gap-4 overflow-hidden whitespace-nowrap border-t border-rule px-4 font-mono text-[14px] text-muted">
            <span>
              {pdfUrl ? `page ${Math.min(page, pages ?? page)} / ${pages ?? 1}` : "page –"}
            </span>
            <span className="truncate">
              {paperIn.replace(/paper$/, "")}, {fontFamily.toLowerCase()}, {own.size ?? fontSize}
            </span>
          </div>
        </aside>
      </div>
      {selTool && typeof document !== "undefined" && createPortal(<SelectionToolbar key={`${selTool.anchor.left},${selTool.anchor.top}`} anchor={selTool.anchor} analysis={selTool.analysis} onApply={formatSelection} onClose={closeSelTool} />, document.body)}
    </main>
  );
}

// The URL id (useParams) only exists when someone actually visits the page,
// so the production pre-build needs a Suspense boundary to "wait" at.
export default function DocumentPage() {
  return (
    <Suspense fallback={<main className="locus-read min-h-screen bg-ink text-paper"><Rose size="page" className="mt-24" /></main>}>
      <ArticlePage />
    </Suspense>
  );
}
