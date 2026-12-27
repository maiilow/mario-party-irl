'use client';
// The TV (`/display`) before the game starts: who has joined so far, and where
// to join. Nothing to tap here; guests join on their phones at `/`.
import { useEffect, useState } from 'react';
import { GUESTS } from '@/lib/game.config';
import { Avatar, PlayerAvatar } from '../PlayerAvatar';
import type { GameState } from '@/lib/game.types';

export default function LobbyDisplay({ state }: { state: GameState }) {
  // The address guests type on their phone: this site's own host, without /display.
  const [joinAt, setJoinAt] = useState('');
  useEffect(() => setJoinAt(window.location.host), []);

  const players = Object.values(state.players);
  const byName = new Map(players.map(p => [p.realName, p]));
  const joined = players.length;
  const everyone = joined >= GUESTS.length;

  return (
    <div className="min-h-screen flex flex-col px-16 py-12" style={{ background: '#1b2745' }}>
      <div className="flex items-end justify-between gap-8 mb-10">
        <div>
          <h1 className="text-7xl font-black" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
          <p className="text-3xl font-bold text-white/70 mt-3">
            {everyone ? 'Everyone is in. The game starts soon!' : 'Join on your phone:'}{' '}
            {!everyone && joinAt && <span className="font-black text-white">{joinAt}</span>}
          </p>
        </div>
        <span className="px-8 py-3 rounded-full font-black text-3xl shrink-0" style={{ background: '#0f1830', color: 'white' }}>
          {joined} of {GUESTS.length} joined
        </span>
      </div>

      <div className="flex-1 grid grid-cols-5 gap-6 content-center">
        {GUESTS.map(g => {
          const p = byName.get(g);
          return (
            <div key={g}
              className={`cc-card flex flex-col items-center gap-3 py-7 px-4 ${p ? 'cc-pop' : ''}`}
              style={{ background: p ? '#223060' : '#18223f', color: 'white' }}>
              <div style={{ opacity: p ? 1 : 0.3 }}>
                {p
                  ? <PlayerAvatar player={p} size={150} ring={4} />
                  : <Avatar realName={g} character={g} color="#5b6684" size={150} ring={4} />}
              </div>
              <div className="font-black text-4xl leading-tight truncate max-w-full" style={{ opacity: p ? 1 : 0.35 }}>{g}</div>
              <div className="text-2xl font-bold truncate max-w-full" style={{ opacity: p ? 0.7 : 0.3 }}>
                {p ? p.character : 'not joined yet'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
