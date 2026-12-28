// Lets node's own test runner read the site's TypeScript: "@/…" is the repo, and imports don't name their extension.
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = new URL("../", import.meta.url);
registerHooks({
  resolve(name, context, next) {
    const at = name.startsWith("@/") ? new URL(name.slice(2), root) : /^\.\.?\//.test(name) && context.parentURL?.startsWith("file:") ? new URL(name, context.parentURL) : null;
    if (at && !at.href.includes("/node_modules/"))
      for (const end of ["", ".ts", ".tsx", "/index.ts"]) {
        const file = fileURLToPath(at) + end;
        if (/\.\w+$/.test(file) && existsSync(file)) return { url: pathToFileURL(file).href, shortCircuit: true, ...(file.endsWith("x") ? {} : { format: file.endsWith(".ts") ? "module-typescript" : undefined }) };
      }
    return next(/^next\/[a-z]+$/.test(name) ? `${name}.js` : name, context); // (node wants the extension there too)
  },
});
