import type { Metadata } from "next";
import { Suspense } from "react";
import { personSnapshot } from "@/lib/locus/server";
import ProfilePage from "./ProfilePage";
import DynamicMarker from "@/components/DynamicMarker";
import { authorIndexable, getAuthor, resolveAuthor } from "@/lib/publications/server";
import { plainSummary } from "@/lib/tex/plain";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// Someone's page. The page itself loads in the browser (ProfilePage); the server only names it,
// so a shared link and the tab say whose page it is.

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function generateMetadata({ params }: PageProps<"/u/[id]">): Promise<Metadata> {
  const { id: param } = await params;
  let author: Awaited<ReturnType<typeof getAuthor>>;
  let indexable = true;
  const id = await resolveAuthor(param); // (/u/<id> or /u/<username>)
  try {
    author = id ? await getAuthor(id) : null;
    if (id) indexable = await authorIndexable(id);
  } catch {
    return {}; // the database didn't answer: the site's own title
  }
  if (!author) return { title: "no one here", robots: { index: false } };
  const description = author.bio ? plainSummary(author.bio, 200) : `${plural(author.papers, "paper")} and ${plural(author.ideas, "idea")} on locus.`;
  const path = `/u/${id}`; // (one address, the one the sitemap lists, however they were reached: an id or a username)
  return {
    title: author.name,
    description,
    alternates: { canonical: path, types: { "application/atom+xml": [{ url: `/feed/${id}`, title: `locus: papers by ${author.name}` }] } },
    openGraph: { type: "profile", url: path, siteName: SITE_NAME, title: author.name, description, images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title: author.name, description },
    // (they asked search engines not to: \settings → \privacy)
    ...(indexable ? {} : { robots: { index: false, follow: false } }),
  };
}

// Who they are and what they've made is read on the server (lib/locus/server.ts), just theirs; until it's in,
// the page says it's coming. (Their followers, journals and writing sittings, and whether it's you, are read in the browser.)
export default function Page({ params }: PageProps<"/u/[id]">) {
  return (
    <>
      <Suspense fallback={<ProfilePage id={null} person={undefined} />}>
        <Person params={params} />
      </Suspense>
      <DynamicMarker />
    </>
  );
}

async function Person({ params }: Pick<PageProps<"/u/[id]">, "params">) {
  const { id: param } = await params;
  const id = await resolveAuthor(param); // an id, or a username looked up
  const [person, author, indexable] = id ? await Promise.all([personSnapshot(id), getAuthor(id).catch(() => null), authorIndexable(id).catch(() => false)]) : [null, null, false];
  return (
    <>
      {id && author && indexable && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: personData(id, author) }} />}
      <ProfilePage id={id ?? param} person={person} />
    </>
  );
}

// Who they are, in schema.org's words, for search engines (left out when they asked not to be indexed). "<" escaped
// so nothing in a name or a bio can close the script tag.
function personData(id: string, author: { name: string; bio: string | null }) {
  const url = `${SITE_URL}/u/${id}`;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: { "@type": "Person", "@id": url, name: author.name, url, ...(author.bio ? { description: plainSummary(author.bio, 280) } : {}) },
  }).replace(/</g, "\\u003c");
}
