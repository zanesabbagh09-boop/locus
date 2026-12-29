"use client";

import { useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { FIELD_COLORS, fieldColor, FIELDS, fieldSlug } from "@/lib/fields";
import { fieldsSaid } from "@/lib/fieldWords";
import { plainOf, readRich, writeRich, type Line, type Run } from "@/lib/ideas/rich";

// Where an idea is written: a box whose words look as they will, with four things to press: subheading, color, bold,
// italic. The browser does the editing (so undo is its own); what comes out is lib/ideas/rich.ts's text, and anything
// else pasted in arrives as plain words. A field's name in the words shows in its color without being changed.
export type RichBoxHandle = { set: (raw: string) => void; focus: () => void; put: (before: string, after: string, math: boolean) => void };

const NO_COLOR = "#010101"; // (what "no color" is written as; the stylesheet gives it the text's own)
const colorOf = (el: Element) => FIELDS.find((f) => FIELD_COLORS[f] === el.getAttribute("color")?.toLowerCase());
const BLOCK = /^(?:DIV|P|H[1-6]|LI|UL|OL|BLOCKQUOTE)$/;

function readBox(root: HTMLElement): Line[] {
  const lines: Line[] = [{ sub: false, runs: [] }];
  let fresh = true; // the line being written has nothing in it, not even a break
  const line = (sub: boolean) => {
    if (!fresh) lines.push({ sub, runs: [] });
    else lines[lines.length - 1].sub = sub;
    fresh = true;
  };
  const walk = (node: Node, look: Omit<Run, "text">, sub: boolean) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        (child.nodeValue ?? "").replace(/\u00a0/g, " ").replace(/\u200b/g, "").split("\n").forEach((text, i) => {
          if (i > 0) {
            fresh = false;
            line(sub);
          }
          if (!text) return;
          lines[lines.length - 1].runs.push({ text, ...look });
          fresh = false;
        });
      } else if (child instanceof HTMLElement) {
        if (child.tagName === "BR") {
          fresh = false;
          if (child.nextSibling) line(sub); // (the last break in a line only holds it open)
          continue;
        }
        const block = BLOCK.test(child.tagName);
        const heads = sub || child.tagName === "H3";
        if (block) line(heads);
        const next = { ...look };
        if (/^(?:B|STRONG)$/.test(child.tagName)) next.bold = true;
        if (/^(?:I|EM)$/.test(child.tagName)) next.italic = true;
        if (child.tagName === "FONT" && child.hasAttribute("color")) next.color = colorOf(child);
        walk(child, next, heads);
        if (block && child.nextSibling && !BLOCK.test(child.nextSibling.nodeName)) {
          fresh = false;
          line(sub);
        }
      }
    }
  };
  walk(root, {}, false);
  return lines;
}

function drawBox(root: HTMLElement, raw: string) {
  root.replaceChildren(
    ...readRich(raw).map(({ sub, runs }) => {
      const el = document.createElement(sub ? "h3" : "div");
      for (const r of runs) {
        let node: Node = document.createTextNode(r.text);
        const inside = (tag: string, color?: string) => {
          const wrap = document.createElement(tag);
          if (color) wrap.setAttribute("color", color);
          wrap.append(node);
          node = wrap;
        };
        if (r.italic) inside("i");
        if (r.bold) inside("b");
        if (r.color) inside("font", FIELD_COLORS[r.color]);
        el.append(node);
      }
      if (!runs.length) el.append(document.createElement("br"));
      return el;
    }),
  );
}

// The fields named in it, in their colors: painted over the words (CSS highlights), so the words themselves aren't touched.
function tint(root: HTMLElement) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  const found = new Map<string, Range[]>();
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = nodes.nextNode(); n; n = nodes.nextNode()) {
    if (n.parentElement?.closest(`font[color]:not([color="${NO_COLOR}"])`)) continue; // (a color they chose stands)
    for (const { from, to, field } of fieldsSaid(n.nodeValue ?? "")) {
      const range = document.createRange();
      range.setStart(n, from);
      range.setEnd(n, to);
      found.set(field, [...(found.get(field) ?? []), range]);
    }
  }
  for (const f of FIELDS) {
    const ranges = found.get(f);
    if (ranges) CSS.highlights.set(`said-${fieldSlug(f)}`, new Highlight(...ranges));
    else CSS.highlights.delete(`said-${fieldSlug(f)}`);
  }
}

type Now = { bold: boolean; italic: boolean; sub: boolean; color: string | undefined };
export default function RichBox({ ref, label, placeholder = "", start = "", small = false, begin = false, onChange, onKeyDown }: { begin?: boolean; ref?: Ref<RichBoxHandle>; label: string; placeholder?: string; start?: string; small?: boolean; onChange: (raw: string, plain: string) => void; onKeyDown?: (e: KeyboardEvent) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const spot = useRef<Range | null>(null); // where the cursor was in here, for a press that takes the focus
  const [now, setNow] = useState<Now>({ bold: false, italic: false, sub: false, color: undefined });
  const [colors, setColors] = useState(false); // the colors are out
  const [empty, setEmpty] = useState(!start);

  const look = () => {
    const at = window.getSelection();
    if (!box.current || !at?.rangeCount || !box.current.contains(at.anchorNode)) return;
    spot.current = at.getRangeAt(0).cloneRange();
    const el = at.anchorNode instanceof Element ? at.anchorNode : at.anchorNode?.parentElement;
    const font = el?.closest("font[color]");
    const sub = !!el?.closest("h3");
    setNow({ bold: !sub && document.queryCommandState("bold"), italic: document.queryCommandState("italic"), sub, color: font && box.current.contains(font) ? colorOf(font) : undefined });
  };
  const changed = () => {
    const root = box.current;
    if (!root) return;
    const lines = readBox(root);
    const plain = plainOf(lines);
    setEmpty(plain === "" && !lines[0].sub);
    tint(root);
    onChange(plain.trim() ? writeRich(lines) : "", plain);
  };
  const draw = (raw: string) => {
    if (!box.current) return;
    drawBox(box.current, raw);
    spot.current = null;
    changed();
  };
  const focus = () => {
    const root = box.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    const at = window.getSelection();
    if (spot.current && root.contains(spot.current.startContainer)) {
      at?.removeAllRanges();
      at?.addRange(spot.current);
    } else {
      at?.selectAllChildren(root);
      at?.collapseToEnd();
    }
  };
  const run = (command: string, value?: string) => {
    if (document.activeElement !== box.current) focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command, false, value);
    changed();
    look();
  };
  const inSub = () => {
    const at = window.getSelection()?.anchorNode; // (asked now: what was last drawn can be a key behind)
    return !!(at instanceof Element ? at : at?.parentElement)?.closest("h3");
  };
  const bold = () => {
    if (document.activeElement !== box.current) focus();
    if (!inSub()) run("bold");
  };
  const heading = () => {
    if (document.activeElement !== box.current) focus();
    run("formatBlock", inSub() ? "div" : "h3");
  }; // (a subheading is bold already)
  const paint = (field?: string) => {
    run("foreColor", field ? FIELD_COLORS[field] : NO_COLOR);
    setNow((n) => ({ ...n, color: field }));
    setColors(false);
  };

  useImperativeHandle(ref, () => ({
    set: draw,
    focus,
    put(before, after, math) {
      if (document.activeElement !== box.current) focus();
      const at = window.getSelection();
      if (!at?.rangeCount || !box.current) return;
      const upTo = at.getRangeAt(0).cloneRange();
      const chosen = at.toString();
      upTo.setStart(box.current, 0);
      upTo.setEnd(at.getRangeAt(0).startContainer, at.getRangeAt(0).startOffset);
      const dollars = math && (upTo.toString().match(/\$/g) ?? []).length % 2 === 0 ? "$" : ""; // outside of $…$ a command gets its own
      document.execCommand("insertText", false, dollars + before + chosen + after + dollars);
      for (let i = 0; i < (after + dollars).length; i++) at.modify("move", "backward", "character");
      changed();
    },
  }));

  const events = useRef({ look, draw, focus });
  useEffect(() => {
    events.current = { look, draw, focus };
  });
  useEffect(() => {
    document.execCommand("defaultParagraphSeparator", false, "div");
    events.current.draw(start);
    if (begin) events.current.focus(); // (at the end of what is there)
    const moved = () => events.current.look();
    document.addEventListener("selectionchange", moved);
    return () => {
      document.removeEventListener("selectionchange", moved);
      if ("highlights" in CSS) for (const f of FIELDS) CSS.highlights.delete(`said-${fieldSlug(f)}`);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- (what it starts with is only for the start)
  }, []);

  const hold = (e: React.SyntheticEvent) => e.preventDefault(); // (a press leaves the cursor, and what's selected, where they are)
  const swatch = (field?: string) => (
    <button key={field ?? ""} type="button" onMouseDown={hold} onClick={() => paint(field)} aria-label={field?.toLowerCase() ?? "no color"} title={field?.toLowerCase() ?? "no color"} aria-pressed={now.color === field} className="say-swatch">
      <span style={{ background: field ? fieldColor(field) : "var(--color-paper)" }} />
    </button>
  );
  return (
    <div className="say-box" data-small={small || undefined}>
      <div role="toolbar" aria-label="How it looks" className="say-tools">
        <button type="button" onMouseDown={hold} onClick={heading} aria-pressed={now.sub} className="calm-tab">
          subheading
        </button>
        <button type="button" onMouseDown={hold} onClick={() => setColors(!colors)} aria-expanded={colors} className="calm-tab inline-flex items-center gap-2">
          color <span aria-hidden="true" className="h-3 w-3" style={{ background: now.color ? fieldColor(now.color) : "var(--color-paper)" }} />
        </button>
        <button type="button" onMouseDown={hold} onClick={bold} aria-pressed={now.bold} aria-disabled={now.sub} className="calm-tab aria-disabled:opacity-40">
          bold
        </button>
        <button type="button" onMouseDown={hold} onClick={() => run("italic")} aria-pressed={now.italic} className="calm-tab italic">
          italic
        </button>
        {colors && (
          <span role="group" aria-label="Color" className="flex w-full">
            {swatch()}
            {FIELDS.map(swatch)}
          </span>
        )}
      </div>
      <div
        ref={box}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        data-ask={empty ? placeholder : undefined}
        className="say-words"
        onInput={changed}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"));
        }}
        onDrop={hold}
        onKeyDown={(e) => {
          const key = (e.metaKey || e.ctrlKey) && !e.altKey ? e.key.toLowerCase() : "";
          if (key === "b" || key === "i" || key === "u") {
            e.preventDefault();
            if (key === "b") bold();
            if (key === "i") run("italic");
          } else onKeyDown?.(e);
        }}
      />
    </div>
  );
}
