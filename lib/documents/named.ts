import { DEFAULT_METADATA } from "@/lib/documents/defaults";
import { splitTex } from "@/lib/tex/abstract";
import { texToPlain } from "@/lib/tex/plain";
import { braced, uncomment } from "@/lib/tex/source";

// A paper is called what its pdf says. A \title written in the LaTeX wins over the panel's there (buildCompileInput),
// so it does here too, its math kept; an \author only where the panel still has the starter's "Your Name", since it
// often carries an address and a thank-you with it.
export function namedIn(source: string, { title, author }: { title: string; author: string }) {
  const tex = uncomment(source);
  const written = (command: string) => {
    const at = tex.lastIndexOf(`\\${command}{`);
    return at < 0 ? "" : braced(tex, at + command.length + 1).replace(/\\thanks\{[^{}]*\}/g, "");
  };
  const words = (s: string) => splitTex(s).map((p) => (p.math ? p.raw : texToPlain(p.raw.replace(/^\s|\s$/g, "\u0001")).replace(/\u0001/g, " "))).join("").replace(/\s+/g, " ").trim();
  const noAuthor = !author.trim() || author === DEFAULT_METADATA.author;
  return {
    title: words(written("title").replace(/\\\\(\[[^\]]*\])?/g, " ")) || title,
    author: (noAuthor && written("author").split(/\\and\b/i).map((who) => words(who.split("\\\\")[0])).filter(Boolean).join(", ")) || author,
  };
}
