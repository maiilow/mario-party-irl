'use client';
// React hook that provides the live game state to any component.
// 1. Fetches the current state from GET /api/state on mount.
// 2. Subscribes to Supabase Realtime changes on the game_state table
//    so every browser updates automatically when any action is dispatched.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { GameState } from './game.types';

export function useGameState() {
  const [state, setState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/state')
      .then(r => r.json())
      .then((s: GameState) => { setState(s); setLoading(false); })
      .catch(() => { setError('Could not load game state'); setLoading(false); });

    const channel = supabase
      .channel('game-state')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'game_state', filter: 'id=eq.1' }, (payload: any) => {
        const incoming = payload.new?.store?.current;
        if (incoming) setState(incoming);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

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
