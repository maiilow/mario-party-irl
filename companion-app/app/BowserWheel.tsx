'use client';
// TV: from round CONFIG.bowserSleepRounds + 1, a landing on Bowser's space spins
// the Bowser wheel. The server has already drawn the result (state.bowserSpin);
// the wheel spins for bowserWheelSpinSeconds, stops on it, and shows it for
// bowserWheelResultSeconds. Segments are sized by each outcome's chance.
import { useEffect, useState } from 'react';
import { BOWSER_WHEEL, CONFIG } from '@/lib/game.config';
import type { GameState } from '@/lib/game.types';
import { PlayerAvatar } from './PlayerAvatar';
import { serverNow } from '@/lib/serverClock';
import { playBowserResult, playWheelClicks, wheelClickTimes } from '@/lib/sound';

const SPIN_MS = CONFIG.bowserWheelSpinSeconds * 1000;
const SHOW_MS = SPIN_MS + CONFIG.bowserWheelResultSeconds * 1000;
const COLORS = ['#7a1f2b', '#3b2a6b', '#a3471c', '#24324f', '#8a2a5c', '#4a3a12'];
const R = 230; // wheel radius in SVG units
const EASING: [number, number, number, number] = [0.12, 0.8, 0.2, 1];

/** Each outcome's slice of the wheel, in degrees clockwise from the top. */
const SLICES = (() => {
  const total = BOWSER_WHEEL.reduce((n, e) => n + e.weight, 0);
  let start = 0;
  return BOWSER_WHEEL.map((e, i) => {
    const size = (e.weight / total) * 360;
    const slice = { ...e, start, size, color: COLORS[i % COLORS.length] };
    start += size;
    return slice;
  });
})();

function point(deg: number, r: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
}

function slicePath(start: number, size: number) {
  const [x1, y1] = point(start, R);
  const [x2, y2] = point(start + size, R);
  return `M 0 0 L ${x1} ${y1} A ${R} ${R} 0 ${size > 180 ? 1 : 0} 1 ${x2} ${y2} Z`;
}

/** compact: the lander's phone (portrait, no sound); otherwise the public screen. */
export function BowserWheelOverlay({ state, compact = false }: { state: GameState; compact?: boolean }) {
  const spin = state.bowserSpin;
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!spin) return;
    const t = setInterval(() => setNow(serverNow()), 200);
    return () => clearInterval(t);
  }, [spin]);
  if (!spin || now - spin.at >= SHOW_MS || now < spin.at - 5000) return null;
  // keyed by the spin, so a new landing starts a new wheel
  return <Wheel key={spin.at} state={state} spin={spin} now={now} compact={compact} />;
}

function Wheel({ state, spin, now, compact }: { state: GameState; spin: NonNullable<GameState['bowserSpin']>; now: number; compact: boolean }) {
  const slice = SLICES.find(s => s.id === spin.eventId) ?? SLICES[0];
  // Land somewhere inside the slice (not always its middle), after six full turns
  const offset = ((spin.at % 1000) / 1000 - 0.5) * slice.size * 0.6;
  const final = 360 * 6 + (360 - (slice.start + slice.size / 2 + offset));
  const elapsed = now - spin.at;
  const [rotation, setRotation] = useState(() => (elapsed >= SPIN_MS ? final : 0));
  const [duration] = useState(() => Math.max(0, SPIN_MS - elapsed));
  useEffect(() => {
    const f = requestAnimationFrame(() => setRotation(final));
    return () => cancelAnimationFrame(f);
  }, [final]);
  // Sound (if the TV has it on): a click as each slice edge passes the pointer, then a sting when it stops.
  // Only for a spin still turning when the wheel appears.
  useEffect(() => {
    if (!duration || compact) return;
    playWheelClicks(wheelClickTimes(final, duration, SLICES.map(sl => sl.start), EASING));
    playBowserResult(duration / 1000);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per spin (the component is keyed by it)
  }, []);

  const stopped = elapsed >= SPIN_MS;
  const player = state.players[spin.playerId];
  // What the spin did to each player (its popups), shown once the wheel stops
  const effects = (state.changes ?? [])
    .filter(c => c.bowserSpin && Math.abs(c.timestamp - spin.at) < 3000 && (c.coins || c.stars))
    .map(c => ({ player: state.players[c.playerId], coins: c.coins, stars: c.stars }))
    .filter(e => e.player);

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${compact ? 'flex-col gap-5 p-5' : 'gap-16 p-10'}`} style={{ background: 'rgba(20,8,32,0.95)' }}>
      <div className="relative shrink-0" style={compact ? { width: 'min(82vw, 46vh)', height: 'min(82vw, 46vh)' } : { width: '56vh', height: '56vh' }}>
        <svg viewBox={`${-R - 12} ${-R - 12} ${2 * R + 24} ${2 * R + 24}`} className="w-full h-full">
          <circle r={R + 8} fill="#d4a93e" />
          <g style={{ transform: `rotate(${rotation}deg)`, transition: duration ? `transform ${duration}ms cubic-bezier(${EASING.join(', ')})` : undefined }}>
            {SLICES.map(s => {
              const [tx, ty] = point(s.start + s.size / 2, R * 0.6);
              return (
                <g key={s.id}>
                  <path d={slicePath(s.start, s.size)} fill={s.color} stroke="#1b1022" strokeWidth={3} />
                  <text x={tx} y={ty} fill="white" fontSize={s.name.length > 13 ? 16 : 20} fontWeight={900} textAnchor="middle" dominantBaseline="middle"
                    transform={`rotate(${s.start + s.size / 2 - 90} ${tx} ${ty})`}>
                    {s.name}
                  </text>
                </g>
              );
            })}
          </g>
          <circle r={34} fill="#1b1022" stroke="#d4a93e" strokeWidth={5} />
          <text y={3} fontSize={34} textAnchor="middle" dominantBaseline="middle">🔥</text>
        </svg>
        {/* The pointer at the top */}
        <div className="absolute left-1/2 -translate-x-1/2" style={{ top: '-2.2vh', width: 0, height: 0,
          borderLeft: '2.2vh solid transparent', borderRight: '2.2vh solid transparent', borderTop: '4.4vh solid #fbf1dc',
          filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.5))' }} />
      </div>

      <div className={compact ? 'w-full max-w-sm flex flex-col gap-3 text-center' : 'max-w-xl flex flex-col gap-6'}>
        {!compact && <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#9b4de0' }}>🔥 Bowser space</div>}
        {player && !compact && (
          <div className="flex items-center gap-4 text-4xl font-black leading-tight">
            <PlayerAvatar player={player} size={64} />
            <span>{player.realName} landed on Bowser!</span>
          </div>
        )}
        {compact && <div className="text-2xl font-black">🔥 You landed on Bowser!</div>}
        {stopped && compact ? (
          <div key="result" className="cc-card cc-pop px-5 py-4" style={{ background: '#2d1f45', color: 'white', outline: '2px solid rgba(155,77,224,0.7)' }}>
            <div className="text-3xl font-black" style={{ color: '#d4a93e' }}>{slice.name}</div>
            <div className="text-base font-bold mt-1 text-white/80">{slice.description}</div>
          </div>
        ) : stopped ? (
          <div key="result" className="cc-card cc-pop px-10 py-8" style={{ background: '#2d1f45', color: 'white', outline: '2px solid rgba(155,77,224,0.7)' }}>
            <div className="text-5xl font-black" style={{ color: '#d4a93e' }}>{slice.name}</div>
            <div className="text-2xl font-bold mt-3 text-white/80">{slice.description}</div>
            {effects.length > 0 && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 mt-5">
                {effects.map(e => (
                  <span key={e.player.id} className="flex items-center gap-2 text-xl font-black">
                    <PlayerAvatar player={e.player} size={30} />
                    {e.player.realName}
                    <span style={{ color: e.coins + e.stars > 0 ? '#7fd37f' : '#e87a7a' }}>
                      {e.stars ? `${e.stars > 0 ? '+' : '−'}${Math.abs(e.stars)} ⭐ ` : ''}
                      {e.coins ? `${e.coins > 0 ? '+' : '−'}${Math.abs(e.coins)} 🪙` : ''}
                    </span>
                  </span>
                ))}
              </div>
            )}
            {effects.length === 0 && <div className="text-xl font-bold mt-4 text-white/60">No coins changed hands.</div>}
          </div>
        ) : (
          <div className={`${compact ? 'text-xl' : 'text-4xl'} font-black text-white/70`}>The wheel is spinning…</div>
        )}
      </div>
    </div>
  );
}
