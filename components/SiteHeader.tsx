import Link from "next/link";
import AuthButton from "@/components/AuthButton";
import ProfileChip from "@/components/ProfileChip";
import LogoMark from "@/components/LogoMark";
import ThemeToggle from "@/components/ThemeToggle";
type NavKey = "discover" | "library" | "about" | "settings" | "profile";

const NAV_ITEMS: { key: NavKey; label: string; href: string }[] = [
  { key: "discover", label: "discover", href: "/" },
  { key: "library", label: "library", href: "/library" },
  { key: "about", label: "about", href: "/about" },
];

// Plain bold words, no boxes. The page you're on is white with a dot; the rest are dim until hovered.
const LINK = "flex items-center gap-2 text-2xl font-bold lowercase tracking-[-0.03em] transition-colors";

function NavLinks({ active }: { active?: NavKey }) {
  return (
    <>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const on = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={on ? "page" : undefined}
              className={`${LINK} ${on ? "text-paper" : "text-paper/40 hover:text-paper"}`}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full bg-paper ${on ? "" : "invisible"}`} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <Link href="/create" className="mt-8 text-lg font-bold lowercase tracking-[-0.02em] text-accent underline-offset-4 hover:underline">
        + create
      </Link>
    </>
  );
}

// Sidebar on big screens, top bar + menu on phones.
// `active` = the page you're on. Leave it out on pages not in the nav.
export default function SiteHeader({ active }: { active?: NavKey }) {
  return (
    <>
      <aside
        data-sidebar
        className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-paper/10 bg-ink px-7 py-8 lg:flex"
      >
        <Link href="/" className="mb-12">
          <LogoMark size={40} className="text-accent" />
        </Link>
        <NavLinks active={active} />
        <div className="mt-auto flex flex-col gap-3">
                    <ThemeToggle />
          <ProfileChip active={active} />
          <AuthButton />
        </div>
      </aside>

      <header className="border-b border-paper/10 lg:hidden">
        <div className="flex items-center justify-between px-6 py-4">
          <Link href="/">
            <LogoMark size={32} className="text-accent" />
          </Link>
          <details className="relative">
            <summary className="cursor-pointer list-none text-lg font-bold lowercase tracking-[-0.02em] text-paper [&::-webkit-details-marker]:hidden">
              menu
            </summary>
            <div className="absolute right-0 z-40 mt-3 flex w-64 flex-col border border-paper/15 bg-ink p-6">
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
