import LegalPage, { A, type LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata = { title: "licenses", description: "What you may do with a paper on locus, and the open work locus is built from." };

// The papers' licenses are the ones \settings offers (LICENSES, lib/settings). The rest is what's in package.json and
// app/fonts, with the license each one ships with: change it here when one is added or dropped.
const UPDATED = "December 26, 2026";
const mail = <A href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</A>;

const SECTIONS: LegalSection[] = [
  {
    id: "papers",
    title: "what you may do with a paper.",
    lead: <p>Its author chooses, and its page says which. If a page names none, ask the author. The choice for new papers is in \settings, under \writing.</p>,
    items: [
      ["CC BY 4.0", <>Share it and change it, for any purpose, with credit to its author. <A href="https://creativecommons.org/licenses/by/4.0/">The license</A>.</>],
      ["CC BY-NC 4.0", <>The same, but not to make money from it. <A href="https://creativecommons.org/licenses/by-nc/4.0/">The license</A>.</>],
      ["all rights reserved", <>Read it, cite it and link to it. For anything more, ask its author.</>],
      ["from arXiv", <>An imported paper keeps the license it has there. Its page names it and links to the original.</>],
    ],
  },
  {
    id: "software",
    title: "the software in locus.",
    lead: <p>locus is built from other people&apos;s open work.</p>,
    items: [
      ["\\siglum", <>The TeX engine that runs in your browser. MIT. It downloads TeX Live&apos;s packages, each under its own license.</>],
      ["\\katex", <>Draws the math on the site&apos;s own pages. MIT.</>],
      ["\\pdfjs", <>Mozilla&apos;s PDF.js, which shows every page of every paper. Apache 2.0.</>],
      ["\\monaco", <>The editor, by Microsoft, with its React wrapper. MIT.</>],
      ["\\react", <>React, and Next.js, which the site is written in. MIT.</>],
      ["\\supabase", <>The library that talks to the database. MIT.</>],
      ["\\others", <>Sentry&apos;s library and xzwasm, both MIT, and idb-keyval, Apache 2.0.</>],
    ],
  },
  {
    id: "type",
    title: "the typefaces.",
    items: [
      ["\\haas", <>Alte Haas Grotesk, by Yann Le Coroller, for the site&apos;s words. Freeware.</>],
      ["\\fira", <>Fira Sans, on cover pages and in papers set in it. SIL Open Font License.</>],
      ["\\plex", <>IBM Plex Mono, for its commands. SIL Open Font License.</>],
      ["\\cmu", <>Computer Modern Unicode, for its name. SIL Open Font License.</>],
      ["\\covers", <>Cormorant Garamond, Playfair Display and League Gothic, on cover pages. SIL Open Font License.</>],
    ],
  },
  {
    id: "ask",
    title: "something missing?",
    lead: <p>If your work is here and isn&apos;t credited, or is credited wrongly, write to {mail}.</p>,
  },
];
const SHORT = [
  <>what you may do with a paper is its author&apos;s choice, and its page says so.</>,
  <>&ldquo;CC BY&rdquo; means share it and change it, with credit.</>,
  <>&ldquo;all rights reserved&rdquo; means read it, cite it, and ask before anything more.</>,
  <>locus itself is built from open software and open typefaces, listed below.</>,
];

export default function LicensesPage() {
  return <LegalPage title="licenses." short={SHORT} updated={UPDATED} sections={SECTIONS} />;
}
