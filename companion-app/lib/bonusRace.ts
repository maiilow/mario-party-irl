// Timing of the bonus Star race on the TV. Phones hold back their "Bonus Star!"
// popup until the race is over, so nobody's phone spoils it.
export const RACE_INTRO_MS = 1500;   // the Star's name, racers at the start
export const RACE_RUN_MS = 4700;     // the climb
export const RACE_RESULT_MS = 8000;  // the winner shown, then back to the board
export const BONUS_REVEAL_MS = RACE_INTRO_MS + RACE_RUN_MS;

// ── The race itself ──────────────────────────────────────────────────────────
// Each racer gets keyframes (progress 0..1 at fixed times). Winners reach the
// top at the very end; the others stall short of it, and one of them leads for
// a while so it stays exciting. Seeded by the award, so a reload looks the same.

function seeded(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOPS = 7; // keyframes after the start

export function raceKeyframes(seedText: string, racerIds: string[], winnerIds: string[]): Record<string, number[]> {
  const rng = seeded(seedText);
  const losers = racerIds.filter(id => !winnerIds.includes(id));
  const teaser = losers.length ? losers[Math.floor(rng() * losers.length)] : null; // leads mid-race
  const frames: Record<string, number[]> = {};
  for (const id of racerIds) {
    const win = winnerIds.includes(id);
    const final = win ? 1 : 0.6 + rng() * 0.25;
    const v = [0];
    for (let k = 1; k <= HOPS; k++) {
      let target: number;
      if (win) {
        // steady, a little behind mid-race, then the last surge
        target = k === HOPS ? 1 : (k / HOPS) * 0.78 + (rng() - 0.5) * 0.05;
      } else if (id === teaser && k >= 3 && k <= 5) {
        target = Math.min(final, 0.42 + (k - 3) * 0.12 + rng() * 0.04); // in front for a while
      } else {
        target = Math.min(final, (k / (HOPS - 1)) * final + (rng() - 0.5) * 0.06);
      }
      v.push(Math.max(v[k - 1], Math.min(win ? 1 : final, target)));
    }
    frames[id] = v;
  }
  return frames;
}

/** Progress (0..1) at time t (ms since the climb started), hopping between keyframes. */
export function raceProgress(frames: number[], t: number): number {
  const seg = RACE_RUN_MS / HOPS;
  if (t <= 0) return 0;
  if (t >= RACE_RUN_MS) return frames[HOPS];
  const k = Math.floor(t / seg);
  const f = (t - k * seg) / seg;
  const eased = 1 - Math.pow(1 - f, 3); // quick hop, then settle
  return frames[k] + (frames[k + 1] - frames[k]) * eased;
}
