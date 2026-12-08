// The map's sound (off until asked for): a low drone, and a note when a thing appears or is picked. Each
// field has its own note of a five-note scale, so \grow plays the site's history as a slow tune: a paper is
// a bell, a theorem the same note an octave up, an idea an octave down, a problem a held note a fourth below.
import { FIELDS } from "@/lib/fields";

export type LocusSound = { note: (field: string | null, kind: string, salt?: number) => void; chime: () => void; stop: () => void };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // D major pentatonic over two octaves: one step for each field
type Voice = { type: OscillatorType; gain: number; attack: number; decay: number };

export function startSound(): LocusSound | null {
  const Maker = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Maker) return null;
  const ctx = new Maker();
  void ctx.resume().catch(() => {});
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 1.5);
  out.connect(ctx.destination);
  // a little room: an echo that feeds itself
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.34;
  const back = ctx.createGain();
  back.gain.value = 0.32;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  delay.connect(back);
  back.connect(delay);
  delay.connect(wet);
  wet.connect(out);
  // the drone: the key's root, its fifth and its octave, breathing slowly
  const drone = ctx.createGain();
  drone.gain.value = 0.05;
  drone.connect(out);
  const held = [73.42, 110, 146.83].map((hz, i) => {
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.frequency.value = hz;
    level.gain.value = [1, 0.6, 0.25][i];
    osc.connect(level);
    level.connect(drone);
    osc.start();
    return osc;
  });
  const breath = ctx.createOscillator();
  const depth = ctx.createGain();
  breath.frequency.value = 0.08;
  depth.gain.value = 0.02;
  breath.connect(depth);
  depth.connect(drone.gain);
  breath.start();

  let recent: number[] = [];
  const play = (semitone: number, voice: Voice, later = 0) => {
    const t = ctx.currentTime + later;
    recent = recent.filter((at) => ctx.currentTime - at < 0.25);
    if (recent.length >= 8) return; // a crowd of notes at once is only a noise
    recent.push(ctx.currentTime);
    const hz = 293.66 * Math.pow(2, semitone / 12);
    const osc = ctx.createOscillator();
    const shine = ctx.createOscillator();
    const level = ctx.createGain();
    const thin = ctx.createGain();
    osc.type = voice.type;
    osc.frequency.value = hz;
    shine.frequency.value = hz * 2.01;
    thin.gain.value = 0.22;
    level.gain.setValueAtTime(0.0001, t);
    level.gain.exponentialRampToValueAtTime(voice.gain, t + voice.attack);
    level.gain.exponentialRampToValueAtTime(0.0001, t + voice.attack + voice.decay);
    osc.connect(level);
    shine.connect(thin);
    thin.connect(level);
    level.connect(out);
    level.connect(delay);
    for (const o of [osc, shine]) {
      o.start(t);
      o.stop(t + voice.attack + voice.decay + 0.05);
    }
  };
  return {
    note(field, kind, salt = 0) {
      const at = field ? (FIELDS as readonly string[]).indexOf(field) : -1;
      const base = SCALE[(at >= 0 ? at : salt) % SCALE.length];
      if (kind === "paper") play(base, { type: "sine", gain: 0.2, attack: 0.01, decay: 1.7 });
      else if (kind === "theorem") play(base + 12, { type: "sine", gain: 0.11, attack: 0.005, decay: 0.9 });
      else if (kind === "idea") play(base - 12, { type: "triangle", gain: 0.15, attack: 0.04, decay: 1.3 });
      else if (kind === "problem") play(base - 5, { type: "triangle", gain: 0.14, attack: 0.14, decay: 2.3 });
      else if (kind === "journal" || kind === "list") {
        play(base - 12, { type: "sine", gain: 0.13, attack: 0.03, decay: 2 });
        play(base - 5, { type: "sine", gain: 0.1, attack: 0.03, decay: 2 }, 0.07);
      } else if (kind === "person") play(base + 7, { type: "sine", gain: 0.1, attack: 0.02, decay: 1.2 });
      else play(24 + (salt % 3) * 2, { type: "sine", gain: 0.035, attack: 0.004, decay: 0.22 }); // a tick: a note, a report, a sitting
    },
    chime() {
      play(12, { type: "sine", gain: 0.16, attack: 0.006, decay: 1.1 });
      play(19, { type: "sine", gain: 0.13, attack: 0.006, decay: 1.4 }, 0.13);
    },
    stop() {
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      window.setTimeout(() => {
        for (const osc of [...held, breath]) osc.stop();
        void ctx.close().catch(() => {});
      }, 600);
    },
  };
}
