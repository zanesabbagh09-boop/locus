import type { Metadata } from "next";
import JournalPage from "./JournalPage";
import DynamicMarker from "@/components/DynamicMarker";
import { getJournalName } from "@/lib/publications/server";
import { FEATURES } from "@/lib/features";

// A journal's page: its masthead, its issues, and (for its editor) the submissions waiting.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  if (!FEATURES.journals) return { title: "not found" }; // (the layout answers 404; don't ask the database)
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
