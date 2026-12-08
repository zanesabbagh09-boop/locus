import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

// Any address with no page behind it: stated as a theorem, and proved by contradiction.
export default function NotFound() {
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-16 lg:px-12 lg:pt-24">
        <p className="font-mono text-[13px] text-[#dc322f]">! LaTeX Error: File not found.</p>
        <h1 className="mt-5 text-5xl leading-none md:text-7xl">nothing here.</h1>
        <div className="mt-9 max-w-2xl border-l-2 border-rule-strong pl-5 text-[19px] leading-[1.7] text-soft sm:pl-7">
          <p>
            <b className="text-paper">Theorem 404.</b> <i>There is no page at this address.</i>
          </p>
          <p className="mt-3">
            <i className="text-paper">Proof.</i> Suppose, for contradiction, that there were one. Then locus would have shown it to you. It showed you this page instead, which is a different page. Hence there is none.{" "}
            <span className="float-right text-paper">∎</span>
          </p>
          <p className="mt-3">
            <b className="text-paper">Corollary.</b> The link was mistyped, or the page has moved.
          </p>
        </div>
        <div className="mt-9 flex flex-wrap gap-6 font-mono text-[13px]">
          <Link href="/" className="text-accent underline-offset-4 hover:underline">
            {"\\discover"} →
          </Link>
          <Link href="/book" className="text-soft underline-offset-4 transition-colors hover:text-paper hover:underline">
            {"\\thebook"} →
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
