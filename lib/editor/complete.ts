// Autocomplete for the LaTeX editor.
//   \         → commands (the common ones, with their braces ready to fill in)
//   \begin{   → environments; picking one writes its \end too
//   \ref{     → the \label{…}s already in the paper (also \eqref, \cref, \autoref, \pageref)
//   \cite{    → the keys in the paper's \references
// Monaco keeps one set of providers for the whole page, so the paper's labels and keys are handed over
// through setCompletionContext whenever they change.
import type { Monaco } from "@monaco-editor/react";
import type { editor, languages, Position } from "monaco-editor";

type Context = { labels: string[]; cites: { key: string; detail: string }[] };
let context: Context = { labels: [], cites: [] };
export function setCompletionContext(next: Context) {
  context = next;
}

// [what you type, what's inserted (a snippet: ${1:…} are the places Tab stops), what it is]
const COMMANDS: [string, string, string][] = [
  ["section", "section{${1:title}}", "a section heading"],
  ["subsection", "subsection{${1:title}}", "a subsection heading"],
  ["subsubsection", "subsubsection{${1:title}}", "a smaller heading"],
  ["paragraph", "paragraph{${1:title}}", "a run-in heading"],
  ["begin", "begin{${1:environment}}\n\t$0\n\\\\end{${1:environment}}", "an environment, with its \\end"],
  ["label", "label{${1:name}}", "name this spot, to \\ref it"],
  ["ref", "ref{$1}", "the number of a \\label"],
  ["eqref", "eqref{$1}", "an equation's number, in parentheses"],
  ["cite", "cite{$1}", "cite a reference"],
  ["footnote", "footnote{${1:text}}", "a footnote"],
  ["textbf", "textbf{${1:text}}", "bold"],
  ["textit", "textit{${1:text}}", "italic"],
  ["emph", "emph{${1:text}}", "emphasis"],
  ["underline", "underline{${1:text}}", "underlined"],
  ["texttt", "texttt{${1:text}}", "typewriter"],
  ["textsc", "textsc{${1:text}}", "small capitals"],
  ["item", "item ", "an item in a list"],
  ["includegraphics", "includegraphics[width=${1:0.8}\\\\linewidth]{${2:file}}", "an image"],
  ["caption", "caption{${1:text}}", "a caption"],
  ["centering", "centering", "center what follows"],
  ["usepackage", "usepackage{${1:package}}", "load a package"],
  ["newcommand", "newcommand{\\\\${1:name}}{${2:definition}}", "define a command"],
  ["title", "title{${1:title}}", "the paper's title"],
  ["author", "author{${1:name}}", "the paper's author"],
  ["maketitle", "maketitle", "print the title block"],
  ["tableofcontents", "tableofcontents", "the table of contents"],
  ["newpage", "newpage", "start a new page"],
  ["noindent", "noindent", "no paragraph indent"],
  ["bibliography", "bibliography{refs}", "print the references here"],
  ["bibliographystyle", "bibliographystyle{${1:plain}}", "how references look"],
  ["frac", "frac{${1:a}}{${2:b}}", "a fraction"],
  ["sqrt", "sqrt{${1:x}}", "a square root"],
  ["sum", "sum_{${1:i=1}}^{${2:n}}", "a sum"],
  ["prod", "prod_{${1:i=1}}^{${2:n}}", "a product"],
  ["int", "int_{${1:a}}^{${2:b}}", "an integral"],
  ["lim", "lim_{${1:x \\\\to 0}}", "a limit"],
  ["left", "left(${1}\\\\right)", "parentheses that grow"],
  ["mathbb", "mathbb{${1:R}}", "blackboard bold"],
  ["mathcal", "mathcal{${1:A}}", "calligraphic"],
  ["mathbf", "mathbf{${1:x}}", "bold math"],
  ["mathrm", "mathrm{${1:d}}", "upright math"],
  ["text", "text{${1:words}}", "words inside math"],
  ["vec", "vec{${1:v}}", "a vector arrow"],
  ["hat", "hat{${1:x}}", "a hat"],
  ["bar", "bar{${1:x}}", "a bar"],
  ["overline", "overline{${1:x}}", "a line over"],
  ["binom", "binom{${1:n}}{${2:k}}", "a binomial coefficient"],
  ["partial", "partial", "∂"],
  ["nabla", "nabla", "∇"],
  ["infty", "infty", "∞"],
  ["cdot", "cdot", "·"],
  ["times", "times", "×"],
  ["pm", "pm", "±"],
  ["le", "le", "≤"],
  ["ge", "ge", "≥"],
  ["ne", "ne", "≠"],
  ["approx", "approx", "≈"],
  ["equiv", "equiv", "≡"],
  ["to", "to", "→"],
  ["mapsto", "mapsto", "↦"],
  ["Rightarrow", "Rightarrow", "⇒"],
  ["iff", "iff", "⇔"],
  ["in", "in", "∈"],
  ["notin", "notin", "∉"],
  ["subset", "subset", "⊂"],
  ["subseteq", "subseteq", "⊆"],
  ["cup", "cup", "∪"],
  ["cap", "cap", "∩"],
  ["emptyset", "emptyset", "∅"],
  ["forall", "forall", "∀"],
  ["exists", "exists", "∃"],
  ["ldots", "ldots", "…"],
  ["cdots", "cdots", "⋯"],
  ["quad", "quad", "a wide space"],
  ...(
    [
      ["alpha", "α"], ["beta", "β"], ["gamma", "γ"], ["delta", "δ"], ["epsilon", "ϵ"], ["varepsilon", "ε"], ["zeta", "ζ"], ["eta", "η"], ["theta", "θ"],
      ["kappa", "κ"], ["lambda", "λ"], ["mu", "μ"], ["nu", "ν"], ["xi", "ξ"], ["pi", "π"], ["rho", "ρ"], ["sigma", "σ"], ["tau", "τ"], ["phi", "ϕ"],
      ["varphi", "φ"], ["chi", "χ"], ["psi", "ψ"], ["omega", "ω"], ["Gamma", "Γ"], ["Delta", "Δ"], ["Theta", "Θ"], ["Lambda", "Λ"], ["Sigma", "Σ"],
      ["Phi", "Φ"], ["Psi", "Ψ"], ["Omega", "Ω"],
    ] as [string, string][]
  ).map(([name, glyph]): [string, string, string] => [name, name, glyph]),
  ...["sin", "cos", "tan", "log", "ln", "exp", "max", "min", "sup", "inf", "det", "dim", "ker", "gcd"].map((name): [string, string, string] => [name, name, "an operator name"]),
];

// [name, what goes inside to start with]
const ENVIRONMENTS: [string, string][] = [
  ["equation", "$0"], ["equation*", "$0"], ["align", "$0"], ["align*", "$0"], ["gather", "$0"], ["gather*", "$0"], ["multline", "$0"], ["cases", "$0"],
  ["matrix", "$0"], ["pmatrix", "$0"], ["bmatrix", "$0"], ["vmatrix", "$0"], ["itemize", "\\\\item $0"], ["enumerate", "\\\\item $0"],
  ["description", "\\\\item[${1:term}] $0"], ["figure", "\\\\centering\n\t$0\n\t\\\\caption{${1:caption}}"], ["table", "\\\\centering\n\t$0\n\t\\\\caption{${1:caption}}"],
  ["tabular", "$0"], ["center", "$0"], ["abstract", "$0"], ["theorem", "$0"], ["lemma", "$0"], ["proposition", "$0"], ["corollary", "$0"],
  ["definition", "$0"], ["proof", "$0"], ["remark", "$0"], ["example", "$0"], ["quote", "$0"], ["verbatim", "$0"], ["tikzpicture", "$0"], ["document", "$0"],
];

const registered = new WeakSet<object>();

export function registerCompletion(monaco: Monaco) {
  if (registered.has(monaco)) return;
  registered.add(monaco);
  const Kind = monaco.languages.CompletionItemKind;
  const snippet = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
  monaco.languages.registerCompletionItemProvider("latex", {
    triggerCharacters: ["\\", "{", ","],
    provideCompletionItems(model: editor.ITextModel, position: Position) {
      const row = position.lineNumber;
      const before = model.getLineContent(row).slice(0, position.column - 1);
      const after = model.getLineContent(row).slice(position.column - 1);
      const span = (typed: string, extra = 0) => ({ startLineNumber: row, endLineNumber: row, startColumn: position.column - typed.length, endColumn: position.column + extra });
      let m: RegExpExecArray | null;

      // \ref{ … the paper's labels
      if ((m = /\\(?:eq|c|C|auto|page|name|v)?ref\*?\{([^{}]*)$/.exec(before))) {
        const range = span(m[1]);
        return { suggestions: context.labels.map((label): languages.CompletionItem => ({ label, kind: Kind.Reference, insertText: label, range, detail: "\\label" })) };
      }
      // \cite{a, … the references' keys
      if ((m = /\\[a-zA-Z]*cite[a-zA-Z]*\*?(?:\[[^\]]*\])*\{(?:[^{}]*,)?\s*([^{},]*)$/.exec(before))) {
        const range = span(m[1]);
        return { suggestions: context.cites.map((c): languages.CompletionItem => ({ label: c.key, kind: Kind.Reference, insertText: c.key, range, detail: c.detail, filterText: `${c.key} ${c.detail}` })) };
      }
      // \begin{ … environments, each written with its \end (\end{ just gets the name)
      if ((m = /\\(begin|end)\{([a-zA-Z*]*)$/.exec(before))) {
        const closes = after.startsWith("}") ? 1 : 0; // the editor may already have typed the closing brace
        const range = span(m[2], closes);
        const begin = m[1] === "begin";
        return {
          suggestions: ENVIRONMENTS.map(([name, body], i): languages.CompletionItem => ({
            label: name,
            kind: Kind.Module,
            insertText: begin ? `${name}}\n\t${body}\n\\\\end{${name}}` : `${name}}`,
            insertTextRules: begin ? snippet : undefined,
            range,
            sortText: String(i).padStart(3, "0"),
            detail: begin ? "environment" : undefined,
          })),
        };
      }
      // \ … commands
      if ((m = /\\([a-zA-Z]*)$/.exec(before))) {
        const range = span(m[0]);
        return {
          suggestions: COMMANDS.map(([name, insert, detail], i): languages.CompletionItem => ({
            label: `\\${name}`,
            kind: insert.includes("$") ? Kind.Snippet : Kind.Function,
            insertText: `\\\\${insert}`,
            insertTextRules: snippet,
            range,
            detail,
            sortText: String(i).padStart(3, "0"),
          })),
        };
      }
      return { suggestions: [] };
    },
  });
}

// The \label{…}s in a source, in order, each once.
export function labelsOf(source: string): string[] {
  const out: string[] = [];
  for (const m of source.replace(/(^|[^\\])%.*$/gm, "$1").matchAll(/\\label\s*\{([^{}]+)\}/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}
