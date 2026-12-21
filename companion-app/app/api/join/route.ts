// POST /api/join
// Registers a player for the game and returns a session token.
// The token is stored in the browser and used to authenticate future actions.
// Idempotent: re-joining with the same character is ignored by the reducer.
import { NextRequest, NextResponse } from 'next/server';
import { dispatch } from '@/lib/reducer';
import { loadStore, saveStore, createSession } from '@/lib/db';

export async function POST(req: NextRequest) {
  let body: { character: string; realName: string; color: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { character, realName, color } = body;
  if (!character || !realName || !color) {
    return NextResponse.json({ error: 'Missing character, realName or color' }, { status: 400 });
  }

  // Use the character name (lowercase) as the stable player ID.
  const playerId = character.toLowerCase();
  const token = crypto.randomUUID();

  const action = {
    type: 'join' as const,
    id: crypto.randomUUID(),
    playerId,
    character,
    realName,
    color,
  };

  const store = await loadStore();
  const newStore = dispatch(store, action);
  await saveStore(newStore);
  await createSession(token, playerId);

  return NextResponse.json({ token, playerId, state: newStore.current });
}
