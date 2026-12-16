import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";

// Any address with no page behind it: stated as a theorem, and proved by contradiction.
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">! LaTeX Error: File not found.</span>
          </p>
          <h1 className="locus-head mt-4">nothing here.</h1>
          <div className="mt-10 max-w-[60ch] border-t border-rule pt-8 text-[19px] leading-[1.6] text-soft">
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
          <div className="locus-meta mt-10 flex flex-wrap gap-x-8 gap-y-3">
            <Link href="/" className="locus-arrow text-paper">
              {"\\discover"} <span className="locus-arr">→</span>
            </Link>
            <Link href="/book" className="locus-arrow text-muted hover:text-paper">
              {"\\thebook"} <span className="locus-arr">→</span>
            </Link>
            <Link href="/library" className="locus-arrow text-muted hover:text-paper">
              {"\\library"} <span className="locus-arr">→</span>
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
