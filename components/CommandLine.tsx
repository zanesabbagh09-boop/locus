"use client";

import { FEATURES } from "@/lib/features";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import CrestMark from "@/components/Crest";
import { createClient } from "@/lib/supabase/client";
import { documentStore } from "@/lib/documents";
import { listPublications } from "@/lib/publications";
import { primeOf } from "@/lib/profile/crest";
import { TEMPLATES, documentFromTemplate } from "@/lib/templates";
import { useModal } from "@/lib/keyboard";
import { setTheme } from "@/lib/useTheme";

// The command line. Press \ anywhere (outside a text box), or ⌘K, and the whole site is a command away:
// \goto physics, \find fixed point, \new proof, \night. It reads the way the rest of locus is written.
// Commands are matched as you type; ↵ runs the first (or the chosen) one.

type Run = (arg: string) => void | string | Promise<void | string>; // a string back: something to say, and stay open
type Command = { name: string; arg?: string; what: string; run: Run };

const PLACES: Record<string, string> = {
  discover: "/",
  ...(FEATURES.problems ? { problems: "/problems" } : {}),
  ...(FEATURES.journals ? { journals: "/journals" } : {}),
  ...(FEATURES.gazette ? { gazette: "/gazette" } : {}),
  mathematics: "/f/mathematics",
  physics: "/f/physics",
  cs: "/f/computer-science",
  economics: "/f/economics",
  biology: "/f/biology",
  psychology: "/f/psychology",
  philosophy: "/f/philosophy",
  later: "/later",
  library: "/library",
  templates: "/templates",
  graph: "/graph",
  about: "/about",
  settings: "/settings",
  notifications: "/notifications",
  publish: "/publish",
};

export default function CommandLine() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("\\");
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useModal(root, open);

  const close = useCallback(() => {
    setOpen(false);
    setSaid(null);
  }, []);
  const go = useCallback(
    (path: string) => {
      close();
      router.push(path);
    },
    [close, router],
  );

  const commands = useMemo<Command[]>(
    () => [
      {
        name: "goto",
        arg: "place",
        what: `go somewhere: ${Object.keys(PLACES).join(", ")}, profile`,
        run: (arg) => {
          const place = arg.toLowerCase().replace(/^\\/, "");
          if (place === "profile") return me ? go(`/u/${me}`) : "sign in first: \\signin";
          const path = PLACES[place] ?? Object.entries(PLACES).find(([name]) => name.startsWith(place))?.[1];
          return place && path ? go(path) : `no such place. try: ${Object.keys(PLACES).slice(0, 6).join(", ")}…`;
        },
      },
      { name: "find", arg: "words", what: "search every paper and idea", run: (arg) => (arg ? go(`/search?q=${encodeURIComponent(arg)}`) : "find what? \\find fixed point") },
      {
        name: "new",
        arg: "template",
        what: `start a paper. blank, or from a template: ${TEMPLATES.slice(0, 5)
          .map((t) => t.id)
          .join(", ")}…`,
        run: async (arg) => {
          if (!arg) return go("/create");
          const t = TEMPLATES.find((x) => x.id === arg.toLowerCase()) ?? TEMPLATES.find((x) => x.id.startsWith(arg.toLowerCase()) || x.name.toLowerCase().startsWith(arg.toLowerCase()));
          if (!t) return `no template called that. there's: ${TEMPLATES.map((x) => x.id).join(", ")}`;
          const { myPublicName } = await import("@/lib/profile/name");
          const doc = documentFromTemplate(t, (await myPublicName().catch(() => "")) || undefined);
          await documentStore.save(doc);
          go(`/documents/${doc.id}`);
        },
      },
      { name: "graph", arg: "formula", what: "see a formula in 3D: \\graph x^2 - y^2", run: (arg) => go(arg ? `/graph?z=${encodeURIComponent(arg)}` : "/graph") },
      { name: "idea", what: "share an idea or a question", run: () => go("/publish#idea") },
      ...(FEATURES.problems ? [{ name: "problems", what: "the wall of open problems", run: () => go("/problems") }] : []),
      ...(FEATURES.journals ? [{ name: "journals", what: "journals founded here", run: () => go("/journals") }] : []),
      ...(FEATURES.gazette ? [{ name: "gazette", what: "this week on locus, as a paper", run: () => go("/gazette") }] : []),
      {
        name: "spark",
        what: "a question at random, ready to answer",
        run: () => {
          if (window.location.pathname !== "/") return go("/#spark");
          close();
          window.location.hash = "spark";
        },
      },
      { name: "later", what: "what you kept to read later", run: () => go("/later") },
      { name: "library", what: "your documents", run: () => go("/library") },
      {
        name: "random",
        what: "open a paper at random",
        run: async () => {
          const papers = await listPublications().catch(() => []);
          return papers.length ? go(`/p/${papers[Math.floor(Math.random() * papers.length)].slug}`) : "nothing has been published yet.";
        },
      },
      {
        name: "night",
        what: "the black theme",
        run: () => {
          setTheme("black");
          close();
        },
      },
      {
        name: "day",
        what: "the white theme",
        run: () => {
          setTheme("white");
          close();
        },
      },
      { name: "whoami", what: "your crest and your prime", run: () => (me ? `you are no. ${primeOf(me).toLocaleString()}, and this is your crest.` : "nobody yet: \\signin") },
      { name: "signin", what: "sign in", run: () => go("/sign-in") },
      { name: "about", what: "what locus is", run: () => go("/about") },
      { name: "qed", what: "∎", run: () => "∎  quod erat demonstrandum." },
    ],
    [close, go, me],
  );

  // What's typed: "\goto physics" → the command "goto", the argument "physics".
  const typed = text.replace(/^\\+/, "");
  const [word, ...rest] = typed.split(/\s+/);
  const arg = rest.join(" ").trim();
  const matches = useMemo(() => {
    const w = word.toLowerCase();
    const starts = commands.filter((c) => c.name.startsWith(w));
    return starts.length || !w ? starts : commands.filter((c) => c.name.includes(w) || c.what.includes(w));
  }, [commands, word]);
  const chosen = matches[Math.min(at, matches.length - 1)];

  // \ outside a text box, or ⌘K anywhere, opens it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // The LaTeX editor takes its keys through a plain element (not a text box the browser knows), so it's asked for by name.
      const inEditor = !!el?.closest?.(".monaco-editor");
      const typing = !!el && (inEditor || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable || !!el.closest?.('[role="textbox"], [role="combobox"], [role="searchbox"]'));
      if (window.location.pathname.startsWith("/embed")) return; // inside another site's frame: no command line
      const palette = !inEditor && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k";
      if (!palette && (e.key !== "\\" || typing || e.metaKey || e.ctrlKey || e.altKey)) return;
      e.preventDefault();
      setText("\\");
      setAt(0);
      setSaid(null);
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Who's asking (for \whoami and \goto profile), looked up when it opens.
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    createClient()
      .auth.getSession()
      .then(({ data }) => setMe(data.session?.user.id ?? null))
      .catch(() => {});
  }, [open]);

  const run = async (command: Command | undefined) => {
    if (!command) return setSaid(`undefined control sequence: \\${word}`);
    try {
      const reply = await command.run(command.arg ? arg : "");
      if (typeof reply === "string") setSaid(reply);
    } catch {
      setSaid("that didn't work. try again.");
    }
  };

  if (!open) return null;
  return (
    <div ref={root} role="dialog" aria-modal="true" aria-label="Command line" className="fixed inset-0 z-[80] flex items-start justify-center bg-black/55 px-4 pt-[14vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="locus-fade-fast w-full max-w-[600px] border border-rule-strong bg-ink">
        <div className="flex items-center gap-3 border-b border-rule px-4">
          <span aria-hidden="true" className="font-mono text-[14px] text-muted">
            locus
          </span>
          <input
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value.startsWith("\\") ? e.target.value : `\\${e.target.value}`);
              setAt(0);
              setSaid(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") return close();
              if (!["ArrowDown", "ArrowUp", "Tab", "Enter"].includes(e.key)) return;
              e.preventDefault();
              if (e.key === "ArrowDown") setAt((n) => Math.min(n + 1, Math.max(0, matches.length - 1)));
              else if (e.key === "ArrowUp") setAt((n) => Math.max(0, n - 1));
              else if (e.key === "Tab" && chosen) setText(`\\${chosen.name}${chosen.arg ? " " : ""}`);
              else if (e.key === "Enter") run(chosen);
            }}
            spellCheck={false}
            autoComplete="off"
            aria-label="A command"
            role="combobox"
            aria-expanded={!said}
            aria-controls="command-list"
            aria-autocomplete="list"
            aria-activedescendant={!said && chosen ? `command-${chosen.name}` : undefined}
            className="h-12 min-w-0 flex-1 bg-transparent font-mono text-[17px] text-paper outline-none placeholder:text-muted"
          />
          <kbd className="font-mono text-[14px] text-muted">esc</kbd>
        </div>
        {said ? (
          <p role="status" className="flex items-center gap-3 px-4 py-4 font-mono text-[14.5px] leading-6 text-soft">
            {me && /crest/.test(said) && <CrestMark seed={me} size={34} />}
            <span>
              <span className="text-accent">! </span>
              {said}
            </span>
          </p>
        ) : (
          <ul id="command-list" role="listbox" aria-label="Commands" className="max-h-[46vh] overflow-y-auto py-1.5">
            {matches.map((c, i) => (
              <li key={c.name} id={`command-${c.name}`} role="option" aria-selected={c === chosen}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setAt(i)}
                  onClick={() => {
                    if (!c.arg || arg) return void run(c);
                    setText(`\\${c.name} `);
                    input.current?.focus();
                  }}
                  className={`flex w-full items-baseline gap-3 px-4 py-1.5 text-left font-mono text-[14.5px] ${c === chosen ? "bg-panel text-paper" : "text-soft"}`}
                >
                  <span className={c === chosen ? "text-accent" : ""}>
                    {"\\"}
                    {c.name}
                    {c.arg && <span className="text-muted">{` ‹${c.arg}›`}</span>}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] text-muted">% {c.what}</span>
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="px-4 py-3 font-mono text-[14px] text-muted">! undefined control sequence. \goto, \find, \new…</li>}
          </ul>
        )}
        <p className="flex flex-wrap gap-x-5 border-t border-rule px-4 py-2 font-mono text-[14px] text-muted">
          <span>↵ run</span>
          <span>↑↓ choose</span>
          <span>tab complete</span>
          <span className="ml-auto">press \ anywhere</span>
        </p>
      </div>
    </div>
  );
}
