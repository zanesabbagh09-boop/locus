import type { Metadata } from "next";
import { Suspense } from "react";
import { fieldSnapshot } from "@/lib/locus/server";
import FieldPage from "./FieldPage";
import DynamicMarker from "@/components/DynamicMarker";
import { FIELDS, fieldFromSlug, fieldSlug } from "@/lib/fields";

// A field's own page: its papers, its ideas and its people (and its problems and journals, when those are on).
export async function generateMetadata({ params }: { params: Promise<{ field: string }> }): Promise<Metadata> {
  const { field: slug } = await params;
  const field = fieldFromSlug(slug);
  return field ? { title: field.toLowerCase(), description: `${field} on locus: its papers, ideas and the people writing in it.`, alternates: { canonical: `/f/${slug}`, types: { "application/atom+xml": `/feed/${slug}` } } } : { title: "a field", robots: { index: false } };
}

// The fields are a fixed list, so each one's page is made ahead of time (any other address is answered
// when it's asked for, and says there's no such field).
export function generateStaticParams() {
  return FIELDS.map((f) => ({ field: fieldSlug(f) }));
}

// The field's papers and ideas are read on the server and kept (lib/locus/server.ts): read again when something
// is published, changed or deleted, or at the latest an hour on. Until they're in, the page says they're coming.
export default function Page({ params }: PageProps<"/f/[field]">) {
  return (
    <>
      <Suspense fallback={<FieldPage data={undefined} />}>
        <Field params={params} />
      </Suspense>
      <DynamicMarker />
    </>
  );
}

async function Field({ params }: Pick<PageProps<"/f/[field]">, "params">) {
  const field = fieldFromSlug((await params).field);
  return <FieldPage data={field ? await fieldSnapshot(field) : null} />;
}
