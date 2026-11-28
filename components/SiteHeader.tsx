import Link from "next/link";
import type { ReactNode } from "react";
import AuthButton from "@/components/AuthButton";
import ProfileChip from "@/components/ProfileChip";
import LogoMark from "@/components/LogoMark";
import { ACTIVE, INACTIVE, ITEM, PRIMARY, Icon } from "@/components/navStyles";

type NavKey = "discover" | "library" | "about" | "settings" | "profile";

const NAV_ITEMS: { key: NavKey; label: string; href: string; icon: ReactNode }[] = [
  {
    key: "discover",
    label: "DISCOVER",
    href: "/",
    icon: <Icon><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></Icon>,
  },
  {
    key: "library",
    label: "MY LIBRARY",
    href: "/library",
    icon: <Icon><path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.6l3.8-1 2 15.8-3.8 1z" /></Icon>,
  },
  {
    key: "about",
    label: "ABOUT",
    href: "/about",
    icon: <Icon><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v1.5" /></Icon>,
  },
];

function NavLinks({ active }: { active?: NavKey }) {
  return (
    <>
      <nav className="flex flex-col gap-2">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={item.key === active ? "page" : undefined}
            className={`${ITEM} ${item.key === active ? ACTIVE : INACTIVE}`}
          >
            {item.icon}
            {item.label}
          </Link>
        ))}
      </nav>
      <Link href="/create" className={`${ITEM} ${PRIMARY} mt-6`}>
        <Icon><path d="M12 5v14M5 12h14" /></Icon>
        CREATE →
      </Link>
    </>
  );
}

// Sidebar on big screens, top bar + MENU on phones.
// `active` = which button is filled (the page you're on). Leave it out on pages not in the nav.
export default function SiteHeader({ active }: { active?: NavKey }) {
  return (
    <>
      <aside
        data-sidebar
        className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-accent/40 bg-ink px-5 py-8 lg:flex"
      >
        <Link href="/" className="mb-10 px-1">
          <LogoMark size={44} className="text-accent" />
        </Link>
        <NavLinks active={active} />
        <div className="mt-auto flex flex-col gap-4">
          <ProfileChip active={active} />
          <AuthButton />
        </div>
      </aside>

      <header className="border-b border-accent/40 lg:hidden">
        <div className="flex items-center justify-between px-6 py-4">
          <Link href="/">
            <LogoMark size={34} className="text-accent" />
          </Link>
          <details className="relative">
            <summary className={`${ITEM} ${INACTIVE} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
              MENU
            </summary>
            <div className="absolute right-0 z-40 mt-2 flex w-64 flex-col border border-accent/40 bg-ink p-4">
              <NavLinks active={active} />
              <div className="mt-6 flex flex-col gap-4">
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
