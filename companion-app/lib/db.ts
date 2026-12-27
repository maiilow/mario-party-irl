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

/** Only the current state, without the undo history (much smaller). */
export async function loadCurrent(): Promise<GameStore['current']> {
  const { data } = await serverClient()
    .from('game_state')
    .select('current:store->current')
    .eq('id', 1)
    .single();
  const current = (data as { current?: GameStore['current'] } | null)?.current;
  return current ?? initialStore().current;
}

/** Only the game id (a few bytes): enough for the player pages to check a link. */
export async function loadGameId(): Promise<string | undefined> {
  const { data } = await serverClient()
    .from('game_state')
    .select('gameId:store->current->gameId')
    .eq('id', 1)
    .single();
  return (data as { gameId?: string } | null)?.gameId ?? undefined;
}

export async function saveStore(store: GameStore): Promise<void> {
  await serverClient()
    .from('game_state')
    .upsert({ id: 1, store, updated_at: new Date().toISOString() });
}

// A session is stored as "<gameId>:<playerId>" so a link only works in the game it was made for.
// After a reset the old links stop working; undoing the reset brings them back.
// Games from before resets existed have no gameId and store the bare playerId.
function sessionKey(gameId: string | undefined, playerId: string): string {
  return gameId ? `${gameId}:${playerId}` : playerId;
}

export async function createSession(token: string, playerId: string, gameId: string | undefined): Promise<void> {
  await serverClient()
    .from('player_sessions')
    .upsert({ token, player_id: sessionKey(gameId, playerId) });
}

/** Ends every link of this player in this game (after the host removes them). */
export async function deleteSessions(playerId: string, gameId: string | undefined): Promise<void> {
  await serverClient()
    .from('player_sessions')
    .delete()
    .eq('player_id', sessionKey(gameId, playerId));
}

/** The player this token belongs to in the current game, or null. */
export async function getSession(token: string, gameId: string | undefined): Promise<string | null> {
  const { data } = await serverClient()
    .from('player_sessions')
    .select('player_id')
    .eq('token', token)
    .single();

  const stored: string | undefined = data?.player_id;
  if (!stored) return null;
  const cut = stored.indexOf(':');
  const storedGame = cut === -1 ? undefined : stored.slice(0, cut);
  if (storedGame !== gameId) return null;
  return cut === -1 ? stored : stored.slice(cut + 1);
}
