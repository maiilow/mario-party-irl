// Server-side database helpers — uses the service-role key, never sent to the browser.
// All API routes import from here; no component should import this directly.
import { createClient } from '@supabase/supabase-js';
import { initialStore } from './reducer';
import type { GameStore } from './game.types';

function serverClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_KEY!,
  );
}

export async function loadStore(): Promise<GameStore> {
  const { data } = await serverClient()
    .from('game_state')
    .select('store')
    .eq('id', 1)
    .single();

  if (!data?.store?.current) return initialStore();
  return data.store as GameStore;
}

export async function saveStore(store: GameStore): Promise<void> {
  await serverClient()
    .from('game_state')
    .upsert({ id: 1, store, updated_at: new Date().toISOString() });
}

export async function createSession(token: string, playerId: string): Promise<void> {
  await serverClient()
    .from('player_sessions')
    .upsert({ token, player_id: playerId });
}

export async function getSession(token: string): Promise<string | null> {
  const { data } = await serverClient()
    .from('player_sessions')
    .select('player_id')
    .eq('token', token)
    .single();

  return data?.player_id ?? null;
}
