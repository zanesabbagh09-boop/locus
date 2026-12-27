// What a search can be narrowed by, and what it answers. The address of /search (?q=…&field=…) and the request to
// /api/search are the same words, so a search can be shared as it stands.
import { fieldSlug } from "@/lib/fields";

export type Sort = "relevance" | "newest" | "top";
export type Kind = "papers" | "ideas";
export type Filters = {
  q: string;
  field: string; // a field's slug ("mathematics"), or ""
  from: string; // "2026-05-01": published on or after
  to: string; // …and on or before
  by: string; // part of the author's name
  figures: boolean;
  code: boolean;
  kind: Kind | "";
  sort: Sort;
};
export type Hit = {
  kind: "paper" | "idea";
  id: string;
  slug: string; // a paper's; "" for an idea
  title: string; // an idea's own words
  authorId: string;
  authorName: string;
  field: string;
  fields?: string[]; // all of them, when a paper is in several
  at: number;
  line: string; // a line from it: around the words found, else how it starts
  tex: boolean; // whether that line may hold math to draw (the ones cut from the text are already plain)
  up: number;
  cited: number;
};
export type Results = {
  hits: Hit[];
  count: number; // everything that matches, not only the ones here
  papers: number;
  ideas: number;
  fields: Record<string, number>; // how many match in each field, whichever is picked
  people: { id: string; name: string; papers: number }[];
  meant: string; // what was looked for instead, when nothing had a word as typed; else ""
};
export const PAGE = 20;

const day = (v: string | null) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? "") && !Number.isNaN(Date.parse(v!)) ? v! : "");
export function readFilters(params: { get(key: string): string | null }): Filters {
  const [sort, kind] = [params.get("sort"), params.get("kind")];
  return {
    q: (params.get("q") ?? "").slice(0, 200),
    field: (params.get("field") ?? "").toLowerCase().slice(0, 40),
    from: day(params.get("from")),
    to: day(params.get("to")),
    by: (params.get("by") ?? "").slice(0, 80),
    figures: params.get("figures") === "1",
    code: params.get("code") === "1",
    kind: kind === "papers" || kind === "ideas" ? kind : "",
    sort: sort === "newest" || sort === "top" ? sort : "relevance",
  };
}
export function writeFilters(f: Partial<Filters>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(f)) if (value && value !== "relevance") params.set(key, value === true ? "1" : String(value).trim());
  return params.toString();
}
export const searchHref = (f: Partial<Filters>) => {
  const said = writeFilters(f);
  return said ? `/search?${said}` : "/search";
};
export const inFieldHref = (field: string) => searchHref({ field: fieldSlug(field) });
