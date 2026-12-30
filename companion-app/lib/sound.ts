// The TV's sounds (decided 27 Dec): all made in the browser with the Web Audio
// API, so there are no sound files and nothing borrowed. Browsers only allow
// sound after a tap on the page, so the TV has a 🔊 button (app/display/SoundCues.tsx).
// Browser only: every function returns quietly on the server.
import { CONFIG } from './game.config';

const STORAGE_KEY = 'rtm-tv-sound';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = CONFIG.tvSoundVolume;
    master.connect(ctx.destination);
  }
  return { ctx, out: master! };
}

/** Whether this TV wants sound (remembered in the browser). */
export function soundWanted(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(STORAGE_KEY) === 'on';
}

/** Whether sound can actually play now (wanted, and the browser has allowed it). */
export function soundPlaying(): boolean {
  return soundWanted() && ctx?.state === 'running';
}

/** Turn sound on or off. Call from a tap, so the browser lets the sound start. */
export async function setSound(on: boolean): Promise<void> {
  localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  const a = audio();
  if (!a) return;
  if (on) await a.ctx.resume();
  else await a.ctx.suspend();
}

// ── Building blocks ───────────────────────────────────────────────────────────

/** One note: frequency in Hz, starting `at` seconds from now, lasting `dur` seconds. */
function note(freq: number, at: number, dur: number, opts: { type?: OscillatorType; gain?: number; glideTo?: number } = {}) {
  const a = audio();
  if (!a || !soundPlaying()) return;
  const t0 = a.ctx.currentTime + Math.max(0, at);
  const osc = a.ctx.createOscillator();
  const env = a.ctx.createGain();
  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo, t0 + dur);
  const peak = opts.gain ?? 0.3;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(a.out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** A short click (filtered noise), like a wheel's peg hitting the pointer. */
function click(at: number, gain = 0.25) {
  const a = audio();
  if (!a || !soundPlaying()) return;
  const t0 = a.ctx.currentTime + Math.max(0, at);
  const len = Math.floor(a.ctx.sampleRate * 0.03);
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const band = a.ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2400;
  const env = a.ctx.createGain();
  env.gain.value = gain;
  src.connect(band).connect(env).connect(a.out);
  src.start(t0);
}

// Note names → Hz (equal temperament, A4 = 440)
const N: Record<string, number> = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, E6: 1318.5, G6: 1568.0,
  C3: 130.81, Eb3: 155.56, F3: 174.61, Gb3: 185.0, G3: 196.0, Bb3: 233.08, C2: 65.41,
};

// ── Cues ──────────────────────────────────────────────────────────────────────

/** Confirms the button worked. */
export function playSoundOn() {
  note(N.C5, 0, 0.15);
  note(N.G5, 0.1, 0.25);
}

/** The Star has moved: a sparkly run up and a shimmer. */
export function playStarMoved() {
  ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => note(N[n], i * 0.07, 0.35, { gain: 0.22 }));
  [0, 0.08, 0.16].forEach((d, i) => note(N.C6 * (1 + i * 0.5), 0.5 + d, 0.6, { type: 'sine', gain: 0.12 }));
  note(N.C5, 0.45, 0.9, { type: 'sine', gain: 0.18 });
  note(N.G5, 0.45, 0.9, { type: 'sine', gain: 0.12 });
}

/** A minigame was drawn: one small ding. */
export function playMinigame() {
  note(N.E6, 0, 0.45, { type: 'sine', gain: 0.22 });
  note(N.E6 * 2, 0, 0.25, { type: 'sine', gain: 0.05 });
}

/** A Stadt Land Fluss letter was drawn: one ding. */
export function playLetter() {
  note(N.A5, 0, 0.5, { type: 'sine', gain: 0.3 });
  note(N.A5 * 2, 0, 0.3, { type: 'sine', gain: 0.08 });
}

/** New rules from this round: a short fanfare. */
export function playAnnouncement() {
  const brass = (n: string, at: number, d: number) => {
    note(N[n], at, d, { type: 'sawtooth', gain: 0.09 });
    note(N[n] / 2, at, d, { type: 'triangle', gain: 0.15 });
  };
  brass('G4', 0, 0.14); brass('G4', 0.16, 0.14); brass('G4', 0.32, 0.14);
  brass('C5', 0.5, 0.9);
  note(N.E5, 0.5, 0.9, { type: 'sawtooth', gain: 0.06 });
  note(N.G5, 0.5, 0.9, { type: 'sawtooth', gain: 0.05 });
}

/** The Bowser wheel: a click each time a slice edge passes the pointer, `times` in seconds from now. */
export function playWheelClicks(times: number[]) {
  for (const t of times) if (t >= 0) click(t);
}

/** The Bowser wheel stopped: a low, menacing sting. */
export function playBowserResult(at = 0) {
  ['C3', 'Eb3', 'Gb3'].forEach(n => note(N[n], at, 1.4, { type: 'sawtooth', gain: 0.08 }));
  note(N.C2, at, 1.6, { type: 'triangle', gain: 0.3 });
  note(N.C3, at + 0.02, 0.5, { type: 'square', gain: 0.06, glideTo: N.C3 * 0.7 });
}

/** Something happened to more than one player (an attack, a steal, a battle result): a swoop and a two-note hit. */
export function playBigEvent() {
  note(N.C6, 0, 0.22, { type: 'sine', gain: 0.12, glideTo: N.C5 });
  note(N.E5, 0.2, 0.16, { type: 'square', gain: 0.1 });
  note(N.A5, 0.36, 0.5, { type: 'square', gain: 0.1 });
  note(N.A4, 0.36, 0.5, { type: 'triangle', gain: 0.22 });
}

/** A quiz answer is revealed: ta-da! */
export function playReveal() {
  note(N.G4, 0, 0.12, { type: 'square', gain: 0.12 });
  ['C5', 'E5', 'G5'].forEach(n => note(N[n], 0.14, 0.8, { type: 'triangle', gain: 0.18 }));
  note(N.C6, 0.14, 0.8, { type: 'sine', gain: 0.1 });
}

/** Someone bought the Star: coins clink, then a bright "got it!" phrase. */
export function playStarBought() {
  note(N.B5, 0, 0.08, { type: 'square', gain: 0.08 });
  note(N.E6, 0.07, 0.25, { type: 'square', gain: 0.08 });
  const tune: Array<[string, number, number]> = [['C5', 0.35, 0.1], ['E5', 0.45, 0.1], ['G5', 0.55, 0.1], ['C6', 0.65, 0.55]];
  tune.forEach(([n, at, d]) => note(N[n], at, d + 0.1, { type: 'triangle', gain: 0.2 }));
  note(N.E5, 0.65, 0.6, { type: 'sine', gain: 0.12 });
  note(N.G5, 0.65, 0.6, { type: 'sine', gain: 0.1 });
  [0.9, 1.0, 1.1].forEach((at, i) => note(N.G6 * (1 + i * 0.12), at, 0.25, { type: 'sine', gain: 0.06 }));
}

/** A bonus Star lands on a card: small and short (five come one after another). */
export function playBonusLand() {
  note(N.E6, 0, 0.18, { type: 'sine', gain: 0.18 });
  note(N.G6, 0.06, 0.3, { type: 'sine', gain: 0.14 });
}

/** The winner is crowned: a full fanfare. */
export function playWinner() {
  const brass = (n: string, at: number, d: number, g = 0.09) => {
    note(N[n], at, d, { type: 'sawtooth', gain: g });
    note(N[n] / 2, at, d, { type: 'triangle', gain: g * 1.6 });
  };
  brass('C5', 0, 0.16); brass('C5', 0.18, 0.16); brass('C5', 0.36, 0.16);
  brass('C5', 0.54, 0.5); brass('A4', 1.08, 0.5); brass('B4', 1.62, 0.5);
  brass('C5', 2.16, 0.22); brass('B4', 2.4, 0.16); brass('C5', 2.58, 1.6, 0.11);
  ['E5', 'G5', 'C6'].forEach(n => note(N[n], 2.58, 1.6, { type: 'triangle', gain: 0.1 }));
  [2.7, 2.85, 3.0, 3.15, 3.3].forEach((at, i) => note(N.C6 * (1 + (i % 3) * 0.25), at, 0.3, { type: 'sine', gain: 0.06 }));
}

// ── Wheel timing ──────────────────────────────────────────────────────────────

/** CSS cubic-bezier(x1, y1, x2, y2) as a function of time progress 0–1. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const bez = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (bez(mid, x1, x2) < x) lo = mid; else hi = mid; }
    return bez((lo + hi) / 2, y1, y2);
  };
}

/**
 * When each slice edge passes the pointer while the wheel turns from 0 to
 * `finalDeg` over `spinMs` with the given CSS easing. `edges` are the slice
 * starts in degrees. Returns seconds from the start of the spin.
 */
export function wheelClickTimes(finalDeg: number, spinMs: number, edges: number[], easing: [number, number, number, number]): number[] {
  const ease = cubicBezier(...easing);
  const times: number[] = [];
  const step = 4; // ms
  let prev = 0;
  for (let ms = step; ms <= spinMs; ms += step) {
    const rot = finalDeg * ease(ms / spinMs);
    for (const e of edges) {
      // the edge at angle e reaches the pointer (top) when rot ≡ 360 − e (mod 360)
      const target = (360 - e) % 360;
      if (Math.floor((prev - target) / 360) !== Math.floor((rot - target) / 360)) times.push(ms / 1000);
    }
    prev = rot;
  }
  return times;
}
