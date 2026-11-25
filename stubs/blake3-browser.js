// Stand-in for blake3-wasm/browser.js.
// The real package (2.1.5) is missing blake3_js_bg.js, which breaks the Next.js build.
// Throwing here makes Siglum's optional import fail on purpose,
// so it uses its built-in DJB2 change-detection hash instead.
throw new Error("blake3-wasm disabled in theorem; Siglum uses its DJB2 fallback");

export function hash() {
  throw new Error("blake3-wasm disabled");
}