import { siglumCompiler } from "./siglum";
import type { Compiler } from "./types";

// ===== THE SWITCH =====
// Change this one line to change how the entire app compiles.
// (A server compiler for publishing + weak devices arrives in Phase 6.)
export const compiler: Compiler = siglumCompiler;

export { siglumCompiler };
export type { Compiler, CompileInput, CompileResult } from "./types";