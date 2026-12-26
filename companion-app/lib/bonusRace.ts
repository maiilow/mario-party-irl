// Timing of the bonus Star race on the TV. Phones hold back their "Bonus Star!"
// popup until the race is over, so nobody's phone spoils it.
export const RACE_INTRO_MS = 1500;   // the Star's name, racers at the start
export const RACE_RUN_MS = 4700;     // the climb
export const RACE_RESULT_MS = 8000;  // the winner shown, then back to the board

// The other style: the TV stays on the leaderboard and a Star hops over the
// top candidates' cards, then flies to the winner (+1 on their Star count).
export const FLY_INTRO_MS = 1500;    // the Star's name; the Star appears
export const FLY_HOP_MS = 900;       // each hop over a candidate (up to 2)
export const FLY_FINAL_MS = 1100;    // the flight to the winner
export const FLY_RESULT_MS = 3000;   // the winner's card glows; then the host can reveal the next
export const FLY_HOPS = 2;

/** Which reveal the TV shows: 'fly' (on the leaderboard) or 'race' (full screen). */
export const BONUS_REVEAL_STYLE = 'fly' as 'fly' | 'race';

// Until this long after a reveal, phones and the host wait (no spoilers)
export const BONUS_REVEAL_MS = BONUS_REVEAL_STYLE === 'race'
  ? RACE_INTRO_MS + RACE_RUN_MS
  : FLY_INTRO_MS + FLY_HOPS * FLY_HOP_MS + FLY_FINAL_MS;
// …and the host waits this long more before the next reveal
export const BONUS_RESULT_MS = BONUS_REVEAL_STYLE === 'race' ? RACE_RESULT_MS : FLY_RESULT_MS;

/** Which losers the Star hops over first, in a fixed order per reveal. */
export function flyDecoys(seedText: string, loserIds: string[]): string[] {
  const rng = seeded(seedText);
  return [...loserIds].sort(() => rng() - 0.5).slice(0, FLY_HOPS);
}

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

/**
 * Progress (0..1) at time t (ms since the climb started). A smooth curve through
 * the keyframes (monotone cubic: no stops, no jolts, never moves backwards),
 * starting and ending at rest.
 */
export function raceProgress(frames: number[], t: number): number {
  const seg = RACE_RUN_MS / HOPS;
  if (t <= 0) return frames[0];
  if (t >= RACE_RUN_MS) return frames[HOPS];
  const n = frames.length;
  // Slopes per keyframe (Fritsch–Carlson), zero at both ends
  const d = frames.slice(1).map((v, i) => v - frames[i]);
  const m = frames.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    if (d[i - 1] <= 0 || d[i] <= 0) return 0;
    return (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]); // harmonic mean keeps it monotone
  });
  const k = Math.min(n - 2, Math.floor(t / seg));
  const f = (t - k * seg) / seg;
  const f2 = f * f, f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * frames[k] + (f3 - 2 * f2 + f) * m[k]
       + (-2 * f3 + 3 * f2) * frames[k + 1] + (f3 - f2) * m[k + 1];
}

// ── The winner reveal ────────────────────────────────────────────────────────
// After every bonus Star the TV hides Stars, coins and items. "Reveal the
// winner" brings them back one card at a time, last place first, then sorts
// the board and crowns the winner.
export const FINAL_INTRO_MS = 1800;      // "And the winner is…"
export const FINAL_CARD_MS = 700;        // each card's Stars, coins and items
export const FINAL_SORT_PAUSE_MS = 1200; // all shown; the cards fade out at the end of it
export const FINAL_FADE_MS = 500;        // …this long
export const FINAL_SORT_MS = 1100;       // the ranked cards rise in, last place first
export const FINAL_CROWN_MS = 1400;      // the winner's card grows, the crown drops

export function finalRevealMs(players: number): number {
  return FINAL_INTRO_MS + players * FINAL_CARD_MS + FINAL_SORT_PAUSE_MS + FINAL_SORT_MS + FINAL_CROWN_MS;
}
