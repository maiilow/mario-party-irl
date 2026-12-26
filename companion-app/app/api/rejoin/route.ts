// POST /api/rejoin  { realName: <a name from GUESTS> }
// A guest who lost their player link taps their own photo (on / in the lobby,
// on /rejoin during the game) and gets a fresh link to the same player.
// Works in every phase. Their older links keep working too.
import { NextRequest, NextResponse } from 'next/server';
import { loadCurrent, createSession } from '@/lib/db';
import { isGuest } from '@/lib/quiz';

export async function POST(req: NextRequest) {
  let body: { realName?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const realName = String(body.realName ?? '').trim();
  if (!isGuest(realName)) {
    return NextResponse.json({ error: 'Pick your name from the list' }, { status: 400 });
  }

  const state = await loadCurrent();
  const player = Object.values(state.players).find(p => p.realName === realName);
  if (!player) {
    return NextResponse.json({ error: `${realName} hasn’t joined this game` }, { status: 404 });
  }

  const token = crypto.randomUUID();
  await createSession(token, player.id, state.gameId);
  return NextResponse.json({ token, playerId: player.id, gameId: state.gameId ?? null });
}
