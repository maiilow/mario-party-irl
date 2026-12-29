// POST /api/test-fill  (host only, lobby only)
// For testing the layout: every guest who hasn't joined yet joins with a free character,
// exactly as /api/join does (one logged, undoable `join` each, with a player link).
import { NextRequest, NextResponse } from 'next/server';
import { dispatch } from '@/lib/reducer';
import { loadStore, saveStore, createSession } from '@/lib/db';
import { CHARACTERS, GUESTS } from '@/lib/game.config';
import { signedInAs } from '@/lib/auth';

export async function POST(req: NextRequest) {
  if ((await signedInAs(req)) !== 'host') {
    return NextResponse.json({ error: 'Host only' }, { status: 403 });
  }
  let store = await loadStore();
  if (store.current.phase !== 'lobby') {
    return NextResponse.json({ error: 'The game has already started' }, { status: 409 });
  }
  const players = Object.values(store.current.players);
  const names = GUESTS.filter(g => !players.some(p => p.realName === g));
  const free = CHARACTERS.filter(c => !store.current.players[c.id]);
  const joined: string[] = [];
  for (let i = 0; i < Math.min(names.length, free.length); i++) {
    const character = free[i];
    store = dispatch(store, {
      type: 'join', id: crypto.randomUUID(), playerId: character.id,
      character: character.name, realName: names[i], color: character.color,
    });
    joined.push(character.id);
  }
  if (!joined.length) return NextResponse.json({ error: 'Everyone has joined already' }, { status: 409 });
  await saveStore(store);
  for (const id of joined) await createSession(crypto.randomUUID(), id, store.current.gameId);
  return NextResponse.json({ joined: joined.length });
}
