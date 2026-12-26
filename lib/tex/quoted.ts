import katex from "katex";
import { splitTex } from "@/lib/tex/abstract";
import { texToPlain } from "@/lib/tex/plain";
import { isInvisible, texFromText } from "@/lib/tex/plainText";

// Somebody else's words (a title, a question, a name) on their way into your reference list. Unlike your own title,
// a mistake or a command in them must not stop your paper: only math that sets by itself is kept as math, the rest is
// its words, and a letter the paper's fonts don't have (an emoji) is left out.
const REACHES = /\\(?:href|url|html\w*|include\w*|input|write|def|let|gdef|newcommand|renewcommand|catcode)\b/;
const NOT_SET = /[^\u0000-\u017f\u0218-\u021b\u2010-\u2016\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026]|[ĦħĸŉŦŧ]/gu;
const onlySet = (tex: string) => tex.replace(NOT_SET, ""); // (after texFromText, which has a command for Greek and the common symbols)

function sets(tex: string) {
  const written = texFromText(`$${tex}$`);
  if (REACHES.test(tex) || onlySet(written) !== written) return false;
  try {
    katex.renderToString(tex, { throwOnError: true, strict: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// (no braces, not even escaped ones: BibTeX counts those too)
const words = (raw: string) =>
  onlySet(texFromText(texToPlain(raw).replace(/\\/g, "\\textbackslash ").replace(/\{/g, "(").replace(/\}/g, ")").replace(/\$/g, "\\$")));

export function quotedTex(s: string): string {
  return splitTex([...s.normalize("NFC")].filter((ch) => !isInvisible(ch)).join(""))
    .map((p) => {
      if (p.math && sets(p.tex)) return texFromText(`$${p.tex.trim()}$`);
      const raw = p.math ? p.tex : p.raw;
      return `${/^\s/.test(raw) ? " " : ""}${words(raw)}${/\s$/.test(raw) ? " " : ""}`;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}
