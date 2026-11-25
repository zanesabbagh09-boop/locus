import { siglumCompiler } from "./siglum";
import { pressaCompiler } from "./pressa";
import type { Compiler } from "./types";

// ===== THE SWITCH =====
// Change this one line to change how the entire app compiles.
//   siglumCompiler → in the browser, free, no quota  (default)
//   pressaCompiler → Pressa's servers, shared 50/month quota  (fallback)
export const compiler: Compiler = siglumCompiler;

// Also export everything, in case some page needs a specific one.
export { siglumCompiler, pressaCompiler };
export type { Compiler, CompileResult } from "./types";