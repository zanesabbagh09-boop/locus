import type { Monaco } from "@monaco-editor/react";
import type { languages } from "monaco-editor";

// LaTeX for the code editor. Monaco ships no LaTeX language, so without this every character is plain text.
// The tokenizer below tells it what each piece of the source is; the two themes (night, day) color the pieces
// in the site's hues (globals.css, --color-hue-*):
//   \commands blue · \begin \end green · environment names violet · section titles bold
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

// The syntax colors, by theme: night and day (white). Day keeps the hues, a step deeper so they read on white; night
// lifts the three that would fall under 4.5:1 on its reading ground.
type EditorMode = "black" | "white";
const NIGHT_HUES: Record<string, string> = { "6c71c4": "7479c8", d33682: "d74689", cb4b16: "d0572b" };
const DAY_HUES: Record<string, string> = { "268bd2": "1a6aa8", "859900": "5f6e00", "6c71c4": "5258b0", "2aa198": "17756e", d33682: "b02a6c", cb4b16: "a83c10" };
const rules = (mode: EditorMode) => {
  const day = mode === "white";
  const hue = (hex: string) => (day ? DAY_HUES[hex] : (NIGHT_HUES[hex] ?? hex));
  return [
    { token: "comment", foreground: day ? "757575" : "7c7c7c", fontStyle: "italic" },
    { token: "keyword", foreground: hue("268bd2") },
    { token: "keyword.control", foreground: hue("859900") },
    { token: "keyword.heading", foreground: hue("268bd2"), fontStyle: "bold" },
    { token: "keyword.math", foreground: hue("268bd2") },
    { token: "type.environment", foreground: hue("6c71c4") },
    { token: "markup.heading", foreground: day ? "000000" : "ffffff", fontStyle: "bold" },
    { token: "string.math", foreground: hue("2aa198") },
    { token: "number", foreground: hue("d33682") },
    { token: "number.math", foreground: hue("d33682") },
    { token: "delimiter.math", foreground: hue("cb4b16") },
    { token: "delimiter.align", foreground: hue("cb4b16") },
    { token: "delimiter.curly", foreground: day ? "616161" : "8a8a8a" },
    { token: "delimiter.square", foreground: day ? "616161" : "8a8a8a" },
  ];
};

// Night's reading ground, as globals.css has it (Monaco takes colors, not variables).
const groundRead = () => getComputedStyle(document.documentElement).getPropertyValue("--ground-read").trim() || "#0e0e0e";

// Call once before the editor mounts (beforeMount). Safe to call again.
export function setupLatex(monaco: Monaco) {
  const ground = groundRead();
  if (!monaco.languages.getLanguages().some((l: { id: string }) => l.id === "latex")) monaco.languages.register({ id: "latex", extensions: [".tex"] });
  monaco.languages.setMonarchTokensProvider("latex", tokenizer);
  monaco.languages.setLanguageConfiguration("latex", configuration);

  monaco.editor.defineTheme("locus-black", {
    base: "vs-dark",
    inherit: true,
    rules: rules("black"),
    colors: {
      "editor.background": ground,
      "editor.foreground": "#e6e6e6",
      "editorLineNumber.foreground": "#858585",
      "editorLineNumber.activeForeground": "#e6e6e6",
      "editor.lineHighlightBackground": "#181818",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#3a3a3a",
      "editor.inactiveSelectionBackground": "#262626",
      "editor.wordHighlightBackground": "#26262680",
      "editorCursor.foreground": "#ffffff",
      "editorBracketMatch.background": "#262626",
      "editorBracketMatch.border": "#5a5a5a",
      "editorWhitespace.foreground": "#262626",
      "editorIndentGuide.background1": "#181818",
      "editorIndentGuide.activeBackground1": "#262626",
      "editorWidget.background": "#181818",
      "editorWidget.border": "#262626",
      "editorSuggestWidget.background": "#181818",
      "editorSuggestWidget.selectedBackground": "#2c2c2c",
      "editorHoverWidget.background": "#181818",
      "editorHoverWidget.border": "#262626",
      "editorError.foreground": "#dc322f",
      "editorWarning.foreground": "#b58900",
      "editorGutter.background": ground,
      "scrollbar.shadow": "#00000000",
      "scrollbarSlider.background": "#26262699",
      "scrollbarSlider.hoverBackground": "#5a5a5a99",
      "scrollbarSlider.activeBackground": "#5a5a5a",
    },
  });
  // Day: locus-black turned over, black on white.
  monaco.editor.defineTheme("locus-white", {
    base: "vs",
    inherit: true,
    rules: rules("white"),
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#000000",
      "editorLineNumber.foreground": "#6b6b6b",
      "editorLineNumber.activeForeground": "#000000",
      "editor.lineHighlightBackground": "#ededed",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#c5c5c5",
      "editor.inactiveSelectionBackground": "#d9d9d9",
      "editor.wordHighlightBackground": "#d9d9d980",
      "editorCursor.foreground": "#000000",
      "editorBracketMatch.background": "#d9d9d9",
      "editorBracketMatch.border": "#a5a5a5",
      "editorWhitespace.foreground": "#d9d9d9",
      "editorIndentGuide.background1": "#ededed",
      "editorIndentGuide.activeBackground1": "#d9d9d9",
      "editorWidget.background": "#ededed",
      "editorWidget.border": "#d9d9d9",
      "editorSuggestWidget.background": "#ededed",
      "editorSuggestWidget.selectedBackground": "#d9d9d9",
      "editorHoverWidget.background": "#ededed",
      "editorHoverWidget.border": "#d9d9d9",
      "editorError.foreground": "#c62828",
      "editorWarning.foreground": "#8a6800",
      "editorGutter.background": "#ffffff",
      "scrollbar.shadow": "#00000000",
      "scrollbarSlider.background": "#d9d9d999",
      "scrollbarSlider.hoverBackground": "#a5a5a599",
      "scrollbarSlider.activeBackground": "#a5a5a5",
    },
  });
}
