import LegalPage, { A, type LegalSection } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata = { title: "copyright", description: "How to report work on locus that infringes your copyright, what happens next, and how to answer a report." };

const UPDATED = "December 11, 2026";

// The designated agent under the DMCA (17 U.S.C. § 512(c)(2)): register one with the U.S. Copyright Office
// (dmca.copyright.gov) and fill these in. Until then the page says the agent is being registered, and notices go
// to the contact address.
const AGENT = null as { name: string; address: string; email: string } | null; // TODO(owner): the registered DMCA agent

const to = AGENT?.email ?? CONTACT_EMAIL;
const mail = <A href={`mailto:${to}?subject=${encodeURIComponent("Copyright notice")}`}>{to}</A>;

const SECTIONS: LegalSection[] = [
  {
    id: "notice",
    title: "sending a takedown notice.",
    lead: (
      <p>
        If something on locus uses your work without permission, email {mail} with &ldquo;Copyright notice&rdquo; in the subject. To act on it we need each of the following. (This is what the U.S. Digital Millennium Copyright Act
        asks for.)
      </p>
    ),
    items: [
      ["\\work", <>The work you say is being infringed. A link or a citation is best.</>],
      ["\\where", <>Where it is on locus: the link to each paper, idea or comment.</>],
      ["\\you", <>Your name, postal address, phone number and email.</>],
      ["\\goodfaith", <>A statement that you believe in good faith that this use isn&apos;t authorized by you, your agent or the law.</>],
      ["\\accurate", <>A statement that the notice is accurate, and, under penalty of perjury, that you own the right or may act for its owner.</>],
      ["\\signature", <>Your signature. Typing your full name counts.</>],
    ],
  },
  {
    id: "next",
    title: "what we do.",
    items: [
      ["\\review", <>We read every notice. If it&apos;s complete, we take the work down or block access to it, usually within a few days.</>],
      ["\\tell", <>We tell the person who posted it, with a copy of the notice (your contact details included, as the law expects, so they can reply).</>],
      ["\\incomplete", <>If something&apos;s missing, we write back to say what.</>],
      ["\\fairuse", <>Quoting and citing with credit is how research works. Before sending a notice, consider whether the use is fair use or within the work&apos;s license.</>],
      ["\\falseclaims", <>Knowingly claiming that something infringes when it doesn&apos;t can make you liable for the damage it causes.</>],
    ],
  },
  {
    id: "counter",
    title: "if your work was taken down.",
    lead: <p>If you think it was taken down by mistake, or you had the right to post it, send a counter-notice to {mail} with:</p>,
    items: [
      ["\\what", <>What was taken down, and where it was.</>],
      ["\\statement", <>A statement, under penalty of perjury, that you believe in good faith it was removed by mistake or misidentification.</>],
      ["\\you", <>Your name, address and phone number, and a statement that you consent to the jurisdiction of the federal court where you live (or, outside the U.S., where locus is), and will accept service from the person who sent the notice.</>],
      ["\\signature", <>Your signature. Typing your full name counts.</>],
      ["\\then", <>We send it to the person who sent the notice. Unless they tell us within 10 to 14 business days that they&apos;ve gone to court, we can put the work back.</>],
    ],
  },
  {
    id: "repeat",
    title: "repeat infringers.",
    lead: (
      <p>
        We close the accounts of people who infringe again and again. An account with three valid notices against it, not successfully countered, is closed, and sooner if the infringement is plain and deliberate. Someone whose
        account was closed for this may not open another.
      </p>
    ),
  },
  {
    id: "agent",
    title: "our designated agent.",
    lead: AGENT ? (
      <p>
        {AGENT.name}, {AGENT.address}, {mail}.
      </p>
    ) : (
      <p>Our agent for copyright notices is being registered with the U.S. Copyright Office. Until it&apos;s listed here, send notices to {mail}.</p>
    ),
  },
  {
    id: "elsewhere",
    title: "arxiv, and other licenses.",
    lead: (
      <p>
        Papers imported from arXiv come in only when their license allows it, and each one shows that license and links to the original. If an imported paper is yours and you didn&apos;t put it here, a notice as above works for it
        too. The rules for everyone posting are in the <A href="/terms">terms</A>.
      </p>
    ),
  },
];

const SHORT = [
  <>is something here yours, and shared without your permission? write to {mail} with a link to it.</>,
  <>when a notice has everything it needs, we take the work down, usually within a few days, and tell whoever posted it.</>,
  <>if it was your work that came down by mistake, you can answer, and it can go back up.</>,
  <>an account with three valid notices against it is closed.</>,
  <>quoting with credit is usually fine, and a notice you know is false can cost you.</>,
];

export default function CopyrightPage() {
  return <LegalPage title="copyright." short={SHORT} updated={UPDATED} sections={SECTIONS} />;
}
