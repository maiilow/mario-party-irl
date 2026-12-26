'use client';
// The TV's bonus Star reveal: the top players race up their tracks to the Star.
// Starts when the TV page is on screen, so a TV tab in the background still
// shows the whole race when it comes back.
import { useEffect, useState } from 'react';
import { BONUS_STARS } from '@/lib/game.config';
import { bonusScore } from '@/lib/reducer';
import type { GameState, Player } from '@/lib/game.types';
import { RACE_INTRO_MS, RACE_RESULT_MS, RACE_RUN_MS, raceKeyframes, raceProgress } from '@/lib/bonusRace';

const TOTAL_MS = RACE_INTRO_MS + RACE_RUN_MS + RACE_RESULT_MS;
const RACERS = 3;
const AVATAR = 96;

function Racer({ player, glow }: { player: Player; glow: boolean }) {
  return (
    <div className="cc-avatar font-black text-white"
      style={{
        width: AVATAR, height: AVATAR, fontSize: AVATAR * 0.42, background: player.color,
        boxShadow: glow ? '0 0 0 6px #d4a93e, 0 0 40px 10px rgba(212,169,62,0.7)' : '0 6px 0 rgba(0,0,0,0.25)',
      }}>
      {player.character[0].toUpperCase()}
    </div>
  );
}

export default function BonusRace({ state }: { state: GameState }) {
  const awards = state.bonusAwards ?? [];
  const award = awards[awards.length - 1];
  const key = award ? `${state.gameId ?? ''}:${award.id}:${award.at ?? 0}` : null; // a redo after an undo is a new reveal

  // A reveal from before this page opened is old news; a new one is raced from
  // the moment this page is on screen.
  const [shown, setShown] = useState<{ key: string | null; at: number }>(() => ({
    key: award && Date.now() - (award.at ?? 0) > TOTAL_MS ? key : null,
    at: 0,
  }));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Every screen frame (smooth movement); browsers pause this in hidden tabs
    let raf = 0;
    function tick() {
      const t = Date.now();
      setNow(t);
      if (document.visibilityState === 'visible') {
        setShown(prev => (key && prev.key !== key ? { key, at: t } : prev));
      }
    }
    function frame() { tick(); raf = requestAnimationFrame(frame); }
    frame();
    const backup = setInterval(tick, 100); // in case frames are throttled
    document.addEventListener('visibilitychange', tick);
    return () => { cancelAnimationFrame(raf); clearInterval(backup); document.removeEventListener('visibilitychange', tick); };
  }, [key]);

  if (!award || shown.key !== key) return null;
  const elapsed = now - shown.at;
  if (elapsed > TOTAL_MS) return null;

  const def = BONUS_STARS.find(b => b.id === award.id)!;
  const number = awards.length;
  const winners = award.winners;
  const players = Object.values(state.players);
  const score = (p: Player) => bonusScore(state, award.id, p.id);
  // The top players for this Star; every winner races even if more than three tie
  const ranked = [...players].sort((a, b) => score(b) - score(a));
  const racers = [
    ...ranked.filter(p => winners.includes(p.id)),
    ...ranked.filter(p => !winners.includes(p.id)),
  ].slice(0, Math.max(RACERS, winners.length));
  // Winners not always in the middle: shuffle lanes by the seed
  const lanes = [...racers].sort((a, b) => (a.id + award.id).localeCompare(b.id + award.id));
  const frames = raceKeyframes(key!, lanes.map(p => p.id), winners);
  const runT = elapsed - RACE_INTRO_MS;
  const finished = runT >= RACE_RUN_MS;
  const winnerNames = winners.map(id => state.players[id]?.realName).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center px-10 py-8" style={{ background: '#1b2745' }}>
      <div className="text-center cc-pop">
        <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>
          Bonus Star {number} of {BONUS_STARS.length}
        </div>
        <div className="text-6xl font-black leading-tight">{def.name}</div>
        <div className="text-2xl font-bold text-white/60">{def.description}</div>
      </div>

      {winners.length === 0 ? (
        <div className="flex-1 flex items-center">
          <div className="text-5xl font-black text-white/70">{elapsed > RACE_INTRO_MS ? 'Nobody qualified this time!' : ''}</div>
        </div>
      ) : (
        <div className="flex-1 w-full flex flex-col items-center mt-4 min-h-0">
          {/* The Star at the finish */}
          <div key={finished ? 'caught' : 'waiting'} className={finished ? 'cc-pop' : ''}
            style={{ fontSize: 110, lineHeight: 1, filter: 'drop-shadow(0 0 30px rgba(212,169,62,0.8))',
              animation: finished ? undefined : 'egg-bob 1.6s ease-in-out infinite' }}>
            ⭐
          </div>
          <div className="flex-1 flex gap-10 min-h-0 mt-2">
            {lanes.map(p => {
              const progress = raceProgress(frames[p.id], runT);
              const won = finished && winners.includes(p.id);
              return (
                <div key={p.id} className="flex flex-col items-center" style={{ width: 160 }}>
                  <div className="relative flex-1 w-full">
                    <div className="absolute left-1/2"
                      style={{ bottom: `calc(${progress} * (100% - ${AVATAR + 16}px) + 8px)`, transform: 'translateX(-50%)', willChange: 'bottom' }}>
                      <Racer player={p} glow={won} />
                    </div>
                  </div>
                  <div className="text-2xl font-black mt-3 truncate max-w-full">{p.realName}</div>
                  <div className="text-lg font-bold" style={{ color: won ? '#d4a93e' : 'rgba(255,255,255,0.5)', visibility: finished ? 'visible' : 'hidden' }}>
                    {score(p)} {def.unit}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="h-24 flex items-center">
        {finished && winners.length > 0 && (
          <div className="cc-pop text-5xl font-black text-center">
            🎉 {winnerNames.join(' & ')} {winnerNames.length > 1 ? 'win' : 'wins'} the {def.name}!
          </div>
        )}
        {!finished && elapsed < RACE_INTRO_MS && winners.length > 0 && (
          <div className="text-3xl font-black text-white/70">Who will catch it?</div>
        )}
      </div>
    </div>
  );
}
