import type { Metadata } from "next";
import FieldPage from "./FieldPage";
import DynamicMarker from "@/components/DynamicMarker";
import { FIELDS, fieldFromSlug, fieldSlug } from "@/lib/fields";

// A field's own page: its petal, its papers, its open problems, its journals and its people.
export async function generateMetadata({ params }: { params: Promise<{ field: string }> }): Promise<Metadata> {
  const { field: slug } = await params;
  const field = fieldFromSlug(slug);
  return field ? { title: field.toLowerCase(), description: `${field} on locus: its papers, open problems, journals and the people writing in it.`, alternates: { canonical: `/f/${slug}`, types: { "application/atom+xml": `/feed/${slug}` } } } : { title: "a field" };
}

// The fields are a fixed list, so each one's page is made ahead of time (any other address is answered
// when it's asked for, and says there's no such field).
export function generateStaticParams() {
  return FIELDS.map((f) => ({ field: fieldSlug(f) }));
}

export default function Page() {
  return (
    <>
      <FieldPage />
      <DynamicMarker />
    </>
  );
}
