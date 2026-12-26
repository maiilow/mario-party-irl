'use client';
// Lobby screen at `/`, in two steps: first pick who you are (the guest list, with
// photos), then pick a character; you then get your own player link. On the TV
// the same screen shows who has joined so far.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CHARACTERS, GUESTS } from '@/lib/game.config';
import { Avatar, PlayerAvatar } from './PlayerAvatar';
import { STORAGE_KEY, readSavedPlayer, rejoinAs, rejoinQuestion, savePlayer, type SavedPlayer } from '@/lib/playerLink';
import type { GameState } from '@/lib/game.types';

export default function JoinScreen({ state }: { state: GameState }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Only mounted in the browser, after the game state has loaded, so localStorage is there.
  const [saved, setSaved] = useState<SavedPlayer | null>(readSavedPlayer);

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
      savePlayer({ token: data.token, playerId: data.playerId, gameId: data.gameId });
      router.push(`/play/${data.token}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  // A guest who already joined (lost link, other phone) taps their own photo.
  async function rejoin(realName: string) {
    if (!confirm(rejoinQuestion(realName))) return;
    setBusy(true);
    setError('');
    try {
      router.push(`/play/${await rejoinAs(realName)}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function forgetMe() {
    localStorage.removeItem(STORAGE_KEY);
    setSaved(null);
  }

  const step: 'who' | 'character' = pickedName ? 'character' : 'who';

  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#1b2745' }}>
      <div className="w-full max-w-5xl mx-auto px-5 pt-8 pb-40 sm:pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-2 mb-6">
          <div>
            <h1 className="text-3xl sm:text-5xl font-black" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
            <p className="font-bold text-white/60 mt-1 sm:text-lg">
              {mePlayer ? 'You’re in. The game starts soon.'
                : step === 'who' ? 'Step 1 of 2: who are you?' : 'Step 2 of 2: pick your character.'}
            </p>
          </div>
          <span className="px-4 py-1.5 rounded-full font-black text-sm sm:text-base" style={{ background: '#0f1830' }}>
            {joinedCount} of {GUESTS.length} joined
          </span>
        </div>

        {/* Already joined on this phone */}
        {mePlayer && me && (
          <div className="cc-card cc-pop p-4 mb-6 flex items-center gap-4" style={{ background: '#fbf1dc', color: '#1b2745' }}>
            <PlayerAvatar player={mePlayer} size={56} />
            <div className="flex-1 min-w-0">
              <div className="font-black text-lg leading-tight truncate">{mePlayer.realName}</div>
              <div className="text-sm font-bold opacity-60">{mePlayer.character}</div>
            </div>
            <button onClick={() => router.push(`/play/${me.token}`)} className="cc-btn px-5 py-3 text-base">
              Open my page
            </button>
          </div>
        )}

        {/* Step 1: who are you (also what the TV shows in the lobby) */}
        {(step === 'who' || mePlayer) && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {GUESTS.map(g => {
              const player = Object.values(state.players).find(p => p.realName === g);
              const selectable = !mePlayer && !busy;
              return (
                <button
                  key={g}
                  disabled={!selectable}
                  onClick={() => player ? rejoin(g) : (setName(g), setPicked(null), setError(''))}
                  className="cc-card flex flex-col items-center gap-2 p-4 transition-transform active:scale-[0.98]"
                  style={{ background: player ? '#18223f' : '#223060', color: 'white', cursor: selectable ? 'pointer' : 'default' }}
                >
                  <div style={{ opacity: player ? 0.55 : 1 }}>
                    {player
                      ? <PlayerAvatar player={player} size={84} />
                      : <Avatar realName={g} character={g} color="#d4a93e" size={84} />}
                  </div>
                  <div className="font-black text-lg leading-tight truncate max-w-full" style={{ opacity: player ? 0.55 : 1 }}>{g}</div>
                  <div className="text-xs font-bold truncate max-w-full" style={{ opacity: player ? 0.9 : 0.5 }}>
                    {player ? (mePlayer ? player.character : `${player.character} · tap if it’s you`) : 'Tap to pick'}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {step === 'who' && error && <p className="text-center font-bold mt-4" style={{ color: '#e05252' }}>{error}</p>}

        {/* Step 2: pick a character */}
        {step === 'character' && !mePlayer && (
          <>
            <div className="cc-card p-3 mb-4 flex items-center gap-3" style={{ background: '#223060' }}>
              <Avatar realName={pickedName} character={pickedChar?.name ?? pickedName}
                color={pickedChar?.color ?? '#d4a93e'} size={52} />
              <div className="flex-1 min-w-0">
                <div className="font-black text-lg leading-tight truncate">{pickedName}</div>
                <div className="text-sm font-bold text-white/50">{pickedChar ? pickedChar.name : 'No character yet'}</div>
              </div>
              <button onClick={() => { setName(''); setPicked(null); setError(''); }}
                className="cc-btn-outline px-4 py-2 rounded-full font-bold text-sm">
                Not me
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {CHARACTERS.map(c => {
                const holder = state.players[c.id];
                const isPicked = pickedChar?.id === c.id;
                const selectable = !holder;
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
                      <Avatar character={c.name} color={c.color} size={40} />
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
          </>
        )}
      </div>

      {/* Join, pinned to the bottom on phones */}
      {step === 'character' && !mePlayer && (
        <div className="fixed sm:static bottom-0 inset-x-0 px-5 pt-4 pb-6 sm:pb-12"
          style={{ background: 'linear-gradient(to top, #1b2745 75%, rgba(27,39,69,0))' }}>
          <div className="w-full max-w-md mx-auto flex flex-col gap-3">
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
          <button onClick={forgetMe} className="underline">Join as someone else</button>
        </p>
      )}
    </div>
  );
}
