import Link from "next/link";
import AuthButton from "@/components/AuthButton";
import ProfileChip from "@/components/ProfileChip";
import LocusMark from "@/components/LocusMark";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell from "@/components/NotificationBell";
import { SidebarRecent } from "@/components/SidebarExtras";
import { FEATURES, type Feature } from "@/lib/features";
// What a page can say it is, so the sidebar can show where you are.
export type NavKey = "discover" | "paper" | "book" | "problems" | "journals" | "lists" | "gazette" | "locus" | "write" | "library" | "templates" | "about" | "settings" | "profile" | "notifications" | "dashboard";

// locus is three things: what's been made (\discover), all of it as one map (\locus), and making it (\write).
// Everything else is a room off one of them, and shows under it while you're there.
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
    ] satisfies Room[] as Room[]).filter((room) => !room.feature || FEATURES[room.feature]),
    also: ["paper"], // reading a paper, a field's page: in \discover, but in none of its rooms
  },
  {
    key: "locus",
    label: "\\locus",
    href: "/locus",
    rooms: [], // one entry: the plant and the garden are two views on its page
  },
  {
    key: "write",
    label: "\\write",
    href: "/library",
    rooms: [
      { key: "library", label: "my documents", href: "/library" },
      { key: "templates", label: "templates", href: "/templates" },
    ],
    also: ["write"],
  },
];

// LaTeX-command nav in typewriter type. The one you're in is full color (and aria-current for screen readers);
// the rest are dim until hovered.
const LINK = "flex items-center font-mono text-xl lowercase transition-colors";

function NavLinks({ active }: { active?: NavKey }) {
  return (
    <>
      <nav className="flex flex-col gap-1">
        {PILLARS.map((pillar) => {
          const on = pillar.key === active || pillar.rooms.some((r) => r.key === active) || !!pillar.also?.includes(active as NavKey);
          return (
            <div key={pillar.key}>
              {/* (\locus isn't fetched ahead: its page carries the whole map, and every page shows this link) */}
              <Link href={pillar.href} prefetch={pillar.key === "locus" ? false : undefined} aria-current={!on ? undefined : pillar.rooms.some((r) => r.key === active) ? undefined : pillar.key === active || pillar.rooms.length === 0 ? "page" : "true"} className={`${LINK} ${on ? "text-paper" : "text-muted hover:text-paper"}`}>
                {pillar.label}
              </Link>
              {on && pillar.rooms.length > 0 && (
                <ul className="mb-2 mt-1 flex flex-col border-l border-rule pl-4">
                  {pillar.rooms.map((room) => {
                    const here = room.key === active;
                    return (
                      <li key={room.key}>
                        <Link href={room.href} aria-current={here ? "page" : undefined} className={`block py-[2.5px] font-mono text-[14.5px] lowercase transition-colors ${here ? "text-accent" : "text-muted hover:text-paper"}`}>
                          {room.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
      {/* \create: the one filled button in the sidebar. It opens a blank document at once. */}
      <Link
        href="/create"
        className="group mt-7 flex items-center justify-between border border-accent bg-accent px-4 py-2.5 font-mono text-lg lowercase text-ink transition-colors hover:bg-transparent hover:text-accent"
      >
        \create
        <span aria-hidden="true" className="text-2xl leading-none transition-transform duration-300 group-hover:rotate-90">
          +
        </span>
      </Link>
      <Link href="/publish" className="mt-2.5 font-mono text-[13px] lowercase text-muted underline-offset-4 transition-colors hover:text-accent hover:underline">
        or share an idea
      </Link>
    </>
  );
}

// Sidebar on big screens, top bar + menu on phones.
// `active` = the page you're on. Leave it out on pages not in the nav.
// The sidebar, top to bottom: the mark, the three things and the rooms of the one you're in, \create, the documents you were last in,
// then the theme, \about, and signing in or out. The notification bell is pinned to the window's top right.
export default function SiteHeader({ active }: { active?: NavKey }) {
  return (
    <>
      <aside data-sidebar className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-rule bg-ink px-7 py-8 lg:flex">
        <Link href="/" className="mb-9 flex items-center gap-3">
          <LocusMark size={36} className="text-accent" />
          <span className="font-serif text-[26px] leading-none text-accent">locus</span>
        </Link>
        <NavLinks active={active} />
        <SidebarRecent />
        <div className="mt-auto flex flex-col gap-3 pt-6">
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link href="/about" aria-current={active === "about" ? "page" : undefined} className={`font-mono text-[14px] lowercase transition-colors ${active === "about" ? "text-paper" : "text-muted hover:text-paper"}`}>
              \about
            </Link>
          </div>
          <ProfileChip active={active} />
          <AuthButton />
        </div>
      </aside>

      {/* the bell: top right on big screens (over the page), in the top bar on phones */}
      <NotificationBell active={active === "notifications"} floating />

      <header className="border-b border-rule lg:hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4">
          <Link href="/">
            <LocusMark size={32} className="text-accent" />
          </Link>
          <NotificationBell active={active === "notifications"} className="ml-auto" />
          <details className="relative">
            <summary className="cursor-pointer list-none font-mono text-lg lowercase text-paper [&::-webkit-details-marker]:hidden">\menu</summary>
            <div className="absolute right-0 z-40 mt-3 flex w-64 flex-col border border-rule bg-ink p-6">
              <NavLinks active={active} />
              <div className="mt-8 flex flex-col gap-3">
                <div className="flex items-center gap-4">
                  <ThemeToggle />
                  <Link href="/about" className="font-mono text-[14px] lowercase text-muted hover:text-paper">
                    \about
                  </Link>
                </div>
                <ProfileChip active={active} />
                <AuthButton />
              </div>
            </div>
          </details>
        </div>
      </header>
    </>
  );
}
