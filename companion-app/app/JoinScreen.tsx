'use client';
// Lobby screen at `/`: players pick a character, pick their name and get their
// own player link. On the TV the same screen shows who has joined so far.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CHARACTERS, GUESTS } from '@/lib/game.config';
import type { GameState } from '@/lib/game.types';

// This browser's own player, remembered after joining.
const STORAGE_KEY = 'rtm-player';
type Saved = { token: string; playerId: string; gameId?: string | null };

function readSaved(): Saved | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

// Dark letters on light character colours (Toad, Boo, Rosalina…), white on the rest.
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? '#1b2745' : '#ffffff';
}

function Badge({ name, color, size }: { name: string; color: string; size: number }) {
  return (
    <div
      className="cc-avatar font-black shrink-0"
      style={{
        width: size, height: size, fontSize: size * 0.42, background: color, color: textOn(color),
        boxShadow: color.toUpperCase() === '#FAFAFA' || color.toUpperCase() === '#E8E8E8' ? 'inset 0 0 0 2px rgba(27,39,69,0.15)' : undefined,
      }}
    >
      {name[0]}
    </div>
  );
}

export default function JoinScreen({ state }: { state: GameState }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Only mounted in the browser, after the game state has loaded, so localStorage is there.
  const [saved, setSaved] = useState<Saved | null>(readSaved);

  // Ignore a saved player from another game (e.g. after the host reset it).
  const me = saved && state.players[saved.playerId] && (saved.gameId ?? null) === (state.gameId ?? null) ? saved : null;
  const mePlayer = me ? state.players[me.playerId] : null;

  // If someone else takes the character this phone had picked, drop the pick.
  const pickedChar = CHARACTERS.find(c => c.id === picked && !state.players[c.id]) ?? null;

  const joinedCount = Object.keys(state.players).length;
  const joinedNames = new Set(Object.values(state.players).map(p => p.realName));
  // Drop the picked name if someone else joins with it first.
  const pickedName = name && !joinedNames.has(name) ? name : '';
  const canJoin = !!pickedChar && !!pickedName && !busy;

  async function join() {
    if (!pickedChar) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character: pickedChar.id, realName: pickedName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not join');
      const mine: Saved = { token: data.token, playerId: data.playerId, gameId: data.gameId };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mine));
      router.push(`/play/${data.token}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function forgetMe() {
    localStorage.removeItem(STORAGE_KEY);
    setSaved(null);
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#1b2745' }}>
      <div className="w-full max-w-5xl mx-auto px-5 pt-8 pb-40 sm:pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-2 mb-6">
          <div>
            <h1 className="text-3xl sm:text-5xl font-black" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
            <p className="font-bold text-white/60 mt-1 sm:text-lg">
              {mePlayer ? 'You’re in. The game starts soon.' : 'Pick your character and your name.'}
            </p>
          </div>
          <span className="px-4 py-1.5 rounded-full font-black text-sm sm:text-base" style={{ background: '#0f1830' }}>
            {joinedCount} of {GUESTS.length} joined
          </span>
        </div>

        {/* Already joined on this phone */}
        {mePlayer && me && (
          <div className="cc-card cc-pop p-4 mb-6 flex items-center gap-4" style={{ background: '#fbf1dc', color: '#1b2745' }}>
            <Badge name={mePlayer.character} color={mePlayer.color} size={48} />
            <div className="flex-1 min-w-0">
              <div className="font-black text-lg leading-tight truncate">{mePlayer.realName}</div>
              <div className="text-sm font-bold opacity-60">{mePlayer.character}</div>
            </div>
            <button onClick={() => router.push(`/play/${me.token}`)} className="cc-btn px-5 py-3 text-base">
              Open my page
            </button>
          </div>
        )}

        {/* Character grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {CHARACTERS.map(c => {
            const holder = state.players[c.id];
            const isPicked = pickedChar?.id === c.id;
            const selectable = !holder && !mePlayer;
            return (
              <button
                key={c.id}
                disabled={!selectable}
                onClick={() => { setPicked(c.id); setError(''); }}
                className="cc-card flex items-center gap-3 p-3 text-left transition-transform active:scale-[0.98]"
                style={{
                  background: isPicked ? '#fbf1dc' : holder ? '#18223f' : '#223060',
                  color: isPicked ? '#1b2745' : 'white',
                  outline: isPicked ? '3px solid #d4a93e' : 'none',
                  cursor: selectable ? 'pointer' : 'default',
                }}
              >
                <div style={{ opacity: holder ? 0.45 : 1 }}>
                  <Badge name={c.name} color={c.color} size={40} />
                </div>
                <div className="min-w-0">
                  <div className="font-black leading-tight truncate" style={{ opacity: holder ? 0.45 : 1 }}>{c.name}</div>
                  <div className="text-xs font-bold truncate" style={{ opacity: holder ? 0.9 : 0.5 }}>
                    {holder ? holder.realName : 'Free'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Name + join, pinned to the bottom on phones */}
      {!mePlayer && (
        <div className="fixed sm:static bottom-0 inset-x-0 px-5 pt-4 pb-6 sm:pb-12"
          style={{ background: 'linear-gradient(to top, #1b2745 75%, rgba(27,39,69,0))' }}>
          <div className="w-full max-w-md mx-auto flex flex-col gap-3">
            <select
              value={pickedName}
              onChange={e => { setName(e.target.value); setError(''); }}
              className="w-full px-4 py-3.5 rounded-2xl font-bold text-lg text-white appearance-none"
              style={{ background: '#2d3f7a', border: 'none', outline: 'none', color: pickedName ? 'white' : 'rgba(255,255,255,0.5)' }}
            >
              <option value="" disabled>Who are you?</option>
              {GUESTS.map(g => (
                <option key={g} value={g} disabled={joinedNames.has(g)}>
                  {g}{joinedNames.has(g) ? ' (joined)' : ''}
                </option>
              ))}
            </select>
            {error && <p className="text-center text-sm font-bold" style={{ color: '#e05252' }}>{error}</p>}
            <button disabled={!canJoin} onClick={join} className="cc-btn py-4 text-lg">
              {busy ? 'Joining…' : pickedChar ? `Join as ${pickedChar.name}` : 'Pick a character'}
            </button>
          </div>
        </div>
      )}

      {mePlayer && (
        <p className="text-center text-xs font-bold text-white/40 pb-8">
          Not you?{' '}
          <button onClick={forgetMe} className="underline">Join with another character</button>
        </p>
      )}
    </div>
  );
}
