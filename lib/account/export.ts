// "Export my work": everything you've written on locus, as one .zip, put together in your browser.
//   drafts/<title>/<title>.tex      each draft's LaTeX (its title, author and abstract written in at the top)
//   drafts/<title>/<title>.bib      its references, if it has any
//   drafts/<title>/images/…         the images you added to it
//   published/<slug>/<slug>.tex     each paper you've published, as published
//   published/<slug>/<slug>.pdf     and its PDF
//   published/<slug>/metadata.json  its title, author, field, dates, license and link
//   published/<slug>/versions/…     every earlier version on record (PDF and source)
//   account.json                    your account and profile, your ideas and your comments
//   README.txt                      what's what
// Signed out, it's the drafts kept in this browser (their images live in an account, so there are none).
import { createClient } from "@/lib/supabase/client";
import { documentStore } from "@/lib/documents";
import { fileName, texOf, zip } from "@/lib/documents/exportZip";
import { listImages, loadImage } from "@/lib/images/store";
import { getPaperLicense, getPaperSource, listPublicationsBy } from "@/lib/publications";
import { splitIdea } from "@/lib/ideas";
import { SITE_URL } from "@/lib/site";
import { listVersions, versionSources } from "@/lib/publications/versions";

type Entry = { name: string; data: Uint8Array };
const enc = new TextEncoder();
const text = (name: string, body: string): Entry => ({ name, data: enc.encode(body) });

async function download(url: string): Promise<Uint8Array | null> {
  try {
    const got = await fetch(url, { cache: "no-store" });
    return got.ok ? new Uint8Array(await got.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// onStep says what's being gathered, for the button to show. Files that can't be fetched are listed in the
// README rather than stopping the whole export.
export async function exportMyWork(onStep: (what: string) => void = () => {}): Promise<{ blob: Blob; count: number }> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  const entries: Entry[] = [];
  const missed: string[] = [];

  // Drafts
  onStep("drafts");
  const docs = await documentStore.list();
  const taken = new Set<string>();
  for (const doc of docs) {
    const name = fileName(doc.metadata.title, taken);
    entries.push(text(`drafts/${name}/${name}.tex`, texOf(doc)));
    if (doc.metadata.references?.trim()) entries.push(text(`drafts/${name}/${name}.bib`, doc.metadata.references));
    if (!user) continue;
    try {
      for (const image of await listImages(doc.id)) {
        try {
          entries.push({ name: `drafts/${name}/images/${image.name}`, data: (await loadImage(doc.id, image.name)).bytes });
        } catch {
          missed.push(`drafts/${name}/images/${image.name}`);
        }
      }
    } catch {
      // no images (or images aren't set up): nothing to add
    }
  }

  let published = 0;
  if (user) {
    // Published papers, with their PDFs and every version on record
    onStep("published papers");
    const papers = await listPublicationsBy(user.id, 500, true);
    for (const p of papers) {
      const dir = `published/${p.slug}`;
      const source = await getPaperSource(p.slug).catch(() => null);
      if (source !== null) entries.push(text(`${dir}/${p.slug}.tex`, source));
      const pdf = await download(p.pdfUrl);
      if (pdf) entries.push({ name: `${dir}/${p.slug}.pdf`, data: pdf });
      else missed.push(`${dir}/${p.slug}.pdf`);
      const versions = await listVersions(p.id);
      // what the paper is, beside it (the license as shown on its page; null for papers from before licenses)
      const meta = {
        id: p.id,
        slug: p.slug,
        url: `${SITE_URL}/p/${p.slug}`,
        title: p.title,
        author: p.authorName,
        abstract: p.abstract,
        field: p.field,
        sections: p.sections,
        published_at: new Date(p.publishedAt).toISOString(),
        updated_at: new Date(p.updatedAt).toISOString(),
        license: await getPaperLicense(p.id).catch(() => null),
        versions: versions.length,
      };
      entries.push(text(`${dir}/metadata.json`, JSON.stringify(meta, null, 2)));
      if (versions.length) {
        const sources = await versionSources(p.id, versions.map((v) => v.version)).catch(() => ({}) as Record<number, string>);
        for (const v of versions) {
          if (sources[v.version] !== undefined) entries.push(text(`${dir}/versions/v${v.version}.tex`, sources[v.version]));
          const vpdf = await download(v.pdfUrl);
          if (vpdf) entries.push({ name: `${dir}/versions/v${v.version}.pdf`, data: vpdf });
          else missed.push(`${dir}/versions/v${v.version}.pdf`);
        }
      }
      published++;
    }

    // The account, the profile, ideas and comments
    onStep("your account");
    const [profile, ideas, comments] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("ideas").select("id, field, body, builds_on, created_at").eq("author_id", user.id).order("created_at"),
      supabase.from("comments").select("id, kind, target_id, reply_to, body, created_at").eq("author_id", user.id).order("created_at"),
    ]);
    const account = {
      exported_at: new Date().toISOString(),
      account: { id: user.id, email: user.email, signed_up: user.created_at, signs_in_with: user.app_metadata?.provider ?? "email" },
      profile: profile.data ?? null,
      ideas: (ideas.data ?? []).map(({ body, ...idea }) => ({ ...idea, body: splitIdea(body).rich ?? splitIdea(body).text, ...(splitIdea(body).fields.length ? { fields: splitIdea(body).fields } : {}), builds_on_idea: splitIdea(body).on })),
      comments: comments.data ?? [],
    };
    entries.push(text("account.json", JSON.stringify(account, null, 2)));
  }

  entries.push(
    text(
      "README.txt",
      [
        "Your work on locus, exported " + new Date().toISOString().slice(0, 10) + ".",
        "",
        `drafts/      ${docs.length} draft${docs.length === 1 ? "" : "s"}: the LaTeX, references (.bib) and images of each.`,
        user ? `published/   ${published} published paper${published === 1 ? "" : "s"}: as published, with the PDF, metadata.json and every earlier version on record.` : "published/   (sign in to include the papers you've published)",
        user ? "account.json your account, your profile, your ideas and your comments." : "",
        ...(missed.length ? ["", "These couldn't be fetched just now (try the export again):", ...missed.map((m) => "  " + m)] : []),
      ]
        .filter((l, i, all) => l !== "" || all[i - 1] !== "")
        .join("\n") + "\n",
    ),
  );
  return { blob: zip(entries), count: docs.length + published };
}
