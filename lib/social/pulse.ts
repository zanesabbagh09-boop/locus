import { createClient } from "@/lib/supabase/client";
import { markStale } from "@/lib/locus/stale";

// Pulses: when someone publishes, shares an idea, comments, lights a candle… every open map of everything
// hears it at once and sends a spark up the stem. It's a broadcast (nothing is stored): a pulse only says
// what kind of thing happened and which one; whoever hears it looks the thing up for themselves, so a pulse
// can't put words on anyone's screen.

export type PulseKind = "paper" | "idea" | "comment" | "candle" | "problem" | "settled" | "report" | "note" | "journal" | "list" | "seminar";
export type Pulse = { kind: PulseKind; id: string | null; at: number };
const KINDS: PulseKind[] = ["paper", "idea", "comment", "candle", "problem", "settled", "report", "note", "journal", "list", "seminar"];
const ID = /^[a-zA-Z0-9:_-]{1,90}$/;

type Channel = ReturnType<ReturnType<typeof createClient>["channel"]>;
let room: { channel: Channel; ready: Promise<boolean>; listeners: Set<(pulse: Pulse) => void>; closing: number } | null = null;
function join() {
  if (room) {
    window.clearTimeout(room.closing);
    return room;
  }
  const supabase = createClient();
  const channel = supabase.channel("locus-pulse", { config: { broadcast: { self: true } } });
  const listeners = new Set<(pulse: Pulse) => void>();
  channel.on("broadcast", { event: "pulse" }, ({ payload }) => {
    const p = payload as Partial<Pulse> | null;
    if (!p || !KINDS.includes(p.kind as PulseKind) || (p.id != null && (typeof p.id !== "string" || !ID.test(p.id)))) return;
    for (const hear of listeners) hear({ kind: p.kind as PulseKind, id: p.id ?? null, at: Date.now() });
  });
  const ready = new Promise<boolean>((resolve) => {
    const giveUp = window.setTimeout(() => resolve(false), 6000);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        window.clearTimeout(giveUp);
        resolve(true);
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") resolve(false);
    });
  });
  room = { channel, ready, listeners, closing: 0 };
  return room;
}
function leaveSoon() {
  if (!room || room.listeners.size > 0) return;
  const mine = room;
  window.clearTimeout(mine.closing);
  mine.closing = window.setTimeout(() => {
    if (room !== mine || mine.listeners.size > 0) return;
    room = null;
    createClient()
      .removeChannel(mine.channel)
      .catch(() => {});
  }, 4000);
}

// Say that something just happened. Never throws, never waits: it's a flourish, not a record.
export function sendPulse(kind: PulseKind, id?: string | number | null) {
  if (typeof window === "undefined") return;
  markStale(); // (this tab's own next look at the map reads it fresh)
  try {
    const mine = join();
    void mine.ready.then((ok) => {
      if (ok) void mine.channel.send({ type: "broadcast", event: "pulse", payload: { kind, id: id == null ? null : String(id) } }).catch(() => {});
      leaveSoon();
    });
  } catch {
    // no connection: nobody hears it
  }
}
// Hear pulses while a map is open. Returns how to stop listening.
export function onPulse(hear: (pulse: Pulse) => void): () => void {
  try {
    const mine = join();
    mine.listeners.add(hear);
    return () => {
      mine.listeners.delete(hear);
      leaveSoon();
    };
  } catch {
    return () => {};
  }
}
