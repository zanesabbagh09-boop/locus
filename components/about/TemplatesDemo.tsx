"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

// The templates, to leaf through: press one and its page comes up, press the button and it's yours to write in. It
// leafs by itself while it's on screen, until one is pressed. (The templates themselves are only fetched to start one.)
type Listed = { id: string; name: string; landscape?: boolean };
const TURN = 2200;

export default function TemplatesDemo({ list }: { list: Listed[] }) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [mine, setMine] = useState(false);
  const [starting, setStarting] = useState<"no" | "yes" | "failed">("no");
  const now = list[at];
  useEffect(() => {
    const el = root.current;
    if (!el || mine || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const seen = new IntersectionObserver(
      ([e]) => {
        window.clearInterval(timer);
        if (e.isIntersecting) timer = window.setInterval(() => setAt((i) => (i + 1) % list.length), TURN);
      },
      { threshold: 0.4 },
    );
    seen.observe(el);
    return () => {
      window.clearInterval(timer);
      seen.disconnect();
    };
  }, [mine, list.length]);

  async function start() {
    setMine(true);
    setStarting("yes");
    try {
      const [{ TEMPLATES, documentFromTemplate }, { documentStore }] = await Promise.all([import("@/lib/templates"), import("@/lib/documents")]);
      const doc = documentFromTemplate(TEMPLATES.find((t) => t.id === now.id) ?? TEMPLATES[0]);
      await documentStore.save(doc);
      router.push(`/documents/${doc.id}`);
    } catch {
      setStarting("failed");
    }
  }

  return (
    <div ref={root} className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div>
        <ul className="flex flex-wrap gap-x-6 lg:block">
          {list.map((t, i) => (
            <li key={t.id}>
              <button
                type="button"
                aria-pressed={i === at}
                onClick={() => {
                  setMine(true);
                  setAt(i);
                }}
                className={`min-h-11 text-left text-[20px] font-bold leading-tight tracking-[-0.02em] underline-offset-[6px] transition-colors hover:text-paper hover:underline lg:text-[26px] ${i === at ? "text-head" : "text-muted"}`}
              >
                {t.name}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={start} disabled={starting === "yes"} className="locus-control locus-primary mt-6 min-h-11">
          start with this {now.name}
        </button>
        <p role="status" className="mt-2 min-h-6 text-[15px]">
          {starting === "failed" && "that didn\u2019t open. try again."}
        </p>
      </div>
      <div className="grid items-start justify-items-center self-start max-lg:order-first">
        {list.map((t, i) => (
          <Image
            key={t.id}
            src={`/templates/${t.id}.png`}
            alt={i === at ? `the first page of the ${t.name}` : ""}
            aria-hidden={i !== at}
            width={t.landscape ? 1760 : 1360}
            height={t.landscape ? 1360 : 1760}
            sizes="(min-width: 1024px) 600px, 92vw"
            className={`col-start-1 row-start-1 h-auto w-full max-w-[600px] shadow-[0_0_0_1px_var(--color-rule)] transition-opacity duration-300 ${i === at ? "" : "opacity-0"}`}
          />
        ))}
      </div>
    </div>
  );
}
