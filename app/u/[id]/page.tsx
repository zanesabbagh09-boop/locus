import type { Metadata } from "next";
import ProfilePage from "./ProfilePage";
import DynamicMarker from "@/components/DynamicMarker";
import { getAuthor } from "@/lib/publications/server";
import { plainSummary } from "@/lib/tex/plain";
import { SITE_NAME } from "@/lib/site";

// Someone's page. The page itself loads in the browser (ProfilePage); the server only names it,
// so a shared link and the tab say whose page it is.

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function generateMetadata({ params }: PageProps<"/u/[id]">): Promise<Metadata> {
  const { id } = await params;
  let author: Awaited<ReturnType<typeof getAuthor>>;
  try {
    author = await getAuthor(id);
  } catch {
    return {}; // the database didn't answer: the site's own title
  }
  if (!author) return { title: "no one here", robots: { index: false } };
  const description = author.bio ? plainSummary(author.bio, 200) : `${plural(author.papers, "paper")} and ${plural(author.ideas, "idea")} on locus.`;
  const path = `/u/${id}`;
  return {
    title: author.name,
    description,
    alternates: { canonical: path },
    openGraph: { type: "profile", url: path, siteName: SITE_NAME, title: author.name, description },
    twitter: { card: "summary_large_image", title: author.name, description },
  };
}

export default function Page() {
  return (
    <>
      <ProfilePage />
      <DynamicMarker />
    </>
  );
}
