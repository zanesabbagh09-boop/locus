// One short line at the bottom of the window saying what just happened: "% saved for later". A new one replaces the
// last. (Drawn by components/Toast.tsx, in the root layout.)
export type Toast = { id: number; text: string; bad: boolean; action?: { label: string; href?: string; run?: () => void } };

let toast: Toast | null = null;
let count = 0;
const listeners = new Set<() => void>();

export function say(text: string, action?: Toast["action"], bad = false) {
  toast = { id: ++count, text, action, bad };
  listeners.forEach((tell) => tell());
}
export function hush(id?: number) {
  if (!toast || (id !== undefined && toast.id !== id)) return;
  toast = null;
  listeners.forEach((tell) => tell());
}
export const said = () => toast;
export function onSay(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}
