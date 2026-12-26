// Starting points for a new document (the /templates page). Each is a whole paper that compiles as it stands:
// its LaTeX, the title and abstract the panels start with, and the design settings it's meant to be set in
// (an essay is double spaced in a Times-style face; a formula sheet is landscape with narrow margins).
// The previews in public/templates/ are each one's first page, typeset through the same wrapper the editor uses.
// (In the sources below, ${"`"} is a backtick: LaTeX's opening quotation mark, which a template string can't hold as is.)
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "@/lib/documents/defaults";
import type { TheoremDocument } from "@/lib/documents/types";
import type { GraphSpec } from "@/lib/graphs/types";

export type TemplateGroup = "papers" | "coursework" | "writing"; // as the templates below are written (kept as is)
export type Template = {
  id: string; // also its preview: /templates/<id>.png
  name: string;
  what: string; // what's in it
  goodFor: string; // what people use it for
  group: TemplateGroup;
  landscape?: boolean; // its page is wider than tall
  title: string;
  abstract: string;
  design: Partial<DesignSettings>; // what differs from a blank document's design
  source: string;
  graph?: GraphSpec; // a graph already in the source, so it's in the graphs panel too (and is the one Discover draws)
};

// What a reader sees: two kinds (not three). Papers and writing are one kind, "papers"; the old values are mapped here, so the
// data never has to change. Each kind has a color (--color-kind-*, in globals.css) and a shape, so color is never
// the only difference: papers a square, coursework a triangle.
export type TemplateKind = "papers" | "coursework";
export const TEMPLATE_KINDS: TemplateKind[] = ["papers", "coursework"];
export const kindOf = (t: Pick<Template, "group">): TemplateKind => (t.group === "coursework" ? "coursework" : "papers");

// A new document from a template, not saved yet: call documentStore.save(doc) to keep it.
export function documentFromTemplate(t: Template, author = DEFAULT_METADATA.author): TheoremDocument {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    source: t.source,
    metadata: { ...DEFAULT_METADATA, title: t.title, author, abstract: t.abstract, ...(kindOf(t) === "coursework" ? { kind: "coursework" as const } : {}) },
    design: { ...DEFAULT_DESIGN, ...t.design },
    ...(t.graph ? { graphs: { list: [t.graph], featuredId: t.graph.id } } : {}),
  };
}

// A paper of your own that still has its starter's abstract.
export const abstractIsStarters = ({ title, abstract }: { title: string; abstract: string }) => TEMPLATES.some((t) => t.abstract.trim() !== "" && t.abstract.trim() === abstract.trim() && t.title !== title.trim());

// A document's kind, for the library: what it was made as. Documents from before the kind was kept count as
// coursework when their preamble is exactly a coursework template's; everything else is papers.
const preamble = (source: string) => source.slice(0, Math.max(0, source.search(/\\begin\s*\{document\}/))).replace(/\s+/g, " ").trim();
let coursePreambles: Set<string> | null = null;
export function kindOfDocument(doc: Pick<TheoremDocument, "source" | "metadata">): TemplateKind {
  if (doc.metadata.kind === "coursework") return "coursework";
  coursePreambles ??= new Set(TEMPLATES.filter((t) => kindOf(t) === "coursework").map((t) => preamble(t.source)));
  const own = preamble(doc.source);
  const paperPreambles = TEMPLATES.filter((t) => kindOf(t) === "papers").map((t) => preamble(t.source));
  return own && coursePreambles.has(own) && !paperPreambles.includes(own) ? "coursework" : "papers";
}

// The coffee essay's graph, and the same graph as the LaTeX the graphs panel would write for it (lib/graphs/pgf.ts:
// written out, so this list doesn't carry the graph code; scripts/test-library.ts checks that they agree).
const PGFPLOTS_LINES = "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}";
const COFFEE: GraphSpec = {
  id: "coffee",
  title: "What is left of one cup, hour by hour.",
  xLabel: "hours after the cup",
  yLabel: "caffeine left (mg)",
  xMin: 0,
  xMax: 24,
  yMin: 0,
  yMax: 100,
  style: "clean",
  series: [{ kind: "function", expr: "95*0.5^(x/5)", label: "" }],
};
const COFFEE_FIGURE = String.raw`\begin{figure}[!htbp]
  \centering
  \providecolor{locustext}{HTML}{000000}
  \definecolor{lccoffee0}{HTML}{E0403A}
  \begin{tikzpicture}
    \begin{axis}[
      width=0.97\linewidth, height=7cm, axis lines=left, scaled ticks=false,
      axis line style={draw=locustext}, tick style={draw=locustext}, label style={text=locustext}, tick label style={text=locustext},
      xlabel={hours after the cup}, ylabel={caffeine left (mg)},
      xmin=0, xmax=24.96,
      xtick={0,5,10,15,20}, xticklabels={0,5,10,15,20},
      ymin=0, ymax=107,
      ytick={0,20,40,60,80,100}, yticklabels={0,20,40,60,80,100},
    ]
      \addplot[lccoffee0, very thick, mark=none, domain=0:24, samples=200, restrict y to domain=-535:642] {(95*(0.5^(x/5)))};
    \end{axis}
  \end{tikzpicture}
  \caption{What is left of one cup, hour by hour.}
  \label{fig:coffee}
\end{figure}`;

export const TEMPLATES: Template[] = [
  {
    id: "note",
    name: "short note",
    what: "One idea on one page: what you noticed, why it's true, and what you'd still like to know.",
    goodFor: "a first paper, something you noticed",
    group: "papers",
    title: "The Odd Numbers Add Up to Squares",
    abstract: "Add the odd numbers in order and every total is a square. A picture says why.",
    design: {},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb}

\begin{document}

\maketitle

% Write over any of this. A blank line starts a new paragraph, and math goes between dollar signs.
Add the odd numbers in order and look at each total: $1$, then $1 + 3 = 4$, then $1 + 3 + 5 = 9$. They are all squares.

\section{Why}

Draw a square of dots, $n$ across and $n$ down. To make it one bigger you add a row of $n$, a column of $n$ and one dot for the corner. That is $2n + 1$ dots, which is the next odd number. So
\[
  1 + 3 + 5 + \cdots + (2n - 1) = n^2 .
\]

\section{What I still wonder}

\begin{itemize}
  \item What shape do the even numbers build?
  \item Is there a picture like this one for cubes?
\end{itemize}

\end{document}`,
  },
  {
    id: "graph-essay",
    name: "essay with a graph",
    what: "An argument in plain paragraphs, built around one graph you can edit.",
    goodFor: "explaining something, data with a point to it",
    group: "writing",
    title: "How Long a Cup of Coffee Lasts",
    abstract: "Half of a coffee's caffeine is still in you about five hours later. That is why the afternoon cup keeps you up.",
    design: {},
    graph: COFFEE,
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb}
${PGFPLOTS_LINES}

\begin{document}

\maketitle

% Write over any of this. The graph is in the graphs panel: change it there and it changes here.
A cup of coffee feels as if it lasts an hour. It lasts most of the day. In a typical adult it takes about five hours to clear half of the caffeine, and another five to clear half of what is left.

\section{The shape of it}

A cup holds roughly $95$ milligrams. After $t$ hours, what is left is
\[
  c(t) = 95 \cdot \left(\tfrac{1}{2}\right)^{t/5} ,
\]
drawn in Figure~\ref{fig:coffee}. It falls fast at first and then hardly at all.

${COFFEE_FIGURE}

\section{What it means for the afternoon}

A cup at four has seven hours to fade by eleven. That leaves about $36$ milligrams, as much as a cup of tea. The cup you had at eight that morning is down to twelve.

Five hours is an average. For some people it is three, and for others it is nine, so the same cup at four is harmless to one person and a bad night for another.

\end{document}`,
  },
  {
    id: "article",
    name: "research article",
    what: "An abstract, numbered sections, a theorem with its proof, a results table and a reference list.",
    goodFor: "papers, preprints, term papers",
    group: "papers",
    title: "A Title That Says What You Found",
    abstract: "One paragraph: the question, what you did, what you found, and why it matters. Write it last.",
    design: {"fontSize": "11pt", "textAlignment": "justify"},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}
\usepackage{booktabs}

% Title, author and abstract come from the panel on the left.
\newtheorem{theorem}{Theorem}
\newtheorem{lemma}[theorem]{Lemma}
\theoremstyle{definition}
\newtheorem{definition}[theorem]{Definition}

\begin{document}

\maketitle

\section{Introduction}

State the question, and why it matters, in the first paragraph. Say what is already known \cite{knuth1984}, then what this paper adds. End the section with a sentence on how the rest is organized.

\section{Setup}

\begin{definition}
A sequence $(a_n)$ \emph{converges} to $L$ if for every $\varepsilon > 0$ there is an $N$ such that $|a_n - L| < \varepsilon$ whenever $n \ge N$.
\end{definition}

\section{Main result}

\begin{theorem}\label{thm:main}
Every bounded monotone sequence of real numbers converges.
\end{theorem}

\begin{proof}
Let $(a_n)$ be increasing and bounded above, and let $L = \sup_n a_n$. Given $\varepsilon > 0$, some $a_N > L - \varepsilon$, and then
\begin{equation}\label{eq:squeeze}
  L - \varepsilon < a_N \le a_n \le L \qquad \text{for all } n \ge N .
\end{equation}
So $|a_n - L| < \varepsilon$ for $n \ge N$.
\end{proof}

Theorem~\ref{thm:main} follows from \eqref{eq:squeeze}. Results can also be put in a table:

\begin{table}[h]
  \centering
  \begin{tabular}{lcc}
    \toprule
    Method & Error & Time (s) \\
    \midrule
    Baseline & 0.142 & 1.8 \\
    Ours & 0.087 & 2.1 \\
    \bottomrule
  \end{tabular}
  \caption{Replace with your own results.}
\end{table}

\section{Conclusion}

Say what was shown, what it does not show, and what to try next.

\begin{thebibliography}{9}
\bibitem{knuth1984} D. E. Knuth, \emph{The \TeX book}. Addison-Wesley, 1984.
\end{thebibliography}

\end{document}`,
  },
  {
    id: "proposal",
    name: "research proposal",
    what: "Question, background, aims, methods, a timeline and what could go wrong.",
    goodFor: "project proposals, grant and fellowship applications",
    group: "papers",
    title: "Project Title",
    abstract: "",
    design: {"fontSize": "11pt"},
    source: String.raw`\documentclass{article}

\usepackage{booktabs}

\begin{document}

\maketitle

\section{Question}

State the question in one or two sentences that someone outside the field could follow. Then say what answering it would change.

\section{Background}

What is already known, and where the gap is. Cite the two or three papers a reader would need \cite{example2020}. End with the gap your project fills.

\section{Aims}

\begin{enumerate}
  \item \textbf{Aim 1.} The first thing you will find out, and how you will know you have.
  \item \textbf{Aim 2.} The second, which should still be worth doing if the first fails.
\end{enumerate}

\section{Methods}

For each aim: what you will measure or build, with what, on how many samples, and how you will analyze it. Say what result would count against your hypothesis.

\section{Timeline}

\begin{table}[h]
  \centering
  \begin{tabular}{ll}
    \toprule
    When & What \\
    \midrule
    Weeks 1--2 & Reading, and setting up \\
    Weeks 3--6 & Aim 1 \\
    Weeks 7--10 & Aim 2 \\
    Weeks 11--12 & Writing up \\
    \bottomrule
  \end{tabular}
\end{table}

\section{What could go wrong}

Name the most likely problem and what you will do instead.

\begin{thebibliography}{9}
\bibitem{example2020} A. Author and B. Author, ${"`"}${"`"}The title of a paper,'' \emph{Journal Name}, vol.~12, pp.~34--56, 2020.
\end{thebibliography}

\end{document}`,
  },
  {
    id: "case-report",
    name: "case report",
    what: "A clinical case: presentation, a lab table, the course, discussion and consent.",
    goodFor: "medicine, nursing, clinical rotations",
    group: "papers",
    title: "A Short, Specific Title: A Case Report",
    abstract: "Background, the case in two sentences, and the one point a clinician should take from it.",
    design: {"fontSize": "11pt", "textAlignment": "justify"},
    source: String.raw`\documentclass{article}

\usepackage{booktabs}

% A clinical case report. The abstract comes from the panel on the left.
% Take out anything that could identify the patient.

\begin{document}

\maketitle

\section{Introduction}

One paragraph: what the condition is, how often it is seen, and why this case is worth reporting.

\section{Case presentation}

A 54-year-old woman presented with three days of fever and a productive cough. Give the history in the order it happened: the complaint, relevant past history, medications, and what was found on examination.

\begin{table}[h]
  \centering
  \begin{tabular}{lcc}
    \toprule
    Test & Result & Reference range \\
    \midrule
    White cell count ($\times 10^9$/L) & 14.2 & 4.0--11.0 \\
    C-reactive protein (mg/L) & 96 & $<5$ \\
    Creatinine (mg/dL) & 0.9 & 0.6--1.1 \\
    \bottomrule
  \end{tabular}
  \caption{Laboratory results on admission.}
\end{table}

\subsection*{Course}

What was done, in order, and how the patient responded. Give doses, and days from admission.

\section{Discussion}

Compare the case with what has been reported \cite{example2019}. Say what was unusual, what the differential diagnosis was, and how it was narrowed.

\section{Conclusion}

The one thing a clinician should take from this case.

\paragraph{Consent.} Written consent for publication was obtained from the patient.

\begin{thebibliography}{9}
\bibitem{example2019} A. Author et al., ${"`"}${"`"}The title of a related report,'' \emph{Journal Name}, vol.~8, no.~2, pp.~101--104, 2019.
\end{thebibliography}

\end{document}`,
  },
  {
    id: "problem-set",
    name: "problem set",
    what: "A course heading, then numbered problems, each with its worked solution.",
    goodFor: "homework, worksheets, take-home exams",
    group: "coursework",
    title: "Problem Set 1",
    abstract: "",
    design: {"fontSize": "11pt"},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}

% A problem, and the solution under it. Copy a pair to add another.
\newcounter{problem}
\newcommand{\problem}[1][]{\stepcounter{problem}\bigskip\noindent\textbf{Problem \theproblem.} #1\par\smallskip}
\newenvironment{solution}{\noindent\textit{Solution.}\ }{\hfill$\blacksquare$\par}

% Your name and the title, from the panel, for the heading below.
\makeatletter
\newcommand{\thename}{\@author}
\newcommand{\thetitle}{\@title}
\makeatother

\begin{document}

% The heading: the course, your name, the assignment and when it is due.
\noindent\textbf{MATH 1554: Linear Algebra} \hfill \textbf{\thename}\\
\thetitle \hfill Due \today
\par\smallskip\hrule

\problem Solve the system
\[
  \begin{aligned}
    x + 2y &= 5, \\
    3x - y &= 1 .
  \end{aligned}
\]

\begin{solution}
From the second equation, $y = 3x - 1$. Substituting into the first,
\begin{align*}
  x + 2(3x - 1) &= 5 \\
  7x &= 7 \\
  x &= 1 ,
\end{align*}
so $y = 2$. The solution is $(x, y) = (1, 2)$.
\end{solution}

\problem Let $A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$. Find the eigenvalues of $A$.

\begin{solution}
The characteristic polynomial is
\[
  \det(A - \lambda I) = (2 - \lambda)^2 - 1 = (\lambda - 1)(\lambda - 3),
\]
so the eigenvalues are $\lambda = 1$ and $\lambda = 3$.
\end{solution}

\problem[(Proof)] Show that the sum of two even integers is even.

\begin{solution}
Let $a = 2m$ and $b = 2n$ for integers $m, n$. Then $a + b = 2(m + n)$, which is even.
\end{solution}

\end{document}`,
  },
  {
    id: "lab-report",
    name: "lab report",
    what: "Objective, theory, procedure, a data table, a graph with its fit line, analysis and conclusion.",
    goodFor: "physics, chemistry and biology labs",
    group: "coursework",
    title: "Measuring $g$ with a Pendulum",
    abstract: "",
    design: {"fontSize": "11pt"},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb}
\usepackage{booktabs}
\usepackage{pgfplots}
\pgfplotsset{compat=1.18}

\begin{document}

\maketitle

\section{Objective}

To measure the acceleration due to gravity $g$ from the period of a simple pendulum.

\section{Theory}

For small swings, a pendulum of length $L$ has period
\begin{equation}\label{eq:period}
  T = 2\pi\sqrt{\frac{L}{g}}
  \qquad\Longrightarrow\qquad
  T^2 = \frac{4\pi^2}{g}\,L .
\end{equation}
So a plot of $T^2$ against $L$ is a line through the origin with slope $4\pi^2/g$.

\section{Procedure}

\begin{enumerate}
  \item Hang the mass from a string of length $L$, measured to the center of the mass.
  \item Release it from a small angle (under $10^\circ$) and time 10 full swings.
  \item Divide by 10 for the period. Repeat for five lengths.
\end{enumerate}

\section{Data}

\begin{table}[h]
  \centering
  \begin{tabular}{ccc}
    \toprule
    $L$ (m) & $T$ (s) & $T^2$ (s$^2$) \\
    \midrule
    0.20 & 0.90 & 0.81 \\
    0.40 & 1.27 & 1.61 \\
    0.60 & 1.55 & 2.40 \\
    0.80 & 1.80 & 3.24 \\
    1.00 & 2.01 & 4.04 \\
    \bottomrule
  \end{tabular}
  \caption{Period of the pendulum at five lengths.}
\end{table}

\begin{figure}[h]
  \centering
  \begin{tikzpicture}
    \begin{axis}[width=0.7\linewidth, height=5.5cm, xlabel={$L$ (m)}, ylabel={$T^2$ (s$^2$)}, xmin=0, xmax=1.1, ymin=0, ymax=4.6, grid=major]
      \addplot[only marks, mark=*] coordinates {(0.20,0.81) (0.40,1.61) (0.60,2.40) (0.80,3.24) (1.00,4.04)};
      \addplot[domain=0:1.1, thick] {4.04*x};
    \end{axis}
  \end{tikzpicture}
  \caption{$T^2$ against $L$, with the best-fit line through the origin (slope $4.04~\mathrm{s^2/m}$).}
\end{figure}

\section{Analysis}

From \eqref{eq:period}, the slope gives
\[
  g = \frac{4\pi^2}{4.04~\mathrm{s^2/m}} = 9.77~\mathrm{m/s^2},
\]
which is $0.4\%$ below the accepted $9.81~\mathrm{m/s^2}$. The largest source of error is reaction time when starting and stopping the timer.

\section{Conclusion}

The pendulum gave $g = 9.77~\mathrm{m/s^2}$, within $1\%$ of the accepted value.

\end{document}`,
  },
  {
    id: "lecture-notes",
    name: "lecture notes",
    what: "A table of contents, then numbered definitions, examples, theorems and remarks.",
    goodFor: "class notes, study guides, a course you teach",
    group: "coursework",
    title: "Linear Algebra: Lecture 1",
    abstract: "",
    design: {"fontSize": "11pt"},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}

\theoremstyle{definition}
\newtheorem{definition}{Definition}[section]
\newtheorem{example}[definition]{Example}
\theoremstyle{plain}
\newtheorem{theorem}[definition]{Theorem}
\theoremstyle{remark}
\newtheorem*{remark}{Remark}

\begin{document}

\maketitle
\tableofcontents

\section{Vector spaces}

\begin{definition}
A \emph{vector space} over $\mathbb{R}$ is a set $V$ with addition and scalar multiplication, satisfying the usual eight axioms.
\end{definition}

\begin{example}
$\mathbb{R}^n$, the polynomials of degree at most $n$, and the continuous functions on $[0,1]$ are all vector spaces.
\end{example}

\subsection{Subspaces}

\begin{definition}
A subset $W \subseteq V$ is a \emph{subspace} if it contains $0$ and is closed under addition and scalar multiplication.
\end{definition}

\begin{remark}
To check that $W$ is a subspace, it is enough to check that $au + bv \in W$ for all $u, v \in W$ and $a, b \in \mathbb{R}$.
\end{remark}

\section{Linear maps}

\begin{definition}
A map $T \colon V \to W$ is \emph{linear} if $T(au + bv) = aT(u) + bT(v)$.
\end{definition}

\begin{theorem}[Rank--nullity]
If $T \colon V \to W$ is linear and $V$ is finite-dimensional, then
\[
  \dim V = \dim \ker T + \dim \operatorname{im} T .
\]
\end{theorem}

\begin{proof}[Sketch]
Extend a basis of $\ker T$ to a basis of $V$; the images of the added vectors form a basis of $\operatorname{im} T$.
\end{proof}

\paragraph{Next time.} Matrices of linear maps, and change of basis.

\end{document}`,
  },
  {
    id: "proof",
    name: "proof",
    what: "A claim, a lemma, and a proof set out line by line.",
    goodFor: "a single result, a proof-based homework problem",
    group: "coursework",
    title: "$\\sqrt{2}$ Is Irrational",
    abstract: "",
    design: {},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb, amsthm}

\newtheorem*{claim}{Claim}
\newtheorem{lemma}{Lemma}

\begin{document}

\maketitle

\begin{claim}
$\sqrt{2}$ is irrational.
\end{claim}

We use one fact about even numbers.

\begin{lemma}\label{lem:even}
If $n^2$ is even, then $n$ is even.
\end{lemma}

\begin{proof}
If $n$ were odd, say $n = 2k + 1$, then $n^2 = 2(2k^2 + 2k) + 1$ would be odd.
\end{proof}

\begin{proof}[Proof of the claim]
Suppose $\sqrt{2} = p/q$ with $p, q$ integers that share no common factor. Squaring,
\begin{align*}
  p^2 &= 2q^2 ,
\end{align*}
so $p^2$ is even, and by Lemma~\ref{lem:even} so is $p$. Write $p = 2r$. Then
\begin{align*}
  4r^2 &= 2q^2 \\
  q^2 &= 2r^2 ,
\end{align*}
so $q$ is even too. Now $p$ and $q$ share the factor $2$, which contradicts how they were chosen.
\end{proof}

\end{document}`,
  },
  {
    id: "formula-sheet",
    name: "formula sheet",
    what: "One landscape page in three columns: formulas grouped by topic.",
    goodFor: "exam review, cheat sheets, quick reference",
    group: "coursework",
    landscape: true,
    title: "Physics 1 Formula Sheet",
    abstract: "",
    design: {"fontSize": "10pt", "pageOrientation": "landscape", "pageMargin": "0.5in", "showPageNumbers": false},
    source: String.raw`\documentclass{article}

\usepackage{amsmath, amssymb}
\usepackage{multicol}

% A formula sheet: landscape, three columns, small type (the paper and margins are set in the design panel).
\setlength{\columnsep}{18pt}
\setlength{\columnseprule}{0.4pt}
\newcommand{\topic}[1]{\par\medskip\noindent\textbf{#1}\par\smallskip\hrule\smallskip}
\setlength{\parindent}{0pt}
% The title, from the panel.
\makeatletter
\newcommand{\thetitle}{\@title}
\makeatother

\begin{document}

\begin{center}
  {\Large\bfseries \thetitle}
\end{center}

\begin{multicols}{3}

\topic{Kinematics}
$v = v_0 + at$ \\[2pt]
$x = x_0 + v_0 t + \tfrac12 at^2$ \\[2pt]
$v^2 = v_0^2 + 2a(x - x_0)$

\topic{Forces}
$\sum \vec F = m\vec a$ \\[2pt]
$f_k = \mu_k N$, \quad $f_s \le \mu_s N$ \\[2pt]
$F_g = \dfrac{G m_1 m_2}{r^2}$

\topic{Energy}
$K = \tfrac12 mv^2$ \\[2pt]
$U_g = mgh$, \quad $U_s = \tfrac12 kx^2$ \\[2pt]
$W = \int \vec F \cdot d\vec r = \Delta K$ \\[2pt]
$P = \dfrac{dW}{dt} = \vec F \cdot \vec v$

\topic{Momentum}
$\vec p = m\vec v$ \\[2pt]
$\vec J = \int \vec F\, dt = \Delta \vec p$ \\[2pt]
$x_{\text{cm}} = \dfrac{\sum m_i x_i}{\sum m_i}$

\topic{Rotation}
$\tau = rF\sin\theta = I\alpha$ \\[2pt]
$L = I\omega$ \\[2pt]
$K_{\text{rot}} = \tfrac12 I\omega^2$ \\[2pt]
$v = r\omega$, \quad $a_c = \dfrac{v^2}{r}$

\topic{Oscillations}
$T = 2\pi\sqrt{\dfrac{m}{k}}$ \\[2pt]
$T = 2\pi\sqrt{\dfrac{L}{g}}$ \\[2pt]
$x(t) = A\cos(\omega t + \phi)$

\topic{Electricity}
$\vec F = \dfrac{1}{4\pi\epsilon_0}\dfrac{q_1 q_2}{r^2}\,\hat r$ \\[2pt]
$\oint \vec E \cdot d\vec A = \dfrac{Q_{\text{enc}}}{\epsilon_0}$ \\[2pt]
$V = IR$, \quad $P = IV$

\topic{Constants}
$g = 9.81~\mathrm{m/s^2}$ \\[2pt]
$G = 6.67 \times 10^{-11}~\mathrm{N\,m^2/kg^2}$ \\[2pt]
$\epsilon_0 = 8.85 \times 10^{-12}~\mathrm{C^2/(N\,m^2)}$

\end{multicols}

\end{document}`,
  },
  {
    id: "essay",
    name: "essay",
    what: "Double-spaced, Times-style: a title, paragraphs, a block quotation, a footnote and works cited.",
    goodFor: "humanities essays, personal statements",
    group: "writing",
    title: "Essay Title",
    abstract: "",
    design: {"fontFamily": "Times", "lineSpacing": "2.0"},
    source: String.raw`\documentclass{article}

% Set like a humanities essay: Times-style type, double spaced (both from the design panel).

\begin{document}

\maketitle

Open with the claim your essay will defend. A good first paragraph names the text or problem, says what is usually thought about it, and then says what you think instead.

Each paragraph after that makes one point. Begin with a sentence that states the point, bring in the evidence, and say how the evidence supports it. When you quote, quote exactly, and say where it is from.\footnote{A footnote holds what would interrupt the sentence: a source, or an aside.}

\begin{quote}
A longer quotation is set off like this, without quotation marks. Use one only when the exact words matter, and follow it with your own reading of it.
\end{quote}

Take the strongest objection to your claim seriously. State it fairly, in a paragraph of its own, and answer it.

Close by saying what follows if you are right. A conclusion that only repeats the introduction wastes the reader's last minute.

\section*{Works Cited}

\begin{description}
  \item Austen, Jane. \emph{Pride and Prejudice}. 1813. Oxford University Press, 2008.
  \item Woolf, Virginia. ${"`"}${"`"}Modern Fiction.'' \emph{The Common Reader}, Hogarth Press, 1925, pp.~184--195.
\end{description}

\end{document}`,
  },
  {
    id: "cv",
    name: "cv",
    what: "One page: education, experience, projects and skills, with dates down the right side.",
    goodFor: "résumés, applications",
    group: "writing",
    title: "Curriculum Vitae",
    abstract: "",
    design: {"fontSize": "11pt", "fontFamily": "Helvetica", "showPageNumbers": false},
    source: String.raw`\documentclass{article}

% A one-page CV. \entry{what}{where}{when} for each line; a list under it for the details.
\setlength{\parindent}{0pt}
\newcommand{\heading}[1]{\bigskip{\large\bfseries #1}\par\smallskip\hrule\medskip}
\newcommand{\entry}[3]{\textbf{#1}\hfill #3\par\textit{#2}\par}
\newenvironment{details}{\begin{itemize}\setlength{\itemsep}{0pt}\setlength{\parskip}{0pt}}{\end{itemize}}

% Your name, from the panel.
\makeatletter
\newcommand{\thename}{\@author}
\makeatother

\begin{document}

\begin{center}
  {\LARGE\bfseries \thename}\par\medskip
  city, state \quad$\cdot$\quad you@email.com \quad$\cdot$\quad (555) 555-0100
\end{center}

\heading{Education}

\entry{University of Georgia}{B.S. in Biology, expected}{2027--2031}
\begin{details}
  \item Honors program. Relevant courses: organic chemistry, genetics, linear algebra.
\end{details}

\heading{Experience}

\entry{Research assistant}{A lab or a clinic}{June 2026--present}
\begin{details}
  \item What you did, starting with a verb, and what came of it.
  \item A number helps: how many, how much, how often.
\end{details}

\entry{Volunteer}{County public library}{2024--2026}
\begin{details}
  \item Ran a weekly homework-help table for middle-school students.
\end{details}

\heading{Projects}

\entry{A project's name}{What it is, in a few words}{2026}
\begin{details}
  \item What you built or found, and how someone can see it.
\end{details}

\heading{Skills}

\textbf{Languages:} English, Spanish \quad \textbf{Tools:} \LaTeX, Python, Excel

\end{document}`,
  },
  {
    id: "letter",
    name: "letter",
    what: "Your address, the date, their address, and the letter, set with space between paragraphs.",
    goodFor: "cover letters, requests, recommendations",
    group: "writing",
    title: "Letter",
    abstract: "",
    design: {"fontSize": "11pt", "paragraphSpacing": "12pt", "showPageNumbers": false},
    source: String.raw`\documentclass{article}

% A formal letter. Your name comes from the panel. The space between paragraphs, and page numbers
% being off, are set in the design panel.
\setlength{\parindent}{0pt}
\makeatletter
\newcommand{\thename}{\@author}
\makeatother

\begin{document}

\thename\\
123 Your Street\\
City, State 30000\\
you@email.com

\today

Dr.\ Their Name\\
Their Title\\
Organization\\
456 Their Street\\
City, State 30000

Dear Dr.\ Name,

Say why you are writing in the first sentence. If you are asking for something, ask for it here, and give the date you need it by.

Use the middle of the letter for what the reader needs in order to say yes: who you are, what you have done that is relevant, and anything they would otherwise have to look up.

Close by thanking them, and say how to reach you.

Sincerely,

\vspace{24pt}

\thename

\end{document}`,
  },
];

// A starter's first paragraph, there to be written over (the editor opens with it picked).
export const OPENINGS = TEMPLATES.flatMap((t) => /\\maketitle\s+(?:%[^\n]*\n)?([^\\%\n][^\n]*)/.exec(t.source)?.[1] ?? []);
