// What the TeX engine is doing, for the one line the editor shows while the first PDF is on its way:
// downloading (with real byte counts), starting, ready, or failed. Compiling itself ("typesetting") is the
// editor's own state. A tiny store with no React in it, so lib/compiler can write to it and any component can read it.

export type EngineStatus =
  | { phase: "idle" } // nothing asked for it yet
  | { phase: "downloading"; got: number; total: number } // bytes read so far, of what this device still needs (total 0: not known yet)
  | { phase: "starting" } // everything is here: the engine is being set up
  | { phase: "ready" }
  | { phase: "failed"; offline: boolean; message: string };

let status: EngineStatus = { phase: "idle" };
const listeners = new Set<() => void>();

export const getEngineStatus = () => status;
export function setEngineStatus(next: EngineStatus) {
  status = next;
  listeners.forEach((l) => l());
}
export function subscribeEngineStatus(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// "8.2 / 53.0 MB", or "8.2 MB" while the total isn't known yet.
export function downloadLine(s: Extract<EngineStatus, { phase: "downloading" }>) {
  const mb = (n: number) => (n / 1e6).toFixed(1);
  return s.total > 0 ? `${mb(Math.min(s.got, s.total))} / ${mb(s.total)} MB` : `${mb(s.got)} MB`;
}
