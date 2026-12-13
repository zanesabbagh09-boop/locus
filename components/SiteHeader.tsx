import Link from "next/link";
import BarShell from "@/components/BarShell";
import BarAccount from "@/components/BarAccount";
import LocusMark from "@/components/LocusMark";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell from "@/components/NotificationBell";
import { RecentDrafts } from "@/components/SidebarExtras";
import { FEATURES, type Feature } from "@/lib/features";
// What a page can say it is, so the bar can show where you are.
export type NavKey = "discover" | "paper" | "book" | "problems" | "journals" | "lists" | "gazette" | "locus" | "write" | "library" | "templates" | "about" | "settings" | "profile" | "notifications" | "dashboard";

// locus is three things: what's been made (\discover), all of it as one map (\locus), and making it (\write).
// Everything else is a room off one of them, and opens under it.
type Room = { key: NavKey; label: string; href: string; feature?: Feature }; // feature: shown only while it's on (lib/features.ts)
const PILLARS: { key: "discover" | "locus" | "write"; label: string; href: string; rooms: Room[]; also?: NavKey[] }[] = [
  {
    key: "discover",
    label: "\\discover",
    href: "/",
    rooms: ([
      { key: "discover", label: "the feed", href: "/" },
      { key: "book", label: "the book", href: "/book" },
      { key: "problems", label: "problems", href: "/problems", feature: "problems" },
      { key: "journals", label: "journals", href: "/journals", feature: "journals" },
      { key: "lists", label: "reading lists", href: "/lists" },
      { key: "gazette", label: "the gazette", href: "/gazette", feature: "gazette" },
      { key: "about", label: "about locus", href: "/about" },
    ] satisfies Room[] as Room[]).filter((room) => !room.feature || FEATURES[room.feature]),
    also: ["paper"], // reading a paper, a field's page: in \discover, but in none of its rooms
  },
  {
    key: "locus",
    label: "\\locus",
    href: "/locus",
    rooms: [
      { key: "locus", label: "the garden", href: "/locus" },
      { key: "locus", label: "my locus", href: "/locus?view=mine" },
    ],
  },
  {
    key: "write",
    label: "\\write",
    href: "/library",
    rooms: [
      { key: "library", label: "my documents", href: "/library" },
      { key: "templates", label: "templates", href: "/templates" },
      { key: "paper", label: "share an idea", href: "/publish" },
    ],
    also: ["write"],
  },
];
const inPillar = (pillar: (typeof PILLARS)[number], active?: NavKey) => pillar.key === active || pillar.rooms.some((r) => r.key === active && r.key !== "paper") || !!pillar.also?.includes(active as NavKey);

// A pillar's rooms as menu rows. (The two views of \locus share a page, so neither is marked as the one you're on.)
function Rooms({ pillar, active }: { pillar: (typeof PILLARS)[number]; active?: NavKey }) {
  return (
    <>
      {pillar.rooms.map((room) => (
        <Link key={room.href} href={room.href} prefetch={pillar.key === "locus" ? false : undefined} aria-current={room.key === active && pillar.key !== "locus" && room.key !== "paper" ? "page" : undefined} className="locus-drop-row">
          {room.label}
        </Link>
      ))}
      {pillar.key === "write" && <RecentDrafts />}
    </>
  );
}

// The top bar, on every page but the editor. Nearly invisible: the rose and "locus" on the left (after 80px of
// scroll, just the rose); on the right \discover \locus \write as small text links, each opening its rooms (the
// drafts you were last in are under \write), \create as the one outlined button, the bell and the theme as solid
// squares, then you. On a narrow screen the links fold into \menu.
// `active` = the page you're on. `over`: the page's own first section sits under the bar (a full-bleed hero);
// otherwise the bar's height is kept clear above the page.
const SKIP = [{ href: "#content", label: "skip to the content" }];

// skips: the page's skip links, the first stops of the Tab key (by default one, to where the page's own content starts)
export default function SiteHeader({ active, over = false, skips = SKIP }: { active?: NavKey; over?: boolean; skips?: { href: string; label: string }[] }) {
  return (
    <>
      <div className="locus-skip">
        {skips.map((skip) => (
          <a key={skip.href} href={skip.href} className="locus-control locus-primary">
            {skip.label}
          </a>
        ))}
      </div>
      <BarShell>
        <Link href="/" aria-label="locus: home" className="flex h-10 items-center gap-2 text-paper">
          <LocusMark size={30} />
          <span className="locus-wordmark">locus</span>
        </Link>

        <nav aria-label="Site" className="hidden items-center lg:flex">
          {PILLARS.map((pillar) => {
            const on = inPillar(pillar, active);
            return (
              <div key={pillar.key} className="locus-menu">
                {/* (\locus isn't fetched ahead: its page carries the whole map, and every page shows this link) */}
                <Link href={pillar.href} prefetch={pillar.key === "locus" ? false : undefined} aria-current={on ? (pillar.key === active ? "page" : "true") : undefined} aria-haspopup="true" className="locus-bar-link">
                  {pillar.label}
                </Link>
                <div className="locus-drop">
                  <Rooms pillar={pillar} active={active} />
                </div>
              </div>
            );
          })}
          <Link href="/create" className="locus-control ml-3">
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
            <summary className="locus-control list-none [&::-webkit-details-marker]:hidden">\menu</summary>
            <div className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-var(--bar-h))] overflow-y-auto border-y border-rule-strong bg-ink pb-4">
              {PILLARS.map((pillar) => (
                <div key={pillar.key} className="border-b border-rule py-2">
                  <p className="locus-eyebrow locus-drop-label">{pillar.label}</p>
                  <Rooms pillar={pillar} active={active} />
                </div>
              ))}
              <div className="py-2">
                <Link href="/create" className="locus-drop-row text-paper">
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
