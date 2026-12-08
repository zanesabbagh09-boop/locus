import Link from "next/link";
import AuthButton from "@/components/AuthButton";
import ProfileChip from "@/components/ProfileChip";
import LogoMark from "@/components/LogoMark";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationsLink from "@/components/NotificationsLink";
import { SidebarBloom, SidebarRecent, SidebarTip } from "@/components/SidebarExtras";
type NavKey = "discover" | "locus" | "book" | "problems" | "journals" | "library" | "templates" | "about" | "settings" | "profile" | "notifications";

const NAV_ITEMS: { key: NavKey; label: string; href: string }[] = [
  { key: "discover", label: "\\discover", href: "/" },
  { key: "locus", label: "\\locus", href: "/locus" },
  { key: "book", label: "\\thebook", href: "/book" },
  { key: "problems", label: "\\problems", href: "/problems" },
  { key: "journals", label: "\\journals", href: "/journals" },
  { key: "library", label: "\\library", href: "/library" },
  { key: "templates", label: "\\templates", href: "/templates" },
  { key: "about", label: "\\about", href: "/about" },
];

// LaTeX-command nav in typewriter type (\discover, \library…). The page you're on is full color with a dot; the rest are dim until hovered.
const LINK = "flex items-center gap-2 font-mono text-xl lowercase transition-colors";

function NavLinks({ active }: { active?: NavKey }) {
  return (
    <>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const on = item.key === active;
          return (
            <Link key={item.key} href={item.href} aria-current={on ? "page" : undefined} className={`${LINK} ${on ? "text-paper" : "text-faint hover:text-paper"}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full bg-paper ${on ? "" : "invisible"}`} />
              {item.label}
            </Link>
          );
        })}
        <NotificationsLink active={active === "notifications"} className={LINK} />
      </nav>
      {/* \create: the one filled button in the sidebar. It opens a blank document at once. */}
      <Link
        href="/create"
        className="group mt-7 flex items-center justify-between border border-accent bg-accent px-4 py-2.5 font-mono text-lg lowercase text-ink shadow-[0_0_24px_-6px_var(--color-accent)] transition-colors hover:bg-transparent hover:text-accent"
      >
        \create
        <span aria-hidden="true" className="text-2xl leading-none transition-transform duration-300 group-hover:rotate-90">
          +
        </span>
      </Link>
      <Link href="/publish" className="mt-2.5 font-mono text-[13px] lowercase text-faint underline-offset-4 transition-colors hover:text-accent hover:underline">
        or share an idea →
      </Link>
    </>
  );
}

// Sidebar on big screens, top bar + menu on phones.
// `active` = the page you're on. Leave it out on pages not in the nav.
// The sidebar, top to bottom: the mark, the nav, \create, the documents you were last in, the flower
// (when the window is tall enough), something locus can do that you may not know, then the theme, you,
// and signing in or out.
export default function SiteHeader({ active }: { active?: NavKey }) {
  return (
    <>
      <aside data-sidebar className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-rule bg-ink px-7 py-8 lg:flex">
        <Link href="/" className="mb-9 flex items-center gap-3">
          <LogoMark size={40} className="text-accent" />
          <span className="font-serif text-[26px] leading-none text-accent">locus</span>
        </Link>
        <NavLinks active={active} />
        <SidebarRecent />
        <SidebarBloom />
        <SidebarTip />
        <div className="mt-auto flex flex-col gap-3 pt-6">
          <ThemeToggle />
          <ProfileChip active={active} />
          <AuthButton />
        </div>
      </aside>

      <header className="border-b border-rule lg:hidden">
        <div className="flex items-center justify-between px-6 py-4">
          <Link href="/">
            <LogoMark size={32} className="text-accent" />
          </Link>
          <details className="relative">
            <summary className="cursor-pointer list-none font-mono text-lg lowercase text-paper [&::-webkit-details-marker]:hidden">\menu</summary>
            <div className="absolute right-0 z-40 mt-3 flex w-64 flex-col border border-rule bg-ink p-6">
              <NavLinks active={active} />
              <div className="mt-8 flex flex-col gap-3">
                <ThemeToggle />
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
