import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

// Any address with no page behind it. Said the way LaTeX says it when a file is missing.
export default function NotFound() {
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-16 lg:px-12 lg:pt-24">
        <p className="font-mono text-[13px] text-[#dc322f]">! LaTeX Error: File not found.</p>
        <h1 className="mt-5 text-5xl leading-none md:text-7xl">nothing here.</h1>
        <p className="mt-6 max-w-xl text-[17px] leading-8 text-soft">The link may be mistyped, or the page has moved.</p>
        <div className="mt-8 flex flex-wrap gap-6 font-mono text-[13px]">
          <Link href="/" className="text-accent underline-offset-4 hover:underline">
            {"\\discover"} →
          </Link>
          <Link href="/library" className="text-soft underline-offset-4 transition-colors hover:text-paper hover:underline">
            {"\\library"} →
          </Link>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
