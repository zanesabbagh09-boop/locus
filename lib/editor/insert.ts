// The editor toolbar's list and formula. A selection becomes the list (a line an item, dashes and numbers taken off) or
// goes inside the dollar signs; with nothing selected, a run of dashed lines at the cursor becomes one, or an empty one
// goes in with its first words picked, to be typed over. All through the editor, so ⌘Z takes it back.
import type { OnMount } from "@monaco-editor/react";
import { itemize, listAt, LIST_LINE } from "@/lib/latex/list";

export type Editor = Parameters<OnMount>[0] | null;
type Range = { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number };

function between(ed: NonNullable<Editor>, from: number, to: number): Range {
  const model = ed.getModel()!;
  const [a, b] = [model.getPositionAt(from), model.getPositionAt(to)];
  return { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column };
}

// `text` in place of `range`, with the part of it from picked[0] to picked[1] selected.
function put(ed: NonNullable<Editor>, range: Range, text: string, picked: [number, number]) {
  const model = ed.getModel()!;
  const at = model.getOffsetAt({ lineNumber: range.startLineNumber, column: range.startColumn });
  ed.pushUndoStop();
  ed.executeEdits("toolbar", [{ range, text, forceMoveMarkers: true }]);
  ed.pushUndoStop();
  ed.setSelection(between(ed, at + picked[0], at + picked[1]));
  ed.focus();
}

// line: the first line of the typed list, when the place is known (else it's the selection's, or the cursor's).
export function makeList(ed: Editor, line?: number) {
  const model = ed?.getModel();
  const sel = ed?.getSelection();
  if (!ed || !model || !sel) return;
  const lines = model.getLinesContent();
  const whole = (from: number, to: number): Range => ({ startLineNumber: from + 1, startColumn: 1, endLineNumber: to + 1, endColumn: model.getLineMaxColumn(to + 1) });
  if (line === undefined && !sel.isEmpty()) {
    const rows = lines.slice(sel.startLineNumber - 1, sel.endLineNumber).filter((l) => l.trim());
    if (rows.length === 0) return;
    const latex = itemize(rows.map((l) => (LIST_LINE.exec(l)?.[3] ?? l).trim()), rows.every((l) => /^\d/.test(LIST_LINE.exec(l)?.[2] ?? "")));
    return put(ed, whole(sel.startLineNumber - 1, sel.endLineNumber - 1), latex, [latex.length, latex.length]);
  }
  let from = (line ?? sel.startLineNumber) - 1;
  while (line === undefined && from > 0 && LIST_LINE.test(lines[from]) && LIST_LINE.test(lines[from - 1])) from--;
  const typed = listAt(lines, from);
  if (typed) return put(ed, whole(typed.from, typed.to), typed.latex, [typed.latex.length, typed.latex.length]);
  const blank = !lines[from].trim(); // (on a line with words in it, the list goes under them)
  const latex = `${blank ? "" : "\n"}${itemize(["first", "second"])}`;
  const first = latex.indexOf("first");
  put(ed, blank ? whole(from, from) : { ...whole(from, from), startColumn: model.getLineMaxColumn(from + 1) }, latex, [first, first + 5]);
}

export function makeFormula(ed: Editor) {
  const model = ed?.getModel();
  const sel = ed?.getSelection();
  if (!ed || !model || !sel) return;
  const inside = model.getValueInRange(sel).trim() || "x^2";
  put(ed, sel, `$${inside}$`, [1, 1 + inside.length]);
}

// Selects `text` where it first is, so that typing takes its place. The keyboard goes there too, but not on a touch
// screen, where that would bring one up over the page.
export function pickText(ed: Editor, text: string) {
  const at = ed?.getModel()?.getValue().indexOf(text) ?? -1;
  if (!ed || at < 0) return false;
  ed.setSelection(between(ed, at, at + text.length));
  if (!window.matchMedia("(pointer: coarse)").matches) ed.focus();
  return true;
}
