import { siglumCompiler } from "./siglum";
import type { Compiler } from "./types";

// ===== THE SWITCH =====
// Change this one line to change how the entire app compiles.
// (A server compiler for publishing + weak devices arrives in Phase 6.)
const engine: Compiler = siglumCompiler;

// One engine, one compile at a time: each waits for the one before it.
// (The paper's live preview and small previews, like molecules, share the engine.)
let queue: Promise<unknown> = Promise.resolve();
export const compiler: Compiler = {
  name: engine.name,
  compile(input) {
    const run = queue.then(() => engine.compile(input));
    queue = run.catch(() => undefined); // a failed compile mustn't block the next one
    return run;
  },
};

export { siglumCompiler };
export { engineIsHere, engineShouldWait, stopCompile, warmEngine } from "./siglum";
export type { Compiler, CompileInput, CompileResult } from "./types";