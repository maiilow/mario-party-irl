'use client';

import { useState, useEffect, useRef } from 'react';
import { usePlayer } from '@/lib/useGameState';
import { ITEMS } from '@/lib/game.config';
import type { ItemId } from '@/lib/game.types';

type Tab = 'home' | 'items' | 'leaderboard';

function useCountUp(value: number, duration = 500) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    const to = value;
    prev.current = value;
    if (from === to) return;
    const start = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return display;
}

export default function PlayerView({ token, playerId }: { token: string; playerId: string }) {
  const { state, player, isMyTurn, loading, error } = usePlayer(token, playerId);
  const [tab, setTab] = useState<Tab>('home');
  const coins = useCountUp(player?.coins ?? 0);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-ink/50 font-medium">Loading…</p>
      </div>
    );
  }

  if (error || !state || !player) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <p className="text-sauce font-bold text-center">{error ?? 'Player not found'}</p>
      </div>
    );
  }

  const allPlayers = Object.values(state.players).sort((a, b) => b.stars - a.stars || b.coins - a.coins);

  return (
    <div className="min-h-screen pb-24 text-ink">
      <header className="bg-tan px-4 pt-5 pb-5 rounded-b-3xl shadow-lg">
        <div className="mp-card bg-cream max-w-md mx-auto flex items-center justify-center gap-2 py-3 rounded-full">
          <span className="w-2.5 h-2.5 rounded-full bg-forest" />
          <span className="text-xl font-bold text-ink tracking-tight">Countdown Cove</span>
          <span className="w-2.5 h-2.5 rounded-full bg-sauce" />
        </div>
      </header>

      <div className="p-4 max-w-md mx-auto">
        {tab === 'home' && (
          <div className="space-y-4">
            {isMyTurn && (
              <div className="mp-card bg-sauce text-ink text-center py-3 font-bold text-lg animate-pulse">
                Your turn!
              </div>
            )}
            <div className="flex flex-col items-center pt-4 pb-2">
              <div
                className="w-28 h-28 rounded-full flex items-center justify-center text-6xl font-bold mb-3 text-white ring-4 ring-cream shadow-lg"
                style={{ backgroundColor: player.color }}
              >
                {player.character[0]}
              </div>
              <div className="text-3xl font-bold">{player.realName}</div>
              <div className="text-sm text-ink/60 mt-1 font-medium">{player.character}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="mp-card bg-cream p-5 text-center text-ink">
                <div className="text-5xl font-bold tabular-nums">{coins}</div>
                <div className="text-sm mt-1 font-bold text-tan">🪙 Coins</div>
              </div>
              <div className="mp-card bg-cream p-5 text-center text-ink">
                <div className="text-5xl font-bold tabular-nums">{player.stars}</div>
                <div className="text-sm mt-1 font-bold text-ink">⭐ Stars</div>
              </div>
            </div>
            <div className="mp-card bg-cream p-4 text-sm text-ink/60 text-center font-medium">
              Round {state.round} · Space {player.space ?? '—'}
            </div>
          </div>
        )}

        {tab === 'items' && (
          <div className="pt-2">
            <h2 className="text-2xl font-bold mb-4">Items ({player.items.length}/3)</h2>
            {player.items.length === 0 ? (
              <div className="text-center pt-16 text-ink/50">
                <div className="text-6xl mb-3">🎒</div>
                <p className="font-medium">No items yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {player.items.map((itemId: ItemId, i: number) => {
                  const def = ITEMS[itemId];
                  return (
                    <div key={i} className="mp-card bg-cream p-4 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-lg">{def.name}</div>
                        <div className="text-sm text-ink/60 mt-0.5 font-medium">{def.effect}</div>
                      </div>
                      {itemId === 'superShield' && (
                        <span className="text-xs text-ink shrink-0 bg-sauce rounded-full px-3 py-2 font-bold">AUTO 🛡️</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'leaderboard' && (
          <div className="pt-2">
            <h2 className="text-2xl font-bold mb-4">Leaderboard</h2>
            <div className="space-y-2">
              {allPlayers.map((p, i) => (
                <div key={p.id}
                  className={`mp-card flex items-center gap-3 p-3 ${p.id === playerId ? 'bg-sauce text-ink' : 'bg-cream text-ink'}`}>
                  <div className="w-8 text-center font-bold text-lg">
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                  </div>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0 text-white ring-2 ring-white"
                    style={{ backgroundColor: p.color }}>
                    {p.character[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold truncate">{p.realName}</div>
                    <div className="text-xs opacity-60 font-medium">{p.character}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold">{p.stars}⭐</div>
                    <div className="text-xs opacity-60">{p.coins}🪙</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto px-3 pb-3">
        <div className="mp-card bg-cream flex rounded-full p-1.5">
          {([
            { id: 'home' as Tab, label: 'Home', icon: '🏠' },
            { id: 'items' as Tab, label: 'Items', icon: '🎒' },
            { id: 'leaderboard' as Tab, label: 'Board', icon: '🏆' },
          ]).map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-xs font-bold rounded-full transition-all ${tab === t.id ? 'bg-sauce text-ink' : 'text-ink/45'}`}>
              <span className="text-xl">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
