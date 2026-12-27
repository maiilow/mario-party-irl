'use client';
// `/` is the guests' page (the TV is `/display`). In the lobby it is the join
// screen. Once the game has started it sends a phone to its own player page,
// or to /rejoin if this phone has no link for this game.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useGameState } from '@/lib/useGameState';
import { readSavedPlayer } from '@/lib/playerLink';
import JoinScreen from './JoinScreen';

export default function GuestHome() {
  const router = useRouter();
  const { state, loading } = useGameState();
  const inLobby = state?.phase === 'lobby';

  useEffect(() => {
    if (!state || state.phase === 'lobby') return;
    const saved = readSavedPlayer();
    const mine = saved && state.players[saved.playerId] && (saved.gameId ?? null) === (state.gameId ?? null);
    router.replace(mine ? `/play/${saved.token}` : '/rejoin');
  }, [state, router]);

  if (!loading && state && inLobby) return <JoinScreen state={state} />;
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#1b2745' }}>
      <div className="text-white/40 font-bold text-xl">Loading…</div>
    </div>
  );
}
