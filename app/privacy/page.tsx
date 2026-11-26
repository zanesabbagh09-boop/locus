import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata = { title: "Privacy" };

// ⚠️ Replace with your real contact email (the one you gave Google as the support email).
const CONTACT_EMAIL = "zanesabbagh09@gmail.com";
const LAST_UPDATED = "November 26, 2026";

const SECTIONS: { heading: string; body: string }[] = [
  {
    heading: "What theorem collects",
    body:
      "When you sign in with Google, theorem receives your name, email address, and profile picture. " +
      "theorem also stores what you create: documents, publications, ideas, and any reports you submit.",
  },
  {
    heading: "What is private and what is public",
    body:
      "Documents in My Library are private: only you can see them. " +
      "Publications and ideas are public: anyone can read them, along with the author name shown on them. " +
      "Reports are seen only by the person who runs theorem.",
  },
  {
    heading: "Without an account",
    body:
      "You can write without signing in. Those documents stay in your own browser and are never sent to theorem's servers.",
  },
  {
    heading: "Where your data is stored",
    body:
      "Account data, documents, publications and ideas are stored with Supabase (database and file storage). " +
      "The website is hosted by Vercel. LaTeX documents are compiled inside your own browser.",
  },
  {
    heading: "What theorem does not do",
    body:
      "theorem has no ads, does not sell or share your data, and does not use tracking or analytics cookies. " +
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
    body: "theorem is not intended for children under 13.",
  },
  {
    heading: "Changes",
    body: "If this policy changes, the date below will change with it.",
  },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#111184] text-white">
      <SiteHeader />

      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 text-xs font-medium tracking-[0.25em] text-white/65">THEOREM / PRIVACY</p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
          Privacy.
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-white/80 md:text-lg">
          What theorem stores about you, and what it never does.
        </p>
      </section>

      <section className="mx-auto max-w-[1500px] px-6 pb-24 lg:px-12">
        {SECTIONS.map((section) => (
          <div
            key={section.heading}
            className="grid gap-4 border-t border-white/40 py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
          >
            <h2 className="text-xs font-medium tracking-[0.15em] text-white/75">
              {section.heading.toUpperCase()}
            </h2>
            <p className="max-w-2xl text-base leading-8 text-white/80">{section.body}</p>
          </div>
        ))}
        <p className="border-t border-white/40 pt-10 text-xs text-white/55">Last updated {LAST_UPDATED}.</p>
      </section>

      <SiteFooter />
    </main>
  );
}