// Small LaTeX files that the in-browser compiler's package bundles are missing.
// We ship them unchanged in /public/tex (each keeps its own license header) and add them to a compile when needed.
const cache = new Map<string, Promise<string | null>>();

export function loadTexHelper(name: string): Promise<string | null> {
  let hit = cache.get(name);
  if (!hit) {
    hit = fetch(`/tex/${name}`)
      .then((r) => (r.ok ? r.text() : null))
      .catch(() => null);
    cache.set(name, hit);
  }
  return hit;
}

// chemfig \input's simplekv.tex, which the bundles don't include.
export const USES_CHEMFIG = /\\usepackage(\[[^\]]*\])?\{[^}]*chemfig/;
