"use client";

import { useState } from "react";

// Your theorem starter template, plus math, color, and fancyhdr.
// String.raw keeps every backslash exactly as typed.
const TEST_SOURCE = String.raw`\documentclass[12pt]{article}

\usepackage{amsmath, amssymb, amsthm}
\usepackage{geometry}
\geometry{margin=1in}
\usepackage{xcolor}
\usepackage{fancyhdr}
\pagestyle{fancy}
\fancyhf{}
\fancyfoot[C]{\thepage}

\newtheorem{theorem}{Theorem}

\title{Untitled Article}
\author{Your Name}
\date{\today}

\begin{document}

\maketitle

\section{Introduction}

Begin writing your article here.

\begin{theorem}
For all $n \in \mathbb{N}$,
\[
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}.
\]
\end{theorem}

\section{Main Discussion}

\textcolor{blue}{This text should be blue.}

\section{Conclusion}

\end{document}
`;

export default function SpikePage() {
  const [status, setStatus] = useState("Idle");
  const [isolated, setIsolated] = useState("(click the button)");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [log, setLog] = useState("");

  async function runTest() {
    // true = COOP/COEP headers active, false = not active
    setIsolated(String(window.crossOriginIsolated));

    try {
      setStatus("Loading engine…");

      // Imported here (not at the top) so it only ever runs in the browser,
      // never during Next.js server rendering.
      const { SiglumCompiler, resolveRuntime } = await import("@siglum/engine");

      const runtime = await resolveRuntime();
      const compiler = new SiglumCompiler({
        ...runtime,
        workerUrl: "/siglum/worker.js", // the file we copied into public/
      });

      const start = performance.now();
      await compiler.init();

      setStatus("Compiling…");
      const result = await compiler.compile(TEST_SOURCE, { engine: "pdflatex" });
      const ms = Math.round(performance.now() - start);

      if (result.success) {
        const blob = new Blob([result.pdf], { type: "application/pdf" });
        setPdfUrl(URL.createObjectURL(blob));
        setStatus(`Success in ${ms} ms`);
      } else {
        setStatus(`Compile failed: ${result.error}`);
        setLog(result.log ?? "");
      }
    } catch (err) {
      setStatus(`Crashed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <main style={{ padding: 32, fontFamily: "system-ui" }}>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>Browser compile spike</h1>

      <button
        onClick={runTest}
        style={{ padding: "8px 16px", background: "#111184", color: "white" }}
      >
        Run test
      </button>

      <p style={{ marginTop: 16 }}><b>Status:</b> {status}</p>
      <p><b>crossOriginIsolated:</b> {isolated}</p>

      {pdfUrl && (
        <iframe
          src={pdfUrl}
          style={{ width: "100%", height: 800, marginTop: 16, border: "1px solid #ccc" }}
        />
      )}

      {log && (
        <pre style={{ marginTop: 16, maxHeight: 300, overflow: "auto", fontSize: 12 }}>
          {log}
        </pre>
      )}
    </main>
  );
}