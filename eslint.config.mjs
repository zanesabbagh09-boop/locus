import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Not ours to lint: vendored engines copied into public/ (pdf.js by postinstall, siglum) and the design
    // tooling under .claude/.
    "public/pdfjs/**",
    "public/siglum/**",
    ".claude/**",
  ]),
]);

export default eslintConfig;
