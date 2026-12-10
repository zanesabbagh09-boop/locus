import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata = { title: "Privacy" };

// ⚠️ Replace with your real contact email (the one you gave Google as the support email).
const CONTACT_EMAIL = "zanesabbagh09@gmail.com";
const LAST_UPDATED = "November 26, 2026";

const SECTIONS: { heading: string; body: string }[] = [
  {
    heading: "What locus collects",
    body:
      "When you sign in with Google, locus receives your name, email address, and profile picture. " +
      "locus also stores what you create: documents, publications, ideas, and any reports you submit.",
  },
  {
    heading: "What is private and what is public",
    body:
      "Documents in My Library are private: only you can see them. " +
      "Publications and ideas are public: anyone can read them, along with the author name shown on them. " +
      "Reports are seen only by the person who runs locus.",
  },
  {
    heading: "Without an account",
    body:
      "You can write without signing in. Those documents stay in your own browser and are never sent to locus's servers.",
  },
  {
    heading: "Where your data is stored",
    body:
      "Account data, documents, publications and ideas are stored with Supabase (database and file storage). " +
      "The website is hosted by Vercel. LaTeX documents are compiled inside your own browser.",
  },
  {
    heading: "What locus does not do",
    body:
      "locus has no ads, does not sell or share your data, and does not use tracking or analytics cookies. " +
      "The only cookie keeps you signed in.",
  },
  {
    heading: "Deleting your data",
    body:
      "You can delete documents, publications and ideas yourself at any time. " +
      `To delete your whole account and everything in it, email ${CONTACT_EMAIL}.`,
  },
  {
    heading: "Age",
    body: "locus is not intended for children under 13.",
  },
  {
    heading: "Changes",
    body: "If this policy changes, the date below will change with it.",
  },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />

      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 font-mono text-sm text-muted">\privacy</p>
        <h1 className="max-w-4xl text-5xl font-normal leading-[1.06] md:text-7xl">
          privacy.
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-soft md:text-lg">
          What locus stores about you, and what it never does.
        </p>
      </section>

      <section className="mx-auto max-w-[1500px] px-6 pb-24 lg:px-12">
        {SECTIONS.map((section) => (
          <div
            key={section.heading}
            className="grid gap-4 border-t border-rule-strong py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
          >
            <h2 className="text-xs font-medium text-soft">
              {section.heading.toLowerCase()}
            </h2>
            <p className="max-w-[65ch] text-base leading-8 text-soft">{section.body}</p>
          </div>
        ))}
        <p className="border-t border-rule-strong pt-10 text-xs text-muted">Last updated {LAST_UPDATED}.</p>
      </section>

      <SiteFooter />
    </main>
  );
}