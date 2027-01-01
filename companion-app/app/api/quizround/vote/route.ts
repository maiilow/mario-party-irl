// POST /api/quizround/vote { token, guess }: a player's vote (their game link's token).
// They can change it until the time is up.
import { NextRequest, NextResponse } from 'next/server';
import { getSession, loadGameId } from '@/lib/db';
import { toPublic, updateRound, voteProblem } from '@/lib/quizround';

export async function POST(req: NextRequest) {
  let body: { token?: string; guess?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const playerId = body.token ? await getSession(body.token, await loadGameId()) : null;
  if (!playerId) return NextResponse.json({ error: 'Unknown link' }, { status: 403 });
  const guess = String(body.guess ?? '');
  const result = await updateRound(r => {
    const problem = voteProblem(r, playerId, guess, Date.now());
    if (problem) return problem;
    r.votes[playerId] = { guess, at: Date.now() };
    return r;
  });
  if (typeof result === 'string') return NextResponse.json({ error: result }, { status: 409 });
  return NextResponse.json(toPublic(result));
}
