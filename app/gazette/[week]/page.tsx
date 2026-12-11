import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GazettePage from "../GazettePage";
import { FEATURES } from "@/lib/features";
import DynamicMarker from "@/components/DynamicMarker";

// One week's issue of the Locus Gazette (/gazette/2026-w49).
export async function generateMetadata({ params }: { params: Promise<{ week: string }> }): Promise<Metadata> {
  const { week } = await params;
  const m = /^(\d{4})-w(\d{1,2})$/i.exec(week);
  return { title: m ? `the gazette · week ${Number(m[2])}, ${m[1]}` : "the gazette", description: "One week on locus, as an issue of the Locus Gazette.", alternates: { canonical: `/gazette/${week.toLowerCase()}` } };
}

export default function Page() {
  if (!FEATURES.gazette) notFound(); // switched off (lib/features.ts)
  return (
    <>
      <GazettePage />
      <DynamicMarker />
    </>
  );
}
