// POST /api/join  { character: <id from CHARACTERS>, realName: <a name from GUESTS> }
// Registers a player for the game and returns a session token.
// The character's id, name and colour come from CHARACTERS in game.config.ts.
// Refused once the game has started, or if someone already has the character or the name.
import { NextRequest, NextResponse } from 'next/server';
import { dispatch } from '@/lib/reducer';
import { loadStore, saveStore, createSession } from '@/lib/db';
import { CHARACTERS } from '@/lib/game.config';
import { isGuest } from '@/lib/quiz';

export async function POST(req: NextRequest) {
  let body: { character?: string; realName?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Accept the config id ("donkeykong") or the display name ("Donkey Kong").
  const wanted = String(body.character ?? '').trim().toLowerCase();
  const character = CHARACTERS.find(c => c.id === wanted || c.name.toLowerCase() === wanted);
  const realName = String(body.realName ?? '').trim().replace(/\s+/g, ' ');

  if (!character) {
    return NextResponse.json({ error: 'Pick a character' }, { status: 400 });
  }
  if (!isGuest(realName)) {
    return NextResponse.json({ error: 'Pick your name from the list' }, { status: 400 });
  }

  const store = await loadStore();
  if (store.current.phase !== 'lobby') {
    return NextResponse.json({ error: 'The game has already started' }, { status: 409 });
  }
  const holder = store.current.players[character.id];
  if (holder) {
    return NextResponse.json({ error: `${character.name} is taken by ${holder.realName}` }, { status: 409 });
  }
  const sameName = Object.values(store.current.players).find(p => p.realName === realName);
  if (sameName) {
    return NextResponse.json({ error: `${realName} has already joined as ${sameName.character}` }, { status: 409 });
  }

  const newStore = dispatch(store, {
    type: 'join',
    id: crypto.randomUUID(),
    playerId: character.id,
    character: character.name,
    realName,
    color: character.color,
  });
  await saveStore(newStore);

  const token = crypto.randomUUID();
  await createSession(token, character.id, newStore.current.gameId);

  return NextResponse.json({ token, playerId: character.id, gameId: newStore.current.gameId ?? null, state: newStore.current });
}
