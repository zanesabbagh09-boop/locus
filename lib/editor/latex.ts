import type { Monaco } from "@monaco-editor/react";
import type { languages } from "monaco-editor";

// LaTeX for the code editor. Monaco ships no LaTeX language, so without this every character is plain text.
// The tokenizer below tells it what each piece of the source is; the two themes color the pieces in
// Solarized, matching the site (globals.css):
//   \commands blue · \begin \end green · environment names violet · section titles bold gold
//   math cyan, its $ \[ \] delimiters orange · numbers + units magenta · % comments gray italic

const MATH_ENVS = "equation|align|alignat|gather|multline|eqnarray|flalign|displaymath|math";

const tokenizer: languages.IMonarchLanguage = {
  defaultToken: "",
  tokenPostfix: ".tex",
  tokenizer: {
    root: [
      [/%.*$/, "comment"],
      // \begin{equation} … \end{equation}: everything inside is math
      [new RegExp(`(\\\\begin)(\\s*)(\\{)(${MATH_ENVS})(\\*?)(\\})`), ["keyword.control", "", "delimiter.curly", "type.environment", "type.environment", { token: "delimiter.curly", next: "@mathenv" }]],
      [/(\\(?:begin|end))(\s*)(\{)([^}]*)(\})/, ["keyword.control", "", "delimiter.curly", "type.environment", "delimiter.curly"]],
      // headings: the command, then its title in bold
      [/\\(?:part|chapter|section|subsection|subsubsection|paragraph|subparagraph|title|caption)\*?/, { token: "keyword.heading", next: "@heading" }],
      [/\\\[/, { token: "delimiter.math", next: "@display" }],
      [/\\\(/, { token: "delimiter.math", next: "@paren" }],
      [/\$\$/, { token: "delimiter.math", next: "@dollars" }],
      [/\$/, { token: "delimiter.math", next: "@dollar" }],
      [/\\[a-zA-Z@]+\*?/, "keyword"],
      [/\\[^a-zA-Z@\s]/, "keyword"], // \\  \{  \%  \&  …
      [/[{}]/, "delimiter.curly"],
      [/[[\]]/, "delimiter.square"],
      [/&/, "delimiter.align"],
      [/\d+(?:\.\d+)?(?:pt|em|ex|cm|mm|in|bp|pc|sp|mu)?\b/, "number"],
    ],

    // after \section: an optional [short title], then {the title}
    heading: [
      [/\s+/, ""],
      [/\[[^\]]*\]/, "delimiter.square"],
      [/\{/, { token: "delimiter.curly", switchTo: "@headingText" }],
      [/./, { token: "@rematch", next: "@pop" }],
    ],
    headingText: [
      [/[^{}\\$%]+/, "markup.heading"],
      [/\\[a-zA-Z@]+\*?/, "keyword"],
      [/\\./, "keyword"],
      [/\$[^$]*\$/, "string.math"],
      [/%.*$/, "comment"],
      [/\{/, { token: "delimiter.curly", next: "@headingText" }],
      [/\}/, { token: "delimiter.curly", next: "@pop" }],
      [/./, "markup.heading"],
    ],

    // the four ways into math, each with its own way out
    dollar: [[/\$/, { token: "delimiter.math", next: "@pop" }], { include: "@math" }],
    dollars: [[/\$\$/, { token: "delimiter.math", next: "@pop" }], { include: "@math" }],
    display: [[/\\\]/, { token: "delimiter.math", next: "@pop" }], { include: "@math" }],
    paren: [[/\\\)/, { token: "delimiter.math", next: "@pop" }], { include: "@math" }],
    mathenv: [
      [new RegExp(`(\\\\end)(\\s*)(\\{)(${MATH_ENVS})(\\*?)(\\})`), ["keyword.control", "", "delimiter.curly", "type.environment", "type.environment", { token: "delimiter.curly", next: "@pop" }]],
      { include: "@math" },
    ],
    math: [
      [/%.*$/, "comment"],
      [/\\[a-zA-Z@]+\*?/, "keyword.math"],
      [/\\./, "keyword.math"],
      [/[{}]/, "delimiter.curly"],
      [/[&]/, "delimiter.align"],
      [/[\^_]/, "delimiter.math"],
      [/\d+(?:\.\d+)?/, "number.math"],
      [/[^\\{}$&^_%\d\]\)]+/, "string.math"],
      [/./, "string.math"],
    ],
  },
};

const configuration: languages.LanguageConfiguration = {
  comments: { lineComment: "%" },
  brackets: [
    ["{", "}"],
    ["[", "]"],
    ["(", ")"],
  ],
  autoClosingPairs: [
    { open: "{", close: "}" },
    { open: "[", close: "]" },
    { open: "(", close: ")" },
  ],
  surroundingPairs: [
    { open: "{", close: "}" },
    { open: "[", close: "]" },
    { open: "(", close: ")" },
    { open: "$", close: "$" },
  ],
  wordPattern: /\\?[a-zA-Z@]+/,
};

const rules = (black: boolean) => [
  { token: "comment", foreground: black ? "6b6b6b" : "586e75", fontStyle: "italic" },
  { token: "keyword", foreground: "268bd2" },
  { token: "keyword.control", foreground: "859900" },
  { token: "keyword.heading", foreground: "268bd2", fontStyle: "bold" },
  { token: "keyword.math", foreground: "268bd2" },
  { token: "type.environment", foreground: "6c71c4" },
  { token: "markup.heading", foreground: black ? "ffffff" : "ffc53d", fontStyle: "bold" },
  { token: "string.math", foreground: "2aa198" },
  { token: "number", foreground: "d33682" },
  { token: "number.math", foreground: "d33682" },
  { token: "delimiter.math", foreground: "cb4b16" },
  { token: "delimiter.align", foreground: "cb4b16" },
  { token: "delimiter.curly", foreground: black ? "8a8a8a" : "839496" },
  { token: "delimiter.square", foreground: black ? "8a8a8a" : "839496" },
];

// Call once before the editor mounts (beforeMount). Safe to call again.
export function setupLatex(monaco: Monaco) {
  if (!monaco.languages.getLanguages().some((l: { id: string }) => l.id === "latex")) monaco.languages.register({ id: "latex", extensions: [".tex"] });
  monaco.languages.setMonarchTokensProvider("latex", tokenizer);
  monaco.languages.setLanguageConfiguration("latex", configuration);

  monaco.editor.defineTheme("locus-night", {
    base: "vs-dark",
    inherit: true,
    rules: rules(false),
    colors: {
      "editor.background": "#002b36",
      "editor.foreground": "#eeb21f", // plain text keeps the locus gold
      "editorLineNumber.foreground": "#2f5865",
      "editorLineNumber.activeForeground": "#93a1a1",
      "editor.lineHighlightBackground": "#073642",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#1d4b56",
      "editor.inactiveSelectionBackground": "#0d3d49",
      "editor.wordHighlightBackground": "#0d3d4980",
      "editorCursor.foreground": "#ffc53d",
      "editorBracketMatch.background": "#0b4252",
      "editorBracketMatch.border": "#586e75",
      "editorWhitespace.foreground": "#0b4252",
      "editorIndentGuide.background1": "#073642",
      "editorIndentGuide.activeBackground1": "#0b4252",
      "editorWidget.background": "#073642",
      "editorWidget.border": "#0b4252",
      "editorSuggestWidget.background": "#073642",
      "editorSuggestWidget.selectedBackground": "#0b4252",
      "editorHoverWidget.background": "#073642",
      "editorHoverWidget.border": "#0b4252",
      "editorError.foreground": "#dc322f",
      "editorWarning.foreground": "#b58900",
      "editorGutter.background": "#002b36",
      "scrollbar.shadow": "#00000000",
      "scrollbarSlider.background": "#0b425299",
      "scrollbarSlider.hoverBackground": "#586e7599",
      "scrollbarSlider.activeBackground": "#586e75",
    },
  });
  monaco.editor.defineTheme("locus-black", {
    base: "vs-dark",
    inherit: true,
    rules: rules(true),
    colors: {
      "editor.background": "#000000",
      "editor.foreground": "#ffffff",
      "editorLineNumber.foreground": "#3d3d3d",
      "editorLineNumber.activeForeground": "#bdbdbd",
      "editor.lineHighlightBackground": "#121212",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#3a3a3a",
      "editor.inactiveSelectionBackground": "#262626",
      "editor.wordHighlightBackground": "#26262680",
      "editorCursor.foreground": "#ffffff",
      "editorBracketMatch.background": "#262626",
      "editorBracketMatch.border": "#5a5a5a",
      "editorWhitespace.foreground": "#262626",
      "editorIndentGuide.background1": "#121212",
      "editorIndentGuide.activeBackground1": "#262626",
      "editorWidget.background": "#121212",
      "editorWidget.border": "#262626",
      "editorSuggestWidget.background": "#121212",
      "editorSuggestWidget.selectedBackground": "#262626",
      "editorHoverWidget.background": "#121212",
      "editorHoverWidget.border": "#262626",
      "editorError.foreground": "#dc322f",
      "editorWarning.foreground": "#b58900",
      "editorGutter.background": "#000000",
      "scrollbar.shadow": "#00000000",
      "scrollbarSlider.background": "#26262699",
      "scrollbarSlider.hoverBackground": "#5a5a5a99",
      "scrollbarSlider.activeBackground": "#5a5a5a",
    },
  });
}
