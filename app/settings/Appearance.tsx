"use client";

import FieldColorsSettings from "@/components/FieldColorsSettings";
import { HINT } from "@/components/panelUi";
import { followSystem, setTheme, useChosenTheme, useTheme, type Theme } from "@/lib/useTheme";
import { Section } from "./ui";

// Each theme drawn small, in its own colors (fixed here: a swatch shows its theme whichever one is on).
const THEMES: { key: Theme; name: string; note: string; ink: string; panel: string; paper: string; soft: string; rule: string }[] = [
  { key: "black", name: "night", note: "white on black. the original look.", ink: "#000000", panel: "#121212", paper: "#e6e6e6", soft: "#b3b3b3", rule: "#262626" },
  { key: "white", name: "day", note: "black on white. night, turned over.", ink: "#ffffff", panel: "#ededed", paper: "#000000", soft: "#424242", rule: "#d9d9d9" },
];

export function Appearance() {
  const theme = useTheme();
  const chosen = useChosenTheme(); // a theme chosen here or with the toggle, or (false) the system setting decides
  return (
    <Section id="appearance" cmd="\appearance" note="how locus looks">
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {THEMES.map((t) => {
          const on = theme === t.key;
          return (
            <button key={t.key} type="button" aria-pressed={on} onClick={() => setTheme(t.key)} className={`group flex flex-col border p-3 text-left transition-colors ${on ? "border-accent" : "border-rule hover:border-accent"}`}>
              <span aria-hidden="true" className="flex h-24 gap-3 border px-3 py-2.5" style={{ background: t.ink, borderColor: t.rule }}>
                <span className="flex w-14 shrink-0 flex-col gap-1 border-r pr-2 font-mono text-[8px] leading-none" style={{ borderColor: t.rule, color: t.soft }}>
                  <span style={{ color: t.paper }}>\discover</span>
                  <span>\library</span>
                  <span>\about</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-[17px] leading-none" style={{ color: t.paper }}>
                    A title
                  </span>
                  <span className="h-1 w-full" style={{ background: t.soft, opacity: 0.55 }} />
                  <span className="h-1 w-4/5" style={{ background: t.soft, opacity: 0.55 }} />
                  <span className="mt-auto h-5 w-full border" style={{ background: t.panel, borderColor: t.rule }} />
                </span>
              </span>
              <span className="mt-3 flex items-baseline gap-2 font-mono text-[14px]">
                <span className={on ? "text-paper" : "text-soft"}>{t.name}</span>
                {on && <span className="text-[13px] text-accent">✓ on</span>}
              </span>
              <span className="mt-1 text-[13.5px] leading-5 text-muted">{t.note}</span>
            </button>
          );
        })}
      </div>
      <p className={HINT}>
        {chosen === false ? (
          "% following your system"
        ) : (
          <>
            % saved in this browser{" "}
            {chosen && (
              <button type="button" onClick={followSystem} className="locus-control">
                follow the system instead
              </button>
            )}
          </>
        )}
      </p>
      <div className="mt-6 border-t border-rule pt-5">
        <p className="mb-4 font-mono text-[13px] text-paper">
          \fieldcolors <span className="text-[13px] text-muted">% only you see them</span>
        </p>
        <FieldColorsSettings />
      </div>
    </Section>
  );
}

