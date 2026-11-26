import Link from "next/link";
import AuthButton from "@/components/AuthButton";
import { Rubik_Glitch } from "next/font/google";

const rubikGlitch = Rubik_Glitch({ weight: "400", subsets: ["latin"] });

type NavKey = "discover" | "library" | "about";

const NAV_ITEMS: { key: NavKey; label: string; href: string }[] = [
  { key: "discover", label: "DISCOVER", href: "/" },
  { key: "library", label: "MY LIBRARY", href: "/library" },
  { key: "about", label: "ABOUT", href: "/about" },
];

// Same classes as the original homepage header.
const ACTIVE =
  "border border-white bg-white px-5 py-3 text-xs text-[#111184] transition-colors hover:bg-transparent hover:text-white";
const INACTIVE =
  "border border-white px-5 py-3 text-xs text-white transition-colors hover:bg-white hover:text-[#111184]";
const PRIMARY =
  "border border-white bg-white px-5 py-3 text-xs font-semibold text-[#111184] transition-colors hover:bg-transparent hover:text-white";

// `active` = which nav button is filled (the page you're on). Leave it out on pages not in the nav.
export default function SiteHeader({ active }: { active?: NavKey }) {
  return (
    <header className="border-b border-white">
      <div className="mx-auto flex max-w-[1500px] items-center justify-between px-6 py-5 lg:px-12">
        <Link href="/" className={`${rubikGlitch.className} text-3xl font-normal tracking-wide`}>
          theorem
        </Link>

        <nav className="flex items-center gap-2">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={item.key === active ? ACTIVE : INACTIVE}
            >
              {item.label}
            </Link>
          ))}

          <AuthButton />

          <Link href="/create" className={PRIMARY}>
            CREATE →
          </Link>
        </nav>
      </div>
    </header>
  );
}