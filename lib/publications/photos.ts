// A published paper's photos: the uploaded images it uses (\includegraphics of a figure from the Images panel),
// copied at publish time from the author's private "figures" bucket into the public "covers" bucket, at
// <user id>/<publication id>/<image name>, so anyone can see them on Discover.
// The publications.photos column holds [{ path, caption, featured }]. At most one is featured: the author ticks
// "feature this photo" when publishing, and Discover shows it large, like a print, under the paper.
// The column (run once in Supabase's SQL editor: supabase/migrations/20261206000000_photos.sql):
//   alter table publications add column if not exists photos jsonb not null default '[]'::jsonb;

export type Photo = { url: string; caption: string; featured: boolean };
export type StoredPhoto = { path: string; caption: string; featured: boolean };

export const PHOTO_BUCKET = "covers";
export const MAX_PHOTOS = 8; // copied per paper

const PATH = /^[A-Za-z0-9-]{1,64}\/[A-Za-z0-9-]{1,64}\/i[a-z0-9]{6}\.(png|jpg)$/;

// What the database holds, checked: anything odd is dropped, and only the first featured one counts.
export function sanitizePhotos(raw: unknown, publicUrl: (path: string) => string): Photo[] {
  if (!Array.isArray(raw)) return [];
  let featured = false;
  const out: Photo[] = [];
  for (const r of raw.slice(0, MAX_PHOTOS)) {
    if (!r || typeof r !== "object" || typeof r.path !== "string" || !PATH.test(r.path)) continue;
    const isFeatured: boolean = r.featured === true && !featured;
    featured ||= isFeatured;
    out.push({ url: publicUrl(r.path), caption: typeof r.caption === "string" ? r.caption.slice(0, 300) : "", featured: isFeatured });
  }
  return out;
}

// The caption the paper gives an image: the \caption{…} of the figure that holds its \includegraphics.
export function captionFor(source: string, name: string): string {
  const at = source.indexOf(`{${name}}`);
  if (at === -1) return "";
  const begin = source.lastIndexOf("\\begin{figure", at);
  const end = source.indexOf("\\end{figure", at);
  if (begin === -1 || end === -1 || source.lastIndexOf("\\end{figure", at) > begin) return "";
  const figure = source.slice(begin, end);
  const open = figure.indexOf("\\caption{");
  if (open === -1) return "";
  let depth = 1;
  let i = open + 9;
  for (; i < figure.length && depth > 0; i++) {
    if (figure[i] === "{") depth++;
    else if (figure[i] === "}") depth--;
  }
  return figure
    .slice(open + 9, i - 1)
    .replace(/\\(?:emph|textbf|textit|textsc|text|underline)\{([^{}]*)\}/g, "$1") // styled words, kept
    .replace(/\{\\(?:em|it|bf|sc)\s+([^{}]*)\}/g, "$1")
    .replace(/\\label\{[^}]*\}/g, "")
    .replace(/~/g, " ")
    .replace(/\\([&%#_])/g, "$1") // (\$ stays: Discover sets $math$ in captions)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}
