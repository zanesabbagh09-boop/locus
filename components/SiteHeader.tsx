import type { CSSProperties } from "react";
import Wordmark from "@/components/Wordmark";
import Link from "next/link";
import BarShell from "@/components/BarShell";
import BarSearch, { type Asked } from "@/components/BarSearch";
import BarAccount from "@/components/BarAccount";
import LocusMark from "@/components/LocusMark";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell from "@/components/NotificationBell";
import { RecentDrafts } from "@/components/SidebarExtras";
import { FEATURES, type Feature } from "@/lib/features";
// What a page can say it is, so the bar can show where you are.
export type NavKey = "discover" | "later" | "paper" | "problems" | "journals" | "gazette" | "write" | "library" | "templates" | "about" | "settings" | "profile" | "notifications" | "dashboard";

// locus is two things: what's been made (\discover), and making it (\write). Everything else is a room off one of
// them, and opens under it; but for \later, what you kept from the first, which has its own place between them.
type Room = { key: NavKey; label: string; href: string; feature?: Feature }; // feature: shown only while it's on (lib/features.ts)
// Each link in the bar has its own of locus's colors (globals.css, .locus-bar-link).
const tone = (field: string) => ({ "--tone": `var(--field-${field})` }) as CSSProperties;
const TONES = { discover: tone("mathematics"), later: tone("psychology"), write: tone("biology"), about: tone("economics") };
const PILLARS: { key: "discover" | "write"; label: string; href: string; rooms: Room[]; also?: NavKey[] }[] = [
  {
    key: "discover",
    label: "\\discover",
    href: "/",
    rooms: ([
      { key: "discover", label: "the feed", href: "/" },
      { key: "problems", label: "problems", href: "/problems", feature: "problems" },
      { key: "journals", label: "journals", href: "/journals", feature: "journals" },
      { key: "gazette", label: "the gazette", href: "/gazette", feature: "gazette" },
      { key: "about", label: "about locus", href: "/about" },
    ] satisfies Room[] as Room[]).filter((room) => !room.feature || FEATURES[room.feature]),
    also: ["paper"], // reading a paper, a field's page: in \discover, but in none of its rooms
  },
  {
    key: "write",
    label: "\\write",
    href: "/library",
    rooms: [
      { key: "library", label: "my documents", href: "/library" },
      { key: "templates", label: "templates", href: "/templates" },
      { key: "paper", label: "share an idea", href: "/publish#idea" },
    ],
    also: ["write"],
  },
];
const inPillar = (pillar: (typeof PILLARS)[number], active?: NavKey) => pillar.key === active || pillar.rooms.some((r) => r.key === active && r.key !== "paper" && r.key !== "about") || !!pillar.also?.includes(active as NavKey);

// A pillar's rooms as menu rows.
function Rooms({ pillar, active }: { pillar: (typeof PILLARS)[number]; active?: NavKey }) {
  return (
    <>
      {pillar.rooms.map((room) => (
        <Link key={room.href} href={room.href} aria-current={room.key === active && room.key !== "paper" ? "page" : undefined} className="locus-drop-row">
          {room.label}
        </Link>
      ))}
      {pillar.key === "write" && <RecentDrafts />}
    </>
  );
}

const Later = ({ active, className }: { active?: NavKey; className: string }) => (
  <Link href="/later" aria-current={active === "later" ? "page" : undefined} style={TONES.later} className={className}>
    \later
  </Link>
);

// The top bar, on every page but the editor. Nearly invisible: the rose and "locus" on the left (after 80px of
// scroll, just the rose); then \search{…}, on every page; on the right \discover, \later and \write as bold links, each in its own color, a thick line under the one you're in, the first and last opening their rooms (the
// drafts you were last in are under \write), \create as the solid button, the bell and the theme as solid
// squares, then you. On a narrow screen the links fold into \menu.
// `active` = the page you're on. `over`: the page's own first section sits under the bar (a full-bleed hero);
// otherwise the bar's height is kept clear above the page.
const SKIP = [{ href: "#content", label: "skip to the content" }];

// asked: on /search, the words being looked for (components/BarSearch.tsx)
// skips: the page's skip links, the first stops of the Tab key (by default one, to where the page's own content starts)
export default function SiteHeader({ active, over = false, skips = SKIP, asked }: { active?: NavKey; over?: boolean; skips?: { href: string; label: string }[]; asked?: Asked }) {
  return (
    <>
      <div className="locus-skip">
        {skips.map((skip) => (
          <a key={skip.href} href={skip.href} className="locus-control locus-primary">
            {skip.label}
          </a>
        ))}
      </div>
      <BarShell solid={!over}>
        <Link href="/" aria-label="locus: home" className="flex h-10 items-center gap-2 pointer-coarse:h-11 text-accent">
          <LocusMark size={30} />
          <Wordmark />
        </Link>

        <BarSearch asked={asked} />

        <nav aria-label="Site" className="hidden items-center lg:flex">
          {PILLARS.map((pillar) => {
            const on = inPillar(pillar, active);
            return (
              <div key={pillar.key} className="locus-menu">
                <Link href={pillar.href} aria-current={on ? (pillar.key === active ? "page" : "true") : undefined} aria-haspopup="true" style={TONES[pillar.key]} className="locus-bar-link">
                  {pillar.label}
                </Link>
                <div className="locus-drop">
                  <Rooms pillar={pillar} active={active} />
                </div>
              </div>
            );
          }).toSpliced(1, 0, <Later key="later" active={active} className="locus-bar-link" />)}
          {/* (once you're in, it's under \discover) */}
          <Link href="/about" aria-current={active === "about" ? "page" : undefined} style={TONES.about} className="locus-bar-link locus-if-out">
            \about
          </Link>
          <Link href="/create" className="locus-control locus-primary font-mono ml-3 text-[16px]!">
            \create
          </Link>
          <NotificationBell active={active === "notifications"} className="ml-2" />
          <span className="ml-2 inline-flex">
            <ThemeToggle />
          </span>
          <BarAccount active={active} />
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          <NotificationBell active={active === "notifications"} />
          <details className="group/menu">
            <summary className="locus-control locus-primary font-mono text-[16px]! list-none [&::-webkit-details-marker]:hidden">\menu</summary>
            <div className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-var(--bar-h))] overflow-y-auto border-y border-rule-strong bg-ink pb-4">
              {PILLARS.map((pillar) => (
                <div key={pillar.key} className="border-b border-rule py-2">
                  <p style={TONES[pillar.key]} className="locus-drop-label locus-drop-tone">{pillar.label}</p>
                  <Rooms pillar={pillar} active={active} />
                  {pillar.key === "discover" && <Later active={active} className="locus-drop-row locus-drop-tone" />}
                </div>
              ))}
              <div className="py-2">
                <Link href="/create" className="locus-drop-row locus-drop-tone">
                  \create
                </Link>
                <BarAccount active={active} flat />
              </div>
              <div className="px-4 pt-2">
                <ThemeToggle />
              </div>
            </div>
          </details>
        </div>
      </BarShell>
      {!over && <div aria-hidden="true" className="h-[var(--bar-h)] shrink-0" />}
      <span id="content" tabIndex={-1} className="outline-none" />
    </>
  );
}
