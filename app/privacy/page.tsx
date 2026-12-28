import LegalPage, { A, type LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata = { title: "privacy", description: "What locus keeps about you, why, who else handles it, and how to take it back." };

// Keep this page in step with the code. Every line here should be true of what the site does today: when a
// feature starts keeping something new, or sends it somewhere new, change this page in the same commit.
const UPDATED = "December 26, 2026";
const mail = <A href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</A>;

const SECTIONS: LegalSection[] = [
  {
    id: "keep",
    title: "what we keep, and why.",
    lead: <p>Only what the site needs to work. Each line says what it is, who can see it, and why it&apos;s kept.</p>,
    items: [
      [
        "\\account",
        <>Your email address, when you joined and when you last signed in. Only you and the site see it. It&apos;s how you sign in, and how your work stays yours.</>,
      ],
      [
        "\\signincodes",
        <>When you sign in by email, we send a one-time code to that address. It works once and expires within an hour. We keep the record that you signed in, not the code.</>,
      ],
      [
        "\\google",
        <>If you choose to continue with Google, Google tells us your email address, your name and a link to your Google picture. We use the email to sign you in. Google learns that you signed in to locus. We don&apos;t load your Google picture.</>,
      ],
      [
        "\\yourname",
        <>
          Your work carries a name in public. On a paper it&apos;s the author line you write. On ideas, comments, lists, margin notes, seminars, journals and referee reports it&apos;s the name on your Google account. If you
          signed in by email, it&apos;s the part of your address before the @. Keep that in mind if your address is your name.
        </>,
      ],
      [
        "\\profile",
        <>What you choose to fill in: a name, a picture, a bio, an affiliation, a location, a website, an ORCID iD. All of it is public, on your profile. So are your field colors, though they only change what you see.</>,
      ],
      [
        "\\drafts",
        <>
          Signed out, your drafts stay in this browser and are never sent to us. Signed in, they&apos;re kept in your account so they follow you to other devices. Only you can read them; the database enforces that, not just the site.
          Images you add to a draft are kept privately with it.
        </>,
      ],
      [
        "\\compiling",
        <>
          LaTeX is typeset in your own browser. The TeX engine and LaTeX packages are downloaded from Siglum (packages.siglum.org). Siglum sees your IP address and which packages a document needs. It never sees the document.
        </>,
      ],
      [
        "\\published",
        <>
          Publishing makes a paper public: its LaTeX source, its PDF and earlier versions, its title, abstract, field, cover and images, and the name you publish under. Anyone can read and download them, other sites can embed them,
          and search engines index them. The same goes for ideas, comments, margin notes, seminars, journals, referee reports and estimates on open problems.
        </>,
      ],
      [
        "\\votes",
        <>Private. Others see only the totals. We keep which posts you voted on and which way, so you can change your vote, and so an author&apos;s notifications can say how many upvotes came in, never from whom.</>,
      ],
      ["\\follows", <>Public: anyone can see who follows whom.</>],
      ["\\readlater", <>Private to you.</>],
      [
        "\\settings",
        <>Your settings, the words and accounts you mute and the accounts you block are private to you. Others see only what a setting changes: whether they can comment, whether your upvotes or calendar show.</>,
      ],
      [
        "\\reports",
        <>When you report something, we keep what you reported, your reason if you gave one, and that it was you. Only the people who moderate locus read reports.</>,
      ],
      [
        "\\writing",
        <>While you&apos;re signed in and writing, we note how many minutes you wrote and about how many words. These are public, and count toward the honors on your profile. The words themselves aren&apos;t kept.</>,
      ],
      [
        "\\live",
        <>&ldquo;Reading now&rdquo;, the scriptorium and seminar rooms show who&apos;s there, live. That&apos;s passed along while you&apos;re on the page and never stored.</>,
      ],
      [
        "\\reading",
        <>
          So authors can see how their papers are read, locus counts, for each paper: how often it was on screen in a list, opened, and read to the end (or most of the way), how far down
          readers got, where they came from (Discover, a profile, search, or another site&apos;s name, never the page), PDF downloads, and follows that came from it. Nothing in these counts says who you
          are: no account, no IP address, no browser details, no cookie. A random number kept in your browser tab (not a cookie, gone when the tab closes) lets a tab count a paper once; we store only a
          scrambled form of it joined to the paper, which can&apos;t be traced back. Authors see totals, never single visits. An author&apos;s own visits aren&apos;t counted. To slow down floods, our
          server briefly looks at the address a count came from; that&apos;s held in memory for a minute and never stored.
        </>,
      ],
      [
        "\\notifications",
        <>When you last looked at your notifications, kept on your account so it follows you to other devices. Notifications themselves are worked out from activity on your posts, not stored.</>,
      ],
      [
        "\\gazette",
        <>
          Only if you ask for it: your email address and a private token for your unsubscribe link. Every issue ends with a link to stop. Stopping takes your address off the list at once.
        </>,
      ],
      [
        "\\limits",
        <>To stop floods of spam, we count how often each account publishes, comments, posts ideas, votes, follows and reports in the last hour or day. The counts are tied to your account and deleted as they age.</>,
      ],
      [
        "\\logs",
        <>
          Our hosts (Vercel, and Supabase for the database) keep short-lived logs of requests: an IP address, the browser, what was asked for and when. They&apos;re used to keep the site running and to stop abuse, and they expire
          on their own.
        </>,
      ],
      [
        "\\errors",
        <>
          When something breaks, an error report goes to Sentry: the error, the page, and the kind of browser and system. It doesn&apos;t include your IP address, your cookies or anything you typed.
        </>,
      ],
      [
        "\\browser",
        <>
          This browser keeps your theme, your field colors, the fields you picked, the editor&apos;s layout, which papers you&apos;ve opened, what you kept to read later while signed out, and that you said you&apos;re 13 or older. That stays on your device. The only cookies keep you signed in, plus one that, for ten minutes while you sign in, remembers which page to bring you back to.
        </>,
      ],
    ],
  },
  {
    id: "dont",
    title: "what we don't do.",
    items: [
      ["\\ads", <>None. We don&apos;t sell, rent or trade your data, and we don&apos;t use it to advertise to you anywhere else.</>],
      ["\\analytics", <>No tracking cookies, no outside analytics scripts, no fingerprinting. The reading counts for authors (above) are counted by locus itself and say nothing about who read.</>],
    ],
  },
  {
    id: "others",
    title: "who else handles it.",
    lead: <p>A few services do part of the work. Each sees only what its part needs.</p>,
    items: [
      ["\\supabase", <>The database, file storage and sign-in. Everything in your account is stored with Supabase.</>],
      ["\\vercel", <>Hosts the site and runs its servers. It sees each request.</>],
      ["\\google", <>Only if you sign in with Google (above).</>],
      ["\\resend", <>Delivers our email: sign-in codes and, if you asked for it, the gazette. It sees your address and the email.</>],
      ["\\sentry", <>Receives error reports (above).</>],
      ["\\siglum", <>Supplies the TeX engine and packages your browser downloads to compile (above).</>],
      ["\\arxiv", <>Only when you import a paper from arXiv: our server asks arXiv for it and its license, so arXiv sees our server, not you.</>],
      ["\\crossref", <>With DataCite, a registry of DOIs. Only when you look a source up in \references: our server sends them (and, for a title, arXiv) what you typed in that box, so they see our server, not you.</>],
      ["\\ratelimits", <>Run in our own database, not by an outside service.</>],
    ],
  },
  {
    id: "choices",
    title: "what you can do.",
    items: [
      [
        "\\export",
        <>
          <A href="/settings#data">export</A>, in \settings, downloads a zip of everything you&apos;ve written: every draft, with its images and references, and every paper you&apos;ve published, with its PDF and its details.
        </>,
      ],
      [
        "\\delete",
        <>
          <A href="/settings#danger">delete your account</A>, in \settings, hides your account at once: your page, papers, ideas and comments disappear for everyone, you&apos;re signed out everywhere and can&apos;t sign back in. 14 days
          later the account and everything in it is erased for good: papers with their PDFs and versions, ideas, comments, margin notes, votes, follows, lists, profile and drafts, along with comments others left on your work and replies to yours. Export first. If you change your mind before then, write to {mail}.
          Copies can stay in our hosts&apos; backups for a short time, until those expire.
        </>,
      ],
      ["\\remove", <>You can unpublish a paper or delete an idea, a comment or a draft yourself at any time, without deleting your account.</>],
      ["\\ask", <>To see what we hold about you, or to correct it, write to {mail}. We&apos;ll answer.</>],
    ],
  },
  {
    id: "age",
    title: "age.",
    lead: <p>You must be at least 13 to have an account on locus. If we learn that someone younger has signed up, we&apos;ll delete their account. If you think a child under 13 has an account, tell us at {mail}.</p>,
  },
  {
    id: "changes",
    title: "changes, and who to ask.",
    lead: (
      <p>
        If this page changes, the date at the top changes with it. If the change matters, we&apos;ll say so on the site. Questions about any of this go to {mail}. The rules for using the site are in the{" "}
        <A href="/terms">terms</A>; how to report a copyright problem is on the <A href="/copyright">copyright</A> page.
      </p>
    ),
  },
];

const SHORT = [
  <>we keep what the site needs: your email, your work and your settings. no ads, no trackers, nothing sold.</>,
  <>your drafts are private. signed out, they never leave your browser.</>,
  <>what you publish is public: the paper and its LaTeX, your ideas and comments, and the name on them.</>,
  <>a few services help run locus (hosting, email, error reports). each sees only what its part needs.</>,
  <>
    you can delete a paper, an idea or a draft any time, <A href="/settings#data">download everything</A>, or <A href="/settings#danger">delete your account</A>.
  </>,
  <>to ask what we hold about you, or anything else: {mail}.</>,
];

export default function PrivacyPage() {
  return <LegalPage title="privacy." short={SHORT} updated={UPDATED} sections={SECTIONS} />;
}
