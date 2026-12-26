'use client';
// The TV's bonus Star reveal on the leaderboard: a Star appears, hops over the
// top candidates' cards, then flies to the winner, whose Star count goes up.
import { useEffect, useRef, useState } from 'react';
import { bonusScore } from '@/lib/reducer';
import type { BonusAward, GameState } from '@/lib/game.types';
import {
  BONUS_RESULT_MS, BONUS_REVEAL_MS, FLY_FINAL_MS, FLY_HOP_MS, FLY_HOPS, FLY_INTRO_MS, flyDecoys,
} from '@/lib/bonusRace';

const TOTAL_MS = BONUS_REVEAL_MS + BONUS_RESULT_MS;

export interface Reveal {
  award: BonusAward | null;
  key: string | null;
  elapsed: number | null;   // ms since this TV started showing it; null if not showing
  flying: boolean;          // the Star hasn't landed yet
  glowing: boolean;         // landed; the winner's card glows
}

/**
 * Times the latest reveal from when this TV page is on screen. A reveal from
 * before the page opened is old news. Ticks every frame while it plays.
 */
export function useReveal(state: GameState): Reveal {
  const awards = state.bonusAwards ?? [];
  const award = state.phase === 'finished' ? awards[awards.length - 1] ?? null : null;
  const key = award ? `${state.gameId ?? ''}:${award.id}` : null;
  const [shown, setShown] = useState<{ key: string | null; at: number }>(() => ({
    key: award && Date.now() - (award.at ?? 0) > TOTAL_MS ? key : null,
    at: 0,
  }));
  const [now, setNow] = useState(() => Date.now());
  const playing = useRef(false);
  const isPlaying = !!key && shown.key === key && now - shown.at <= TOTAL_MS;
  useEffect(() => { playing.current = isPlaying; }, [isPlaying]);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    function tick(force = false) {
      const t = Date.now();
      // every frame while playing; otherwise a few times a second is plenty
      if (force || playing.current || t - last > 250) { last = t; setNow(t); }
      if (document.visibilityState === 'visible') {
        setShown(prev => (key && prev.key !== key ? { key, at: t } : prev));
      }
    }
    function frame() { tick(); raf = requestAnimationFrame(frame); }
    frame();
    const backup = setInterval(() => tick(true), 100); // in case frames are throttled
    const onVisible = () => tick(true);
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelAnimationFrame(raf); clearInterval(backup); document.removeEventListener('visibilitychange', onVisible); };
  }, [key]);

  const elapsed = key && shown.key === key && now - shown.at <= TOTAL_MS ? Math.max(0, now - shown.at) : null;
  return {
    award, key, elapsed,
    flying: elapsed !== null && elapsed < BONUS_REVEAL_MS,
    glowing: elapsed !== null && elapsed >= BONUS_REVEAL_MS,
  };
}

// ── The flying Star ──────────────────────────────────────────────────────────

type Pt = { x: number; y: number };

function spot(): Pt {
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.34 };
}
function target(playerId: string): Pt {
  const el = document.querySelector(`[data-star-for="${playerId}"]`) ?? document.querySelector(`[data-player="${playerId}"]`);
  if (!el) return spot();
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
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
    // Where the Star is at time t: the spot, then each decoy, then the winners
    let at: Pt = spot();
    const bob = Math.sin(t / 220) * 8;
    if (t < hopStart) {
      at = { x: at.x, y: at.y + bob };
    } else {
      for (let i = 0; i < decoys.length; i++) {
        const s = hopStart + i * FLY_HOP_MS;
        const from = i === 0 ? spot() : target(decoys[i - 1]);
        const to = target(decoys[i]);
        if (t >= s) at = t < s + FLY_HOP_MS * 0.65 ? between(from, to, (t - s) / (FLY_HOP_MS * 0.65), 90) : { x: to.x, y: to.y - 40 + bob };
      }
    }
    const intro = Math.min(1, t / 350);
    if (t < finalStart) {
      stars.push({ p: { x: at.x, y: decoys.length && t >= hopStart + FLY_HOP_MS * 0.65 ? at.y : at.y }, scale: intro, opacity: 1 });
    } else if (winners.length === 0) {
      stars.push({ p: at, scale: 1, opacity: 1 - (t - finalStart) / FLY_FINAL_MS }); // nobody: it fades away
    } else {
      const from = decoys.length ? { ...target(decoys[decoys.length - 1]), y: target(decoys[decoys.length - 1]).y - 40 } : spot();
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
