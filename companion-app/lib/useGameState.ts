'use client';
// React hook that provides the live game state to any component.
// 1. Fetches the current state from GET /api/state on mount.
// 2. Subscribes to Supabase Realtime changes on the game_state table
//    so every browser updates automatically when any action is dispatched.
// 3. Fetches again when it (re)connects, when the page comes back on screen,
//    and every resyncMs, so a missed live update never leaves a screen stale.
//    A live update that arrives without the state (e.g. cut off) fetches it at once.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { noteServerDate } from './serverClock';
import type { GameState } from './game.types';

// How often to re-check the server in case a live update was missed.
const RESYNC_MS = 15000;

// The last state this browser tab has seen. A page opened from another one (the
// numpad from the player page and back) shows it at once instead of a loading
// screen, then catches up as usual.
let lastState: GameState | null = null;

/** Keep a state the server just sent back (e.g. after an action), for the next page. */
export function rememberState(s: GameState | null | undefined) {
  if (s) lastState = s;
}

export function useGameState(resyncMs: number = RESYNC_MS) {
  const [state, setStateRaw] = useState<GameState | null>(lastState);
  const [loading, setLoading] = useState(lastState === null);
  const setState = (s: GameState) => { lastState = s; setStateRaw(s); };
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = 0;       // bumps on every live update
    let closed = false;

    // Fetch the whole state. A live update that arrives while this is on its
    // way is newer, so the fetched one is then dropped.
    function refetch() {
      const seenAt = live;
      fetch('/api/state', { cache: 'no-store' })
        .then(r => { noteServerDate(r.headers.get('date')); return r.json(); })
        .then((s: GameState) => {
          if (closed) return;
          if (live === seenAt) setState(s);
          setLoading(false);
        })
        .catch(() => { if (!closed) { setError('Could not load game state'); setLoading(false); } });
    }
    refetch();

    // Each subscription gets its own channel name, so a quick unmount and
    // remount (or a code reload in development) never reuses a closing channel.
    const name = `game-state-${Math.random().toString(36).slice(2)}`;
    const channel = supabase
      .channel(name)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'game_state', filter: 'id=eq.1' }, (payload: any) => {
        const incoming = payload.new?.store?.current;
        if (incoming) { live++; setState(incoming); } else refetch();
      })
      // (Re)connected, e.g. after a phone woke up: catch up on what was missed
      .subscribe(status => { if (status === 'SUBSCRIBED') refetch(); });

    function onVisible() { if (document.visibilityState === 'visible') refetch(); }
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refetch);
    const timer = setInterval(refetch, resyncMs);

    return () => {
      closed = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refetch);
      supabase.removeChannel(channel);
    };
  }, [resyncMs]);

  return { state, loading, error };
}

// Helper hook for a player's own view.
// token is unused but kept so callers have a stable signature.
export function usePlayer(_token: string | null, playerId: string | null) {
  const { state, loading, error } = useGameState();

  const player = state && playerId ? state.players[playerId] : null;
  const isMyTurn = state && playerId
    ? state.turnOrder[state.turnIndex] === playerId
    : false;

  return { state, player, playerId, isMyTurn, loading, error };
}
