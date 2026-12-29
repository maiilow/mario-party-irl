'use client';
// The TV's bonus Star reveal on the leaderboard: a Star appears, hops over the
// top candidates' cards, then flies to the winner, whose Star count goes up.
import { displayZoom } from './display/DisplayFrame';
import { useEffect, useRef, useState } from 'react';
import { bonusScore } from '@/lib/reducer';
import type { BonusAward, GameState } from '@/lib/game.types';
import {
  BONUS_RESULT_MS, BONUS_REVEAL_MS, FLY_FINAL_MS, FLY_HOP_MS, FLY_HOPS, FLY_INTRO_MS, flyDecoys,
} from '@/lib/bonusRace';
import { serverNow } from '@/lib/serverClock';

const TOTAL_MS = BONUS_REVEAL_MS + BONUS_RESULT_MS;

export interface Reveal {
  award: BonusAward | null;
  key: string | null;
  elapsed: number | null;   // ms since this TV started showing it; null if not showing
  flying: boolean;          // the Star hasn't landed yet
  glowing: boolean;         // landed; the winner's card glows
}

export type Playback = { status: 'none' | 'waiting' | 'playing' | 'done'; elapsed: number };

/**
 * Plays something that happened at `at` (server time) once on this TV, from the
 * moment the page is on screen. Something from before the page opened is
 * 'done' straight away. Ticks every frame while it plays.
 */
export function usePlayback(key: string | null, at: number | undefined, totalMs: number): Playback {
  const [shown, setShown] = useState<{ key: string | null; at: number; past: boolean }>(() => {
    // Already over before this page opened: done. Otherwise it starts on the first tick.
    const past = !!key && serverNow() - (at ?? 0) > totalMs;
    return { key: past ? key : null, at: 0, past };
  });
  const [now, setNow] = useState(() => serverNow());
  const playing = useRef(false);
  const isPlaying = !!key && shown.key === key && !shown.past && now - shown.at <= totalMs;
  useEffect(() => { playing.current = isPlaying; }, [isPlaying]);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    function tick(force = false) {
      const t = serverNow();
      // every frame while playing; otherwise a few times a second is plenty
      if (force || playing.current || t - last > 250) { last = t; setNow(t); }
      if (document.visibilityState === 'visible') {
        setShown(prev => (key && prev.key !== key ? { key, at: t, past: false } : prev));
      }
    }
    function frame() { tick(); raf = requestAnimationFrame(frame); }
    frame();
    const backup = setInterval(() => tick(true), 100); // in case frames are throttled
    const onVisible = () => tick(true);
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelAnimationFrame(raf); clearInterval(backup); document.removeEventListener('visibilitychange', onVisible); };
  }, [key]);

  if (!key) return { status: 'none', elapsed: 0 };
  if (shown.key !== key) return { status: 'waiting', elapsed: 0 };
  if (shown.past || now - shown.at > totalMs) return { status: 'done', elapsed: totalMs };
  return { status: 'playing', elapsed: Math.max(0, now - shown.at) };
}

/** The latest bonus Star reveal on this TV. */
export function useReveal(state: GameState): Reveal {
  const awards = state.bonusAwards ?? [];
  const award = state.phase === 'finished' ? awards[awards.length - 1] ?? null : null;
  const key = award ? `${state.gameId ?? ''}:${award.id}:${award.at ?? 0}` : null; // a redo after an undo is a new reveal
  const play = usePlayback(key, award?.at, TOTAL_MS);
  const elapsed = play.status === 'playing' ? play.elapsed : null;
  return {
    award, key, elapsed,
    // until this TV has played it, the Star hasn't landed
    flying: play.status === 'waiting' || (elapsed !== null && elapsed < BONUS_REVEAL_MS),
    glowing: elapsed !== null && elapsed >= BONUS_REVEAL_MS,
  };
}

// ── The flying Star ──────────────────────────────────────────────────────────

type Pt = { x: number; y: number };
const HOVER = 40; // how high the Star hovers above a card's Star count

// Points are in the display's zoomed layout (DisplayFrame): screen pixels ÷ zoom.
function spot(): Pt {
  const z = displayZoom();
  return { x: window.innerWidth / 2 / z, y: window.innerHeight * 0.34 / z };
}
function target(playerId: string): Pt {
  const el = document.querySelector(`[data-star-for="${playerId}"]`) ?? document.querySelector(`[data-player="${playerId}"]`);
  if (!el) return spot();
  const r = el.getBoundingClientRect();
  const z = displayZoom();
  return { x: (r.left + r.width / 2) / z, y: (r.top + r.height / 2) / z };
}
const ease = (f: number) => (f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
function between(a: Pt, b: Pt, f: number, arc: number): Pt {
  const e = ease(Math.min(1, Math.max(0, f)));
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * e) * arc };
}

export function StarFlyer({ state, reveal }: { state: GameState; reveal: Reveal }) {
  const { award, key, elapsed } = reveal;
  if (!award || !key || elapsed === null) return null;

  const winners = award.winners;
  const ranked = Object.values(state.players).sort((a, b) => bonusScore(state, award.id, b.id) - bonusScore(state, award.id, a.id));
  const losers = ranked.filter(p => !winners.includes(p.id)).slice(0, Math.max(0, 3 - winners.length)).map(p => p.id);
  const decoys = flyDecoys(key, losers);

  const t = elapsed;
  const finalStart = FLY_INTRO_MS + FLY_HOPS * FLY_HOP_MS;
  const hopStart = FLY_INTRO_MS + (FLY_HOPS - decoys.length) * FLY_HOP_MS;
  const stars: Array<{ p: Pt; scale: number; opacity: number }> = [];

  if (t < BONUS_REVEAL_MS) {
    // Resting points: the spot, then hovering just above each decoy's Star count.
    // Each hop flies exactly from one resting point to the next, and the gentle
    // bob fades to nothing at both ends of every rest, so nothing ever snaps.
    const rest = (i: number): Pt => {
      if (i < 0) return spot();
      const p = target(decoys[i]);
      return { x: p.x, y: p.y - HOVER };
    };
    const bob = (t0: number, t1: number) => {
      const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      return Math.sin(t / 220) * 8 * Math.sin(Math.PI * f);
    };
    const move = FLY_HOP_MS * 0.65;
    let at: Pt;
    if (t < hopStart || decoys.length === 0) {
      const p = rest(-1);
      at = { x: p.x, y: p.y + bob(0, Math.min(hopStart, finalStart)) };
    } else {
      const i = Math.min(decoys.length - 1, Math.floor((t - hopStart) / FLY_HOP_MS));
      const s0 = hopStart + i * FLY_HOP_MS;
      if (t < s0 + move) {
        at = between(rest(i - 1), rest(i), (t - s0) / move, 90);
      } else {
        const p = rest(i);
        at = { x: p.x, y: p.y + bob(s0 + move, s0 + FLY_HOP_MS) };
      }
    }
    const intro = Math.min(1, t / 350);
    if (t < finalStart) {
      stars.push({ p: at, scale: intro, opacity: 1 });
    } else if (winners.length === 0) {
      stars.push({ p: rest(decoys.length - 1), scale: 1, opacity: 1 - (t - finalStart) / FLY_FINAL_MS }); // nobody: it fades away
    } else {
      const from = rest(decoys.length - 1);
      const f = (t - finalStart) / FLY_FINAL_MS;
      for (const w of winners) stars.push({ p: between(from, target(w), f, 140), scale: 1 - 0.55 * ease(f), opacity: 1 });
    }
  }

  const landed = t >= BONUS_REVEAL_MS && t < BONUS_REVEAL_MS + 1600;
  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      {stars.map((s, i) => (
        <div key={i} className="absolute"
          style={{
            left: s.p.x, top: s.p.y, opacity: s.opacity, fontSize: 96, lineHeight: 1,
            transform: `translate(-50%, -50%) scale(${s.scale})`,
            filter: 'drop-shadow(0 0 24px rgba(212,169,62,0.9))', willChange: 'transform, left, top',
          }}>
          ⭐
        </div>
      ))}
      {landed && winners.map(w => {
        const p = target(w);
        return (
          <div key={w} className="absolute cc-plus-one text-3xl font-black"
            style={{ left: p.x, top: p.y - 20, color: '#d4a93e', textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>
            +1 ⭐
          </div>
        );
      })}
    </div>
  );
}
