"use client";

// A list's kinds as words in their own colors, the chosen one over a thick line of it. `big`: each under its count, the
// count huge (notifications). Otherwise the count is small beside it (\later).
export default function ColorTabs({ label, items, chosen, onPick, big = false }: { label: string; items: { key: string; name: string; color: string; count: string }[]; chosen: string; onPick: (key: string) => void; big?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`mt-8 flex flex-wrap gap-y-2 ${big ? "gap-x-8 sm:gap-x-12" : "gap-x-[1.15rem]"}`}>
      {items.map(({ key, name, color, count }) => {
        const on = chosen === key;
        return (
          <button key={key} type="button" aria-pressed={on} onClick={() => onPick(key)} className={`min-h-11 border-b-4 text-left transition-colors ${on ? "border-current" : "border-transparent hover:border-rule-strong"}`} style={{ color }}>
            {big ? (
              <>
                <span className="block text-[56px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[80px]">{count}</span>
                <span className="block pb-2 pt-1 text-[17px]">{name}</span>
              </>
            ) : (
              <span className="text-[18px] font-bold">
                {name} <span className="ml-0.5 font-normal tabular-nums">{count}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
