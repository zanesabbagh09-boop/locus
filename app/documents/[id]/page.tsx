
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Editor from "@monaco-editor/react";
import GraphsPanel from "@/components/GraphsPanel";
import ChemistryPanel from "@/components/ChemistryPanel";
import ImagesPanel from "@/components/ImagesPanel";
import StructuresSection from "@/components/StructuresSection";
import PhysicsPanel from "@/components/PhysicsPanel";
import CircuitsSection from "@/components/CircuitsSection";
import EditorToolbar from "@/components/EditorToolbar";
import { graphToLatex } from "@/lib/graphs/pgf";
import { EMPTY_GRAPHS, type DocumentGraphs } from "@/lib/graphs/types";
import { PGFPLOTS_PREAMBLE } from "@/lib/graphs/pgf";
import { EXAMPLE_REACTION, HAS_MHCHEM, MHCHEM_PREAMBLE, type Reaction } from "@/lib/chem/reaction";
import { GRAPHICX_PREAMBLE, HAS_GRAPHICX, referencedImages } from "@/lib/images/figure";
import { loadImage } from "@/lib/images/store";
import { CHEMFIG_PREAMBLE, EXAMPLE_STRUCTURE, HAS_CHEMFIG, type Structure } from "@/lib/chem/structure";
import { EXAMPLE_FBD, HAS_TIKZ, TIKZ_PREAMBLE, type FreeBody } from "@/lib/physics/fbd";
import { CIRCUITIKZ_PREAMBLE, EXAMPLE_CIRCUIT, HAS_CIRCUITIKZ, type Circuit } from "@/lib/physics/circuit";
import { USES_CHEMFIG, loadTexHelper } from "@/lib/tex/helpers";
import type { CompileInput } from "@/lib/compiler";
import { findGraphInSource, replaceGraphInSource, removeGraphFromSource } from "@/lib/graphs/paper";
import { fieldHex } from "@/lib/fields";
import Wordmark from "@/components/Wordmark";
import { compiler } from "@/lib/compiler";
import PdfViewer from "@/components/PdfViewer";
import PublishBar from "@/components/PublishBar";
import { buildCompileInput } from "@/lib/design/buildCompileInput";
import { useParams } from "next/navigation";
import { documentStore, type TheoremDocument } from "@/lib/documents";
import { useTheme } from "@/lib/useTheme";



const starterCode = String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}

% Title, author, abstract, fonts, margins and page numbers come from the theorem panels.
% To override one from here instead, write it yourself, e.g. \title{...}

\begin{document}

\maketitle

\section{Introduction}

Begin writing your article here.

\section{Main Discussion}

\section{Conclusion}

\end{document}`;

function ArticlePage() {
  const theme = useTheme();
  const [code, setCode] = useState(starterCode);
const [draftLoaded, setDraftLoaded] = useState(false);
const [saveStatus, setSaveStatus] = useState("Loading draft...");
const [title, setTitle] = useState("Untitled Article");
const [author, setAuthor] = useState("Your Name");
const [abstract, setAbstract] = useState("");
const [field, setField] = useState("");
const [activeEditorTab, setActiveEditorTab] = useState<"latex" | "design" | "graphs" | "chemistry" | "physics" | "images">("latex");
const [reactionDraft, setReactionDraft] = useState<Reaction>(EXAMPLE_REACTION); // the CHEMISTRY tab's boxes, kept while the page is open
const [structureDraft, setStructureDraft] = useState<Structure>(EXAMPLE_STRUCTURE); // same, for structures
const [fbdDraft, setFbdDraft] = useState<FreeBody>(EXAMPLE_FBD); // the PHYSICS tab's diagram
const [circuitDraft, setCircuitDraft] = useState<Circuit>(EXAMPLE_CIRCUIT); // and its circuit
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
const [fontSize, setFontSize] = useState("12pt");
// ---------- Which document is open (from the URL /documents/[id]) ----------
const params = useParams<{ id: string }>();
const documentId = params.id;
const [notFound, setNotFound] = useState(false);
const createdAtRef = useRef(Date.now()); // original creation time, kept when saving
const lastSavedRef = useRef(""); // last saved content, so just opening a document does not count as an edit

// ---------- Load the document ----------
useEffect(() => {
  let cancelled = false;
  (async () => {
    const doc = await documentStore.get(documentId);
    if (cancelled) return;
    if (!doc) {
      setNotFound(true);
      return;
    }
    createdAtRef.current = doc.createdAt;
    lastSavedRef.current = JSON.stringify({ source: doc.source, metadata: doc.metadata, design: doc.design, graphs: doc.graphs ?? EMPTY_GRAPHS });

    setCode(doc.source);
    setTitle(doc.metadata.title);
    setAuthor(doc.metadata.author);
    setAbstract(doc.metadata.abstract);
    setField(doc.metadata.field ?? "");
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

    setDraftLoaded(true);
    setSaveStatus("Saved");
  })();
  return () => {
    cancelled = true;
  };
}, [documentId]);

// ---------- Autosave: 0.6 s after the last change ----------
useEffect(() => {
  if (!draftLoaded) return;

  const content = {
    source: code,
    metadata: { title, author, abstract, field },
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
    },
    graphs,
  };
  const snapshot = JSON.stringify(content);
  if (snapshot === lastSavedRef.current) return; // nothing changed since the last save

  setSaveStatus("Saving...");
  const timer = setTimeout(async () => {
    await documentStore.save({
      id: documentId,
      createdAt: createdAtRef.current,
      updatedAt: Date.now(),
      ...content,
    });
    lastSavedRef.current = snapshot;
    setSaveStatus("Saved");
  }, 600);

  return () => clearTimeout(timer);
}, [
  draftLoaded,
  documentId,
  code,
  title,
  author,
  abstract,
  field,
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
  graphs,
]);
// ---------- Insert a graph from the GRAPHS tab ----------
// At the last cursor position if it is inside the document body, otherwise just before \\end{document}.
// Adds pgfplots to the preamble if the paper does not load it yet, then switches back to the LaTeX tab.
// Never insert inside an existing block (a figure, an equation, …) or in the middle of a line:
// move to just after that block, or to the end of the line.
function safeInsertPoint(source: string, at: number, end: number) {
  const blocks = /\\begin\{(figure|table|equation|align|gather|multline|tikzpicture|tabular)(\*?)\}[\s\S]*?\\end\{\1\2\}/g;
  for (let m = blocks.exec(source); m; m = blocks.exec(source)) {
    if (at > m.index && at < m.index + m[0].length) return m.index + m[0].length;
  }
  const lineEnd = source.indexOf("\n", at);
  const spot = lineEnd === -1 ? source.length : lineEnd;
  return end !== -1 ? Math.min(spot, end) : spot;
}

// The package each kind of snippet needs in the preamble.
const PGFPLOTS = { line: PGFPLOTS_PREAMBLE, test: /\\usepackage(\[[^\]]*\])?\{[^}]*pgfplots/ };
const MHCHEM = { line: MHCHEM_PREAMBLE, test: HAS_MHCHEM };
const GRAPHICX = { line: GRAPHICX_PREAMBLE, test: HAS_GRAPHICX };
const CHEMFIG = { line: CHEMFIG_PREAMBLE, test: HAS_CHEMFIG };
const TIKZ = { line: TIKZ_PREAMBLE, test: HAS_TIKZ };
const CIRCUITIKZ = { line: CIRCUITIKZ_PREAMBLE, test: HAS_CIRCUITIKZ };

function insertGraph(latex: string) {
  insertSnippet(latex, PGFPLOTS);
}

// Put LaTeX into the paper and make sure the preamble loads the package it needs.
// inline: exactly at the cursor (a reaction inside a sentence). Otherwise on its own lines, never inside another block.
function insertSnippet(latex: string, pkg: { line: string; test: RegExp }, inline = false) {
  setCode((current) => {
    let source = current;
    const beginTag = "\\begin{document}";
    const begin = source.indexOf(beginTag);
    const end = source.lastIndexOf("\\end{document}");
    let at = cursorOffsetRef.current;
    if (at === null || begin === -1 || at < begin + beginTag.length || (end !== -1 && at > end)) {
      at = end !== -1 ? end : source.length;
    }
    if (!inline) at = safeInsertPoint(source, at, end);
    const piece = inline ? latex : "\n" + latex + "\n";
    source = source.slice(0, at) + piece + source.slice(at);
    let after = at + piece.length; // the next Insert goes right after this one
    if (!pkg.test.test(source) && begin !== -1) {
      source = source.slice(0, begin) + pkg.line + "\n\n" + source.slice(begin);
      after += pkg.line.length + 2; // everything below moved down by the added lines
    }
    cursorOffsetRef.current = after;
    return source;
  });
  setActiveEditorTab("latex");
}

const [isCompiling, setIsCompiling] = useState(false);
const [compileError, setCompileError] = useState("");
const [pdfUrl, setPdfUrl] = useState<string | null>(null);
const [pages, setPages] = useState<number | null>(null);
// Live preview bookkeeping (refs: remembered between renders, never redraw the screen)
const compilingRef = useRef(false); // is a compile running right now?
const pendingRef = useRef(false); // did something change while it was running?
const latestCompileRef = useRef<() => void>(() => {}); // always points at the newest handleCompile

// ---------- Publishing ----------
const [publishOpen, setPublishOpen] = useState(false);
const lastGoodInputRef = useRef(""); // the compile input behind the PDF currently on screen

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
};

// The draft exactly as it is on screen right now.
function getPublishDocument(): TheoremDocument {
  return {
    id: documentId,
    createdAt: createdAtRef.current,
    updatedAt: Date.now(),
    source: code,
    metadata: { title, author, abstract, field },
    design: designSettings,
    graphs,
  };
}

// The compile project: wrapper + your LaTeX + design file, plus the bytes of every uploaded image the paper uses.
async function buildInput(): Promise<CompileInput> {
  const input = buildCompileInput(code, designSettings, { title, author, abstract });
  const files: CompileInput["files"] = { ...input.files };
  const names = referencedImages(code);
  const loaded = await Promise.all(names.map((n) => loadImage(documentId, n).then((l) => l.bytes, () => null)));
  names.forEach((n, k) => {
    const bytes = loaded[k];
    if (bytes) files[n] = bytes; // a missing one: LaTeX's error will name the file
  });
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

// The preview PDF, but only if it matches what is on screen and has no errors.
async function getPublishablePdf(): Promise<Blob> {
  if (compileError) throw new Error("Fix the LaTeX errors shown in the preview first.");
  const current = inputKey(await buildInput());
  if (!pdfUrl || isCompiling || current !== lastGoodInputRef.current) {
    throw new Error("The preview is still updating. Try again in a moment.");
  }
  return (await fetch(pdfUrl)).blob();
}

async function handleCompile() {
  // A compile is already running: note that another one is needed, and stop here.
  // The running compile will start a fresh one when it finishes.
  if (compilingRef.current) {
    pendingRef.current = true;
    return;
  }
  compilingRef.current = true;
  setIsCompiling(true);
  setCompileError("");

  try {
    // Build the 3-file project: wrapper + untouched source + generated design file.
    const input = await buildInput();

    const result = await compiler.compile(input);

    if (!result.ok) {
      setCompileError(`${result.error}\n${result.log}`);
      return;
    }

    lastGoodInputRef.current = inputKey(input); // this exact input produced the PDF on screen
    setPdfUrl((old) => {
      if (old && old !== result.pdfUrl) URL.revokeObjectURL(old); // free the paper's previous PDF
      return result.pdfUrl;
    });
    setPages(result.pages);
  } catch {
    setCompileError("Could not connect to the compilation service.");
  } finally {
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
});

// LIVE PREVIEW: when the source or any design setting changes,
// wait until changes pause for 1 second, then compile.
useEffect(() => {
  if (!draftLoaded) return; // don't compile before the saved draft has loaded

  const timer = setTimeout(() => {
    latestCompileRef.current();
  }, 1000);

  // If anything changes again before 1 second passes, cancel this timer.
  // A new one starts, so we only compile once typing pauses.
  return () => clearTimeout(timer);
}, [
  draftLoaded,
  code,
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
  title,
  author,
]);
  function downloadTex() {
    const file = new Blob([code], { type: "text/plain" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = "article.tex";
    link.click();

    URL.revokeObjectURL(url);
  }


  if (notFound) {
    return (
      <main className="min-h-screen bg-ink text-paper">
        <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
          <p className="mb-6 text-xs font-medium text-paper/65">LOCUS / DOCUMENT</p>
          <h1 className="text-5xl font-semibold leading-[1.06] tracking-[-0.045em]">Document not found.</h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-paper/80">
            It may have been deleted, or it was created in a different browser.
          </p>
          <Link href="/library" className="mt-6 inline-block text-sm font-medium underline underline-offset-4">
            Back to My Library →
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-ink text-paper">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-paper px-6">
        <div className="flex items-center gap-8">
          <Link href="/"><Wordmark className="text-3xl" scratch={2} /></Link>

          <span className="text-xs text-paper/65">
            / MY LIBRARY / DOCUMENT
          </span>
        </div>

        
<div className="flex items-center gap-3">
  <span className="text-xs text-paper/50">
  {saveStatus}
</span>

  <Link
    href="/library"
    className="border border-paper px-4 py-2 text-xs transition-colors hover:bg-paper hover:text-ink"
  >
    BACK
  </Link>

  <button
    onClick={handleCompile}
    disabled={isCompiling}
    className="border border-paper px-4 py-2 text-xs transition-colors hover:bg-paper hover:text-ink disabled:opacity-50"
  >
    {isCompiling ? "COMPILING..." : "COMPILE"}
  </button>
  <button
    onClick={() => setPublishOpen(true)}
    className="border border-paper px-4 py-2 text-xs transition-colors hover:bg-paper hover:text-ink"
  >
    PUBLISH
  </button>
  <button onClick={downloadTex}
    className="border border-paper bg-paper px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-transparent hover:text-paper"
  >
    DOWNLOAD .TEX ↓
  </button>
</div>

      </header>

      {publishOpen && (
        <PublishBar
          getDocument={getPublishDocument}
          getPdf={getPublishablePdf}
          onClose={() => setPublishOpen(false)}
        />
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-64 shrink-0 border-r border-paper/40 p-5 md:block">
          <p className="mb-6 text-xs text-paper/50">
            PROJECT
          </p>

          <div className="flex items-center gap-3 border border-paper/40 bg-paper/10 px-3 py-3">
            <span className="text-sm text-paper/70">TEX</span>
            <span className="text-sm">article.tex</span>
          </div>

          <div className="mt-10">
  <p className="mb-5 text-xs text-paper/50">
    DOCUMENT SETTINGS
  </p>

  <div className="space-y-5">
    <div>
      <label className="mb-2 block text-xs text-paper/50">
        TITLE
      </label>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Untitled Article"
        className="w-full border border-paper/20 bg-transparent px-3 py-2 text-xs outline-none focus:border-paper"
      />
    </div>

    <div>
      <label className="mb-2 block text-xs text-paper/50">
        AUTHOR
      </label>
      <input
        value={author}
        onChange={(e) => setAuthor(e.target.value)}
        placeholder="Your Name"
        className="w-full border border-paper/20 bg-transparent px-3 py-2 text-xs outline-none focus:border-paper"
      />
    </div>

    <div>
      <label className="mb-2 block text-xs text-paper/50">
        ABSTRACT
      </label>
      <textarea
        value={abstract}
        onChange={(e) => setAbstract(e.target.value)}
        placeholder="Summarize your article..."
        rows={5}
        className="w-full resize-y border border-paper/20 bg-transparent px-3 py-2 text-xs leading-5 outline-none focus:border-paper"
      />
    </div>

    <div>
      <label className="mb-2 block text-xs text-paper/50">
        FIELD
      </label>
      <select
        value={field}
        onChange={(e) => setField(e.target.value)}
        className="w-full border border-paper/20 bg-ink px-3 py-2 text-xs outline-none focus:border-paper"
      >
        <option value="">Choose a field</option>
        <option value="Mathematics">Mathematics</option>
        <option value="Physics">Physics</option>
        <option value="Computer Science">Computer Science</option>
        <option value="Economics">Economics</option>
        <option value="Biology">Biology</option>
        <option value="Psychology">Psychology</option>
        <option value="Philosophy">Philosophy</option>
        <option value="Other">Other</option>
      </select>
    </div>
  </div>
</div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col bg-panel">
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-paper/10 px-5">
  <div className="flex h-full items-center gap-6">
    <button
      onClick={() => setActiveEditorTab("latex")}
      className={`h-full border-b-2 px-1 text-xs transition-colors ${
        activeEditorTab === "latex" || activeEditorTab === "design"
          ? "border-paper text-paper"
          : "border-transparent text-paper/40 hover:text-paper"
      }`}
    >
      LATEX
    </button>

    <button
      onClick={() => setActiveEditorTab("graphs")}
      className={`h-full border-b-2 px-1 text-xs transition-colors ${
        activeEditorTab === "graphs"
          ? "border-paper text-paper"
          : "border-transparent text-paper/40 hover:text-paper"
      }`}
    >
      GRAPHS
    </button>

    <button
      onClick={() => setActiveEditorTab("chemistry")}
      className={`h-full border-b-2 px-1 text-xs transition-colors ${
        activeEditorTab === "chemistry"
          ? "border-paper text-paper"
          : "border-transparent text-paper/40 hover:text-paper"
      }`}
    >
      CHEMISTRY
    </button>

    <button
      onClick={() => setActiveEditorTab("physics")}
      className={`h-full border-b-2 px-1 text-xs transition-colors ${
        activeEditorTab === "physics"
          ? "border-paper text-paper"
          : "border-transparent text-paper/40 hover:text-paper"
      }`}
    >
      PHYSICS
    </button>

    <button
      onClick={() => setActiveEditorTab("images")}
      className={`h-full border-b-2 px-1 text-xs transition-colors ${
        activeEditorTab === "images"
          ? "border-paper text-paper"
          : "border-transparent text-paper/40 hover:text-paper"
      }`}
    >
      IMAGES
    </button>
  </div>

  <span className="text-xs text-paper/40">
    {activeEditorTab === "physics" ? "PHYSICS" : activeEditorTab === "images" ? "IMAGES" : activeEditorTab === "chemistry" ? "CHEMISTRY" : activeEditorTab === "graphs" ? "GRAPHS" : activeEditorTab === "design" ? "ALL SETTINGS" : "LATEX EDITOR"}
  </span>
</div>

          <div className="min-h-0 flex-1">
  {activeEditorTab === "physics" ? (
    <PhysicsPanel
      draft={fbdDraft}
      onDraft={setFbdDraft}
      source={code}
      onChangeSource={setCode}
      onInsert={(latex) => insertSnippet(latex, TIKZ)}
    >
      <CircuitsSection
        draft={circuitDraft}
        onDraft={setCircuitDraft}
        source={code}
        onChangeSource={setCode}
        onInsert={(latex) => insertSnippet(latex, CIRCUITIKZ)}
      />
    </PhysicsPanel>
  ) : activeEditorTab === "images" ? (
    <ImagesPanel
      documentId={documentId}
      source={code}
      onInsert={(latex) => insertSnippet(latex, GRAPHICX)}
      onUpdateInPaper={(id, latex) => setCode((c) => replaceGraphInSource(c, id, latex) ?? c)}
      onRemoveFromPaper={(id) => setCode((c) => removeGraphFromSource(c, id) ?? c)}
    />
  ) : activeEditorTab === "chemistry" ? (
    <ChemistryPanel
      draft={reactionDraft}
      onDraft={setReactionDraft}
      source={code}
      onInsert={(latex, inline) => insertSnippet(latex, MHCHEM, inline)}
      onChangeSource={setCode}
    >
      <StructuresSection
        draft={structureDraft}
        onDraft={setStructureDraft}
        source={code}
        onChangeSource={setCode}
        onInsert={(latex, inline) => insertSnippet(latex, CHEMFIG, inline)}
      />
    </ChemistryPanel>
  ) : activeEditorTab === "graphs" ? (
    <GraphsPanel
      graphs={graphs}
      color={fieldHex(field)}
      onChange={setGraphs}
      onInsert={insertGraph}
      source={code}
      onUpdateInPaper={(id, latex) => setCode((c) => replaceGraphInSource(c, id, latex) ?? c)}
      onRemoveFromPaper={(id) => setCode((c) => removeGraphFromSource(c, id) ?? c)}
    />
  ) : activeEditorTab === "latex" ? (
    <div className="flex h-full flex-col">
    <EditorToolbar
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
    <div className="min-h-0 flex-1">
    <Editor
      height="100%"
      language="latex"
      theme={theme === "day" ? "vs" : "vs-dark"}
      value={code}
      onChange={(value) => setCode(value ?? "")}
      onMount={(editor) => {
        // Remember the cursor position, so Insert (in the GRAPHS tab) puts the graph there.
        editor.onDidChangeCursorPosition(() => {
          const position = editor.getPosition();
          const model = editor.getModel();
          if (position && model) cursorOffsetRef.current = model.getOffsetAt(position);
        });
      }}
      options={{
        minimap: { enabled: false },
        fontSize: 14,
        lineNumbers: "on",
        wordWrap: "on",
        automaticLayout: true,
        scrollBeyondLastLine: false,
        padding: { top: 20, bottom: 20 },
        tabSize: 2,
        fontFamily: "monospace",
      }}
    />
    </div>
    </div>
  ) : (
    <div className="h-full overflow-y-auto p-8 text-paper">
      <div className="mx-auto max-w-xl space-y-10">
        <div>
          <button onClick={() => setActiveEditorTab("latex")} className="mb-6 border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink">
            ← Back to LaTeX
          </button>
          <h2 className="text-xl font-medium">All settings</h2>
          <p className="mt-2 text-sm text-paper/50">
            Customize the appearance of your entire document.
          </p>
        </div>

        <div>
  <h3 className="mb-4 text-xs text-paper/50">
    PAGE APPEARANCE
  </h3>

  {/* Background color */}
  <div className="flex items-center justify-between border-b border-paper/15 py-4">
    <div>
      <p className="text-sm">Background color</p>
      <p className="mt-1 text-xs text-paper/40">
        Default color for every page
      </p>
    </div>

    <input
      type="color"
      value={backgroundColor}
      onChange={(e) => setBackgroundColor(e.target.value)}
      className="h-10 w-14 cursor-pointer border-0 bg-transparent"
    />
  </div>

  {/* Text color */}
  <div className="flex items-center justify-between border-b border-paper/15 py-4">
    <div>
      <p className="text-sm">Text color</p>
      <p className="mt-1 text-xs text-paper/40">
        Default color for document text
      </p>
    </div>

    <input
      type="color"
      value={textColor}
      onChange={(e) => setTextColor(e.target.value)}
      className="h-10 w-14 cursor-pointer border-0 bg-transparent"
    />
  </div>

  {/* Page margins */}
  <div className="border-b border-paper/15 py-4">
    <div className="mb-3">
      <p className="text-sm">Page margins</p>
      <p className="mt-1 text-xs text-paper/40">
        Control the spacing around your document
      </p>
    </div>

    <select
      value={pageMargin}
      onChange={(e) => setPageMargin(e.target.value)}
      className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
    >
      <option value="0.5in">Narrow — 0.5 inches</option>
      <option value="1in">Standard — 1 inch</option>
      <option value="1.5in">Wide — 1.5 inches</option>
    </select>
  </div>

  {/* Paper size */}
  <div className="border-b border-paper/15 py-4">
    <div className="mb-3">
      <p className="text-sm">Paper size</p>
      <p className="mt-1 text-xs text-paper/40">
        Choose the dimensions of your document
      </p>
    </div>

    <select
      value={paperSize}
      onChange={(e) => setPaperSize(e.target.value)}
      className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
    >
      <option value="letterpaper">US Letter — 8.5 × 11 in</option>
      <option value="a4paper">A4 — 210 × 297 mm</option>
    </select>
  </div>
</div>
<div>
  <div className="mt-6">
  <label className="mb-3 block text-sm">
    Page orientation
  </label>

  <select
    value={pageOrientation}
    onChange={(e) => setPageOrientation(e.target.value)}
    className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
  >
    <option value="portrait">Portrait</option>
    <option value="landscape">Landscape</option>
  </select>

  <p className="mt-2 text-xs leading-5 text-paper/40">
    Choose the orientation of your document pages.
  </p>
</div>
<div className="mt-8 border-t border-paper/20 pt-6">
  <h3 className="mb-4 text-sm font-medium">
    Page numbering
  </h3>

  <label className="flex items-center gap-3 text-sm">
    <input
      type="checkbox"
      checked={showPageNumbers}
      onChange={(e) => setShowPageNumbers(e.target.checked)}
    />
    Show page numbers
  </label>

  <div className="mt-6">
    <label className="mb-3 block text-sm">
      Number position
    </label>

    <select
      value={pageNumberPosition}
      onChange={(e) => setPageNumberPosition(e.target.value)}
      className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
    >
      <option value="center">Bottom center</option>
      <option value="left">Bottom left</option>
      <option value="right">Bottom right</option>
    </select>
  </div>

  <div className="mt-6">
    <label className="mb-3 block text-sm">
      Starting page number
    </label>

    <input
      type="number"
      min="1"
      value={startingPageNumber}
      onChange={(e) => setStartingPageNumber(e.target.value)}
      className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
    />
  </div>
</div>
          <h3 className="mb-4 text-xs text-paper/50">
            TYPOGRAPHY
          </h3>

          <label className="mb-3 block text-sm">
            Document font
          </label>

          <select
            value={fontFamily}
            onChange={(e) => setFontFamily(e.target.value)}
            className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
          >
            <option value="Computer Modern">Computer Modern</option>
            <option value="Latin Modern">Latin Modern</option>
            <option value="Times">Times-style (newtx)</option>
            <option value="Kp-Fonts">Kp-Fonts</option>
            <option value="Libertinus">Libertinus</option>
            <option value="EB Garamond">EB Garamond</option>
            <option value="Charter">Charter</option>
            <option value="Helvetica">Helvetica-style (TeX Gyre Heros)</option>
            <option value="Fira Sans">Fira Sans</option>
          </select>
<div className="mt-6">
  <label className="mb-3 block text-sm">
    Font size
  </label>

  <select
    value={fontSize}
    onChange={(e) => setFontSize(e.target.value)}
    className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
  >
    <option value="10pt">10 pt — Small</option>
    <option value="11pt">11 pt — Compact</option>
    <option value="12pt">12 pt — Standard</option>
    <option value="14pt">14 pt — Large</option>
  </select>
<div className="mt-6">
  <label className="mb-3 block text-sm">
    Line spacing
  </label>

  <select
    value={lineSpacing}
    onChange={(e) => setLineSpacing(e.target.value)}
    className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
  >
    <option value="1.0">Single (1.0)</option>
    <option value="1.15">1.15</option>
    <option value="1.5">1.5</option>
    <option value="2.0">Double (2.0)</option>
  </select>

  <p className="mt-2 text-xs leading-5 text-paper/40">
    Controls the vertical spacing between lines of text.
  </p>
</div>
<div className="mt-6">
  <label className="mb-3 block text-sm">
    Paragraph spacing
  </label>

  <select
    value={paragraphSpacing}
    onChange={(e) => setParagraphSpacing(e.target.value)}
    className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
  >
    <option value="0pt">None</option>
    <option value="6pt">Small (6pt)</option>
    <option value="12pt">Medium (12pt)</option>
    <option value="18pt">Large (18pt)</option>
  </select>

  <p className="mt-2 text-xs leading-5 text-paper/40">
    Controls the space between paragraphs.
  </p>
</div>
<div className="mt-6">
  <label className="mb-3 block text-sm">
    Text alignment
  </label>

  <select
    value={textAlignment}
    onChange={(e) => setTextAlignment(e.target.value)}
    className="w-full border border-paper/20 bg-ink px-4 py-3 text-sm outline-none focus:border-paper"
  >
    <option value="left">Left</option>
    <option value="center">Center</option>
    <option value="right">Right</option>
    <option value="justify">Justified</option>
  </select>

  <p className="mt-2 text-xs leading-5 text-paper/40">
    Controls how text is aligned across the page.
  </p>
</div>
  <p className="mt-2 text-xs leading-5 text-paper/40">
    Controls the default size of your document text.
  </p>
</div>
          <p className="mt-2 text-xs leading-5 text-paper/40">
            Font selection will control the typography of the compiled PDF.
          </p>
        </div>

        <div className="border border-paper/15 p-5">
          <h3 className="mb-4 text-xs text-paper/50">
            DESIGN PREVIEW
          </h3>

          <div
            className="p-6"
            style={{
              backgroundColor: backgroundColor,
              color: textColor,
            }}
          >
            <p className="mb-4 text-lg font-semibold">
              Theorem 1.1
            </p>
            <p className="text-sm leading-7">
              Let A be an invertible matrix. Then its determinant
              is nonzero.
            </p>
            <p className="mt-5 text-xs italic">
              Proof. Follows from the invertibility criterion.
            </p>
          </div>
        </div>
      </div>
    </div>
  )}
</div>

          <footer className="flex h-8 shrink-0 items-center justify-between border-t border-paper/10 px-5 text-xs text-paper/40">
            <span>LOCUS EDITOR</span>
            <span>LaTeX · UTF-8</span>
          </footer>
        
        </section>

        <aside className="hidden w-[42%] shrink-0 flex-col border-l border-paper/20 bg-[#f5f5f5] text-[#222] lg:flex">
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-black/10 px-5">
            <span className="text-xs font-medium">PDF PREVIEW</span>
            <span className="text-xs text-black/40">
              {pdfUrl ? `${pages ?? "?"} PAGE(S)` : "NOT COMPILED"}
            </span>
          </div>

          

<div className="flex min-h-0 flex-1 flex-col">
  {/* Error bar: shown whenever the LATEST compile failed,
      even if an older working PDF is still on screen below it. */}
  {compileError && (
    <details className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
      <summary className="cursor-pointer">
        <span className="font-semibold">
          {pdfUrl ? "Latest changes didn't compile · showing last working version" : "Compilation failed"}
        </span>
        <span className="mt-1 block font-mono text-xs">
          {compileError.split("\n")[0]}
        </span>
      </summary>
      <pre className="mt-2 max-h-[300px] overflow-auto whitespace-pre-wrap font-mono text-xs">
        {compileError}
      </pre>
    </details>
  )}

  <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
    {pdfUrl ? (
        <PdfViewer url={pdfUrl} onPageCount={setPages} />
    ) : !compileError ? (
      <div className="flex aspect-[8.5/11] w-full max-w-[420px] flex-col items-center justify-center border border-black/10 bg-white p-10 text-center shadow-sm">
        <span className="mb-5 text-3xl text-black/20">∑</span>
        <h2 className="mb-3 text-lg font-medium">
          Your document will appear here.
        </h2>
        <p className="max-w-[230px] text-xs leading-6 text-black/45">
          Compile your LaTeX source to generate a PDF preview.
        </p>
      </div>
    ) : null}
  </div>
</div>


          <div className="flex h-8 shrink-0 items-center justify-between border-t border-black/10 px-5 text-xs text-black/40">
            <span>PDF VIEWER</span>
            <span>PAGE 0</span>
          </div>
        </aside>
      </div>
    </main>
  );
}

// The URL id (useParams) only exists when someone actually visits the page,
// so the production pre-build needs a Suspense boundary to "wait" at.
export default function DocumentPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ink" />}>
      <ArticlePage />
    </Suspense>
  );
}
