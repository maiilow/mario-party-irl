// POST /api/test-quiz  (host only, lobby only)
// For testing the quiz battles: ties the test submissions (sender "Test") to this game,
// so it draws only those and never a real guest's quote or photo. Leave it alone at the party.
import { NextRequest, NextResponse } from 'next/server';
import { loadStore } from '@/lib/db';
import { signedInAs } from '@/lib/auth';
import { tieTestSubmissions } from '@/lib/quiz';

export async function POST(req: NextRequest) {
  if ((await signedInAs(req)) !== 'host') {
    return NextResponse.json({ error: 'Host only' }, { status: 403 });
  }
  const store = await loadStore();
  if (store.current.phase !== 'lobby') {
    return NextResponse.json({ error: 'The game has already started' }, { status: 409 });
  }
  const gameId = store.current.gameId;
  if (!gameId) return NextResponse.json({ error: 'Reset the game first' }, { status: 409 });
  const counts = await tieTestSubmissions(gameId);
  if (!counts.photos && !counts.quotes) return NextResponse.json({ error: 'There are no test submissions' }, { status: 404 });
  return NextResponse.json(counts);
}
