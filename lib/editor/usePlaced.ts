import { useState } from "react";

// What a tab has put in the paper before: open one to change it, take it out, or start a new one. They're found by
// reading the paper, so the one being changed is known by its text: if that's edited in the LaTeX meanwhile, it's no
// longer "open" and the button is \insert again, never a write over something else.
type Block = { blockStart: number; blockEnd: number; layout?: string };

export function usePlaced<F extends Block>(found: F[], source: string, onChangeSource: (update: (source: string) => string) => void, onOpen: (f: F) => void) {
  const [open, setOpen] = useState<{ at: number; text: string } | null>(null);
  const text = (f: F) => source.slice(f.blockStart, f.blockEnd);
  const same = open ? found.map((f, i) => (text(f) === open.text ? i : -1)).filter((i) => i >= 0) : [];
  const at = same.length ? (same.includes(open!.at) ? open!.at : same[0]) : null;
  const target = at === null ? null : found[at];
  // (only if the paper is still the one we're looking at)
  const change = (f: (src: string) => string) => onChangeSource((src) => (src === source ? f(src) : src));
  return {
    at,
    line: target ? source.slice(0, target.blockStart).split("\n").length : 0,
    same: (latex: string) => target !== null && text(target) === latex,
    open: (i: number) => {
      setOpen({ at: i, text: text(found[i]) });
      onOpen(found[i]);
    },
    close: () => setOpen(null),
    update: (latex: string) => {
      if (!target) return;
      change((src) => src.slice(0, target.blockStart) + latex + src.slice(target.blockEnd));
      setOpen({ at: at!, text: latex });
    },
    remove: () => {
      if (!target) return;
      // its whole block, and one of the line breaks around it
      const end = target.layout !== "inline" && source[target.blockStart - 1] === "\n" && source[target.blockEnd] === "\n" ? target.blockEnd + 1 : target.blockEnd;
      change((src) => src.slice(0, target.blockStart) + src.slice(end));
      setOpen(null);
    },
  };
}
