import type { Metadata } from "next";
import JournalPage from "./JournalPage";
import DynamicMarker from "@/components/DynamicMarker";
import { getJournalName } from "@/lib/publications/server";

// A journal's page: its masthead, its issues, and (for its editor) the submissions waiting.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const journal = await getJournalName(slug).catch(() => null);
  return journal ? { title: journal.name, description: journal.about || `${journal.name}: a journal on locus, edited by ${journal.editorName}.`, alternates: { canonical: `/j/${slug}` } } : { title: "a journal" };
}

export default function Page() {
  return (
    <>
      <JournalPage />
      <DynamicMarker />
    </>
  );
}
