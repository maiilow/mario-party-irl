// GET /api/quiz/available?attacker=<playerId>&defender=<playerId>
// How many submissions each quiz battle has left for these two players (counts only).
import { NextRequest, NextResponse } from 'next/server';
import { loadCurrent } from '@/lib/db';
import { quizCounts } from '@/lib/quiz';

export async function GET(req: NextRequest) {
  const attacker = req.nextUrl.searchParams.get('attacker') ?? '';
  const defender = req.nextUrl.searchParams.get('defender') ?? '';
  const state = await loadCurrent();
  if (!state.players[attacker] || !state.players[defender]) {
    return NextResponse.json({ error: 'Unknown player' }, { status: 400 });
  }
  return NextResponse.json(await quizCounts(state, attacker, defender), { headers: { 'Cache-Control': 'no-store' } });
}
