import { needsSource } from "@/lib/tex/abstract";

// A paper's preview, when it has no abstract, is the start of its own words. The stored excerpt can't be trusted
// once there's math in it (needsSource says why), so the server cuts it again from the paper's source
// (/api/excerpt/<id>): the browser never downloads a source to show a card. Asked once a paper and version, and
// kept; a list waits for its answers (a short while at most), so a row is right the first time it's drawn.
// Nothing is written: the stored rows stay as they are.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WAIT = 2500; // ms: past this a list shows the stored excerpt (drawn safely: components/TexPreview.tsx)
const cut = new Map<string, Promise<string | null>>(); // "<id>:<updated>" → the excerpt; null when it couldn't be had

function ask(id: string, updatedAt: number): Promise<string | null> {
  const key = `${id}:${updatedAt}`;
  let answer = cut.get(key);
  if (!answer) {
    answer = fetch(`/api/excerpt/${id}?v=${updatedAt}`, { signal: AbortSignal.timeout(WAIT) })
      .then((res) => (res.ok ? (res.json() as Promise<{ excerpt?: unknown }>) : null))
      .then((body) => (typeof body?.excerpt === "string" ? body.excerpt : null))
      .catch(() => null);
    cut.set(key, answer);
    void answer.then((excerpt) => excerpt === null && cut.delete(key)); // (a failure isn't kept: the next list asks again)
  }
  return answer;
}

export async function withTrueExcerpts<T extends { id: string; updatedAt: number; abstract: string; excerpt: string }>(rows: T[]): Promise<T[]> {
  if (typeof window === "undefined") return rows; // (on the server: lib/publications/server.ts reads the sources itself)
  const need = rows.filter((row) => UUID.test(row.id) && needsSource(row.abstract, row.excerpt));
  if (need.length === 0) return rows;
  const answers = await Promise.all(need.map((row) => ask(row.id, row.updatedAt)));
  const fresh = new Map(need.map((row, i) => [row.id, answers[i]]));
  return rows.map((row) => {
    const excerpt = fresh.get(row.id);
    return typeof excerpt === "string" ? { ...row, excerpt } : row;
  });
}
