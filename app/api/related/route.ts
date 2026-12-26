import { related } from "@/lib/searchIndex";

// /api/related?paper=<id>: the three published papers closest to it by topic (lib/searchIndex.ts). The same for everyone.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("paper") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "which paper?" }, { status: 400 });
  try {
    return Response.json({ papers: await related(id) }, { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  } catch (e) {
    console.error("related:", e instanceof Error ? e.message : e);
    return Response.json({ error: "couldn't look" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
