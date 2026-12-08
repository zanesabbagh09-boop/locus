"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { sendPulse } from "@/lib/social/pulse";
import { MIN_SESSION, localSessions, recordSession, spanOf } from "@/lib/social/sessions";

// The scriptorium: what focus mode becomes when you light a candle. Pick how long (25 or 50 minutes) and write
// until it burns down. The bar shows the candle, the time left, the words you've added, and how many other
// people are writing by candlelight right now. When it burns out, the sitting is sealed (∎) and kept as a ring.
// Leaving focus mode puts the candle out; a sitting of five minutes or more is still sealed.
// While it burns, the editor dims everything around the page (onBurning).

const LENGTHS = [25, 50]; // minutes
const clock = () => Date.now();
const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

// A candle: as tall as there's time left (0 to 1), burning or out.
function Candle({ left, lit }: { left: number; lit: boolean }) {
  const wax = 6 + 22 * Math.min(1, Math.max(0, left));
  const top = 40 - wax;
  return (
    <svg width="22" height="44" viewBox="0 0 22 44" aria-hidden="true" className="shrink-0 overflow-visible">
      {lit && <circle cx="11" cy={top - 6} r="11" fill="var(--color-accent)" opacity="0.16" className="locus-glow" />}
      <rect x="6.5" y={top} width="9" height={wax} rx="1.2" fill="var(--color-soft)" opacity="0.9" />
      <rect x="4" y="40" width="14" height="2.4" rx="1.2" fill="var(--color-faint)" />
      <line x1="11" y1={top} x2="11" y2={top - 2.6} stroke="var(--color-faint)" strokeWidth="1" />
      {lit && (
        <g className="locus-flame" style={{ transformOrigin: `11px ${top - 2}px` }}>
          <path d={`M11 ${top - 12}C14.4 ${top - 7.5} 13.6 ${top - 2.4} 11 ${top - 2.4}C8.4 ${top - 2.4} 7.6 ${top - 7.5} 11 ${top - 12}Z`} fill="var(--color-accent)" />
          <path d={`M11 ${top - 7.4}C12.4 ${top - 5.4} 12 ${top - 3.2} 11 ${top - 3.2}C10 ${top - 3.2} 9.6 ${top - 5.4} 11 ${top - 7.4}Z`} fill="#fdf6e3" opacity="0.9" />
        </g>
      )}
    </svg>
  );
}

type Sealed = { minutes: number; words: number; kept: "profile" | "browser" };

export default function Scriptorium({ words, onBurning }: { words: number; onBurning?: (burning: boolean) => void }) {
  const [burning, setBurning] = useState<{ startedAt: number; minutes: number; wordsAtStart: number } | null>(null);
  const [now, setNow] = useState(0);
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [tooShort, setTooShort] = useState(false);
  const [writers, setWriters] = useState(0); // people with a candle lit right now, you included
  const [rings, setRings] = useState<{ count: number; minutes: number } | null>(null); // what this browser has kept
  const latest = useRef({ burning, words });
  const latestBurning = useRef(false);
  useEffect(() => {
    latest.current = { burning, words };
    latestBurning.current = burning !== null;
  });

  // What's been sealed here before (read after the first paint: the server doesn't know).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const kept = localSessions();
      setRings({ count: kept.length, minutes: kept.reduce((sum, s) => sum + s.minutes, 0) });
    });
    return () => cancelAnimationFrame(frame);
  }, [sealed]);

  const kept = useRef(0); // when the sitting that was last sealed began (so it's never sealed twice)
  // Put the candle out and, if the sitting was long enough, seal it.
  const finish = (quiet = false) => {
    const { burning: b, words: w } = latest.current;
    if (!b) return;
    if (kept.current === b.startedAt) return void (!quiet && setBurning(null)); // this sitting was already sealed (when the page was put away)
    const minutes = Math.min(b.minutes, Math.round((clock() - b.startedAt) / 60000));
    const added = Math.max(0, w - b.wordsAtStart);
    latest.current = { burning: null, words: w };
    if (minutes < MIN_SESSION) {
      if (!quiet) {
        setBurning(null);
        setTooShort(true);
      }
      return;
    }
    kept.current = b.startedAt;
    const where = recordSession(minutes, added, clock()).catch(() => "browser" as const);
    if (quiet) return;
    setBurning(null);
    where.then((place) => setSealed({ minutes, words: added, kept: place }));
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  // The clock, while a candle burns. It burns out by itself.
  useEffect(() => {
    if (!burning) return;
    const tick = () => {
      const t = clock();
      setNow(t);
      if (t - burning.startedAt >= burning.minutes * 60000) finishRef.current();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [burning]);

  // Leaving focus mode (or the page) with a candle lit: it goes out, and a long enough sitting is still kept.
  // (The site keeps a page you leave in the background: coming back to it finds the candle out, not still burning.)
  const leftLit = useRef(false);
  useEffect(() => {
    let frame = 0;
    if (leftLit.current) {
      leftLit.current = false;
      frame = requestAnimationFrame(() => setBurning(null));
    }
    return () => {
      cancelAnimationFrame(frame);
      leftLit.current = latestBurning.current;
      finishRef.current(true);
    };
  }, []);

  // Who else is writing by candlelight: everyone with a candle lit joins one shared room (nothing is stored).
  const room = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const tracked = useRef(false); // whether the room has been told this candle is lit
  useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return;
    }
    const channel = supabase.channel("scriptorium", { config: { presence: { key: crypto.randomUUID() } } });
    room.current = channel;
    channel.on("presence", { event: "sync" }, () => setWriters(Object.keys(channel.presenceState()).length));
    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED" || !latest.current.burning) return;
      tracked.current = true;
      channel.track({ lit: true }).catch(() => {});
    });
    return () => {
      room.current = null;
      supabase.removeChannel(channel).catch(() => {});
    };
  }, []);
  const lit = burning !== null;
  // Tell the editor, so it can turn the lights down around the page (and back up when this goes away).
  const tell = useRef(onBurning);
  useEffect(() => {
    tell.current = onBurning;
  });
  useEffect(() => {
    tell.current?.(lit);
    return () => tell.current?.(false);
  }, [lit]);
  useEffect(() => {
    const channel = room.current;
    if (!channel || lit === tracked.current) return;
    tracked.current = lit;
    (lit ? channel.track({ lit: true }) : channel.untrack()).catch(() => {});
  }, [lit]);

  const light = (minutes: number) => {
    setSealed(null);
    setTooShort(false);
    setNow(clock());
    setBurning({ startedAt: clock(), minutes, wordsAtStart: words });
    createClient()
      .auth.getSession()
      .then(({ data }) => sendPulse("candle", data.session?.user.id ?? null))
      .catch(() => {});
  };

  const elapsed = burning ? Math.max(0, (now - burning.startedAt) / 1000) : 0;
  const total = burning ? burning.minutes * 60 : 1;
  const others = Math.max(0, writers - (lit ? 1 : 0));

  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-rule bg-ink px-4 py-1.5 font-mono text-[12.5px] text-muted" aria-label="The scriptorium">
      <Candle left={burning ? 1 - elapsed / total : sealed ? 0 : 1} lit={lit} />
      {burning ? (
        <>
          <span className="tabular-nums text-[15px] text-paper" role="timer" aria-label="Time left">
            {mmss(Math.max(0, total - elapsed))}
          </span>
          <span>
            <span className="text-accent">+{Math.max(0, words - burning.wordsAtStart).toLocaleString()}</span> words
          </span>
          <button type="button" onClick={() => finish()} title={`Put the candle out now. A sitting of ${MIN_SESSION} minutes or more is sealed.`} className="text-faint underline-offset-4 transition-colors hover:text-paper hover:underline">
            snuff it
          </button>
        </>
      ) : sealed ? (
        <>
          <span className="text-paper">
            <span className="locus-pop mr-1.5 inline-block text-[17px] leading-none text-accent">∎</span>
            sealed: {spanOf(sealed.minutes)}, +{sealed.words.toLocaleString()} words
          </span>
          <span className="text-faint">% {sealed.kept === "profile" ? "a new ring on your profile" : "a new ring, kept in this browser"}</span>
          <button type="button" onClick={() => light(sealed.minutes >= 40 ? 50 : 25)} className="text-accent underline-offset-4 hover:underline">
            light another
          </button>
        </>
      ) : (
        <>
          <span className="text-paper">{"\\scriptorium"}</span>
          <span className="hidden sm:inline">light a candle and write until it burns down:</span>
          {LENGTHS.map((m) => (
            <button key={m} type="button" onClick={() => light(m)} className="border border-rule px-2.5 py-1 text-soft transition-colors hover:border-accent hover:text-accent">
              {m} min
            </button>
          ))}
          {tooShort && <span className="text-faint">% under {MIN_SESSION} minutes: not sealed</span>}
        </>
      )}
      <span className="ml-auto flex items-center gap-4 text-faint">
        {others > 0 && (
          <span title="People with a candle lit on locus right now">
            <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" />
            {others} {others === 1 ? "other is" : "others are"} writing now
          </span>
        )}
        {rings && rings.count > 0 && !burning && (
          <span className="hidden md:inline" title="Sittings sealed in this browser">
            ∎ {rings.count} · {spanOf(rings.minutes)}
          </span>
        )}
      </span>
    </div>
  );
}
