import LegalPage, { A, type LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata = { title: "terms", description: "The rules for using locus: what's yours, what you let locus do with it, and what isn't allowed." };

const UPDATED = "December 11, 2026";
const mail = <A href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</A>;

const SECTIONS: LegalSection[] = [
  {
    id: "yours",
    title: "your work stays yours.",
    items: [
      ["\\ownership", <>You keep every right you have in what you write and publish on locus: drafts, papers, ideas, comments, notes, lists, everything. locus doesn&apos;t own it.</>],
      [
        "\\license",
        <>
          When you publish something, you give locus permission to store it, show it, and pass it on to readers. This covers the paper&apos;s page, its PDF and source, cards, embeds on other sites, feeds, search results and the
          gazette, and making the copies and formats those need. It also covers showing it to promote locus. The permission is worldwide and free. It isn&apos;t exclusive, so you can publish your work anywhere else too.
        </>,
      ],
      [
        "\\ending",
        <>
          The permission ends when you unpublish or delete something, or delete your account. Copies already in our hosts&apos; backups expire on their own. We can&apos;t recall what readers already downloaded, or what
          other sites already copied.
        </>,
      ],
      ["\\drafts", <>Drafts are private. We store them for you and use them for nothing else.</>],
      [
        "\\promise",
        <>
          By publishing, you promise that you have the right to. That means the work is yours, or you have permission, or its license allows it. Anything you include from others must be credited as its license requires. A paper
          imported from arXiv keeps its own license, which its page shows.
        </>,
      ],
    ],
  },
  {
    id: "not-allowed",
    title: "what isn't allowed.",
    lead: <p>Don&apos;t post, or use locus to do, any of these:</p>,
    items: [
      ["\\illegal", <>Anything that breaks the law where you are or where we are.</>],
      ["\\infringing", <>Work you don&apos;t have the right to share, or someone else&apos;s work passed off as yours. See <A href="/copyright">copyright</A> to report it.</>],
      ["\\misconduct", <>Results or data you know are made up, presented as genuine.</>],
      ["\\harassment", <>Threats, harassment, or attacks on people for who they are, and encouraging others to do the same.</>],
      ["\\private", <>Someone else&apos;s private information (their address, phone, documents) without their permission.</>],
      ["\\minors", <>Any sexual content involving minors, ever. We report it to the authorities.</>],
      ["\\explicit", <>Sexually explicit material, or graphic violence for its own sake.</>],
      ["\\impersonation", <>Pretending to be another person or organization.</>],
      ["\\spam", <>Spam, scams, ads, and links to malware.</>],
      ["\\gaming", <>Faking votes, follows or attention: extra accounts, bots, trading votes.</>],
      ["\\abuse", <>Trying to break in, get around the limits or security, overload the site, or scrape it hard enough to slow it for others.</>],
    ],
  },
  {
    id: "removal",
    title: "what we can do.",
    items: [
      ["\\remove", <>We can take down anything that breaks these terms or the law, or that we&apos;re legally asked to remove.</>],
      ["\\accounts", <>We can limit, suspend or delete an account that breaks these terms, especially for serious or repeated breaches.</>],
      ["\\telling", <>When we take something of yours down, we&apos;ll tell you why, unless the law or safety stops us. If you think we got it wrong, write to {mail}.</>],
      ["\\changes", <>We can change or stop parts of locus.</>],
    ],
  },
  {
    id: "you",
    title: "your account.",
    items: [
      ["\\age", <>You must be at least 13 to use locus. If you&apos;re under 18, a parent or guardian should agree to these terms with you.</>],
      ["\\one", <>An account is for one person. Keep access to your email (and Google account, if you use it) safe: whoever controls it controls your locus account.</>],
      ["\\leaving", <>You can leave whenever you like: export your work, then delete your account, both in <A href="/settings#account">\settings</A>.</>],
    ],
  },
  {
    id: "warranty",
    title: "no warranty.",
    items: [
      [
        "\\asis",
        <>locus is offered as it is, as available. We work to keep it running and your work safe, but we don&apos;t promise that it will always be up, error-free, or that nothing will ever be lost. Keep your own copies.</>,
      ],
      [
        "\\liability",
        <>As far as the law allows, locus isn&apos;t liable for indirect or consequential losses, or for lost data, work or profits, from using or not being able to use the site. Nothing here limits rights the law says can&apos;t be limited.</>,
      ],
      ["\\content", <>What people publish is theirs, not ours. We don&apos;t check it for correctness, and its being on locus isn&apos;t an endorsement.</>],
    ],
  },
  {
    id: "rest",
    title: "the rest.",
    items: [
      ["\\privacy", <>How we handle your information is on the <A href="/privacy">privacy</A> page.</>],
      ["\\updates", <>If these terms change, the date at the top changes, and we&apos;ll say so on the site when it matters. Using locus after a change means you accept it.</>],
      ["\\contact", <>Questions about any of this: {mail}.</>],
    ],
  },
];

const SHORT = [
  <>what you write is yours. publishing it lets locus show it and pass it on to readers, until you take it down.</>,
  <>publish only what you have the right to, and credit what comes from others.</>,
  <>no harassment, spam, made-up results, stolen work or faked votes. we can take those down, and we&apos;ll tell you why.</>,
  <>you have to be 13 or older.</>,
  <>
    leave whenever you like: <A href="/settings#data">download your work</A>, then <A href="/settings#danger">delete your account</A>.
  </>,
  <>we do our best, but there are no guarantees: keep your own copies. questions go to {mail}.</>,
];

export default function TermsPage() {
  return <LegalPage title="terms." short={SHORT} updated={UPDATED} sections={SECTIONS} />;
}
