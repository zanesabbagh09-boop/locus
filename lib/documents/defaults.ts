import type { DesignSettings } from "@/lib/design/buildCompileInput";

// The LaTeX every new document starts with.
// Title, author, abstract and layout come from the panels, so they're not written here.
export const STARTER_SOURCE = String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}

% Title, author, abstract, fonts, margins and page numbers come from the project panel and \design.
% To override one from here instead, write it yourself, e.g. \title{...}

\begin{document}

\maketitle

\section{Introduction}

Begin writing your article here.

\section{Main Discussion}

\section{Conclusion}

\end{document}`;

// Same values the editor starts with today.
export const DEFAULT_DESIGN: DesignSettings = {
  backgroundColor: "#FFFFFF",
  textColor: "#111111",
  fontFamily: "Computer Modern",
  fontSize: "12pt",
  lineSpacing: "1.0",
  paragraphSpacing: "0pt",
  textAlignment: "left",
  pageMargin: "1in",
  paperSize: "letterpaper",
  pageOrientation: "portrait",
  showPageNumbers: true,
  pageNumberPosition: "center",
  startingPageNumber: "1",
};

export const DEFAULT_METADATA = {
  title: "Untitled Article",
  author: "Your Name",
  abstract: "",
  field: "",
};