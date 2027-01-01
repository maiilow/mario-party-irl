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

// The current state lives in game_state (Realtime sends that row to every screen);
// the undo history in game_history, which only the server reads. Older versions kept
// the history inside game_state.store, which is still read as a fallback.
export async function loadStore(): Promise<GameStore> {
  return (await loadVersioned()).store;
}

/** Another request saved the game after this one read it: read again and redo the action. */
export class SaveConflict extends Error {}

/**
 * The store plus its version (game_state.updated_at). saveStore(store, version) only
 * writes if nobody saved in between, so two taps at the same moment can't overwrite
 * each other (seen at the party: quiz guesses vanished while the server was slow).
 */
export async function loadVersioned(): Promise<{ store: GameStore; version: string | null }> {
  const db = serverClient();
  for (let attempt = 0; ; attempt++) {
    const [stateRes, historyRes] = await Promise.all([
      db.from('game_state').select('store, updated_at').eq('id', 1).single(),
      db.from('game_history').select('history, updated_at').eq('id', 1).maybeSingle(),
    ]);
    const store = stateRes.data?.store as { current?: GameStore['current']; history?: GameStore['history'] } | undefined;
    const version = (stateRes.data?.updated_at as string | undefined) ?? null;
    if (!store?.current) return { store: initialStore(), version };
    // Both rows get the same time on every save; different times mean a save is halfway (state written,
    // history not yet): wait for it, or this action's undo snapshot would miss the last action
    const historyVersion = historyRes.data?.updated_at as string | undefined;
    if (version && historyVersion && Date.parse(historyVersion) !== Date.parse(version) && attempt < 10) {
      await new Promise(r => setTimeout(r, 100));
      continue;
    }
    // A history inside game_state was written by an older version (it never is now), so it is the newest
    const history = store.history ?? (historyRes.data?.history as GameStore['history'] | undefined) ?? [];
    return { store: { current: store.current, history }, version };
  }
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

export async function saveStore(store: GameStore, version?: string | null): Promise<void> {
  const db = serverClient();
  const now = new Date().toISOString();
  if (version) {
    // Only if nobody saved since this request read the game (see loadVersioned)
    const s = await db.from('game_state').update({ store: { current: store.current }, updated_at: now })
      .eq('id', 1).eq('updated_at', version).select('id');
    if (s.error) throw new Error(`Saving the game failed: ${s.error.message}`);
    if (!s.data?.length) throw new SaveConflict('The game changed in the meantime');
  } else {
    const s = await db.from('game_state').upsert({ id: 1, store: { current: store.current }, updated_at: now });
    if (s.error) throw new Error(`Saving the game failed: ${s.error.message}`);
  }
  const h = await db.from('game_history').upsert({ id: 1, history: store.history, updated_at: now });
  if (h.error) throw new Error(`Saving the undo history failed: ${h.error.message}`);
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
