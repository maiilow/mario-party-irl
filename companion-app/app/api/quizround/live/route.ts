// GET /api/quizround/live: the quiz round as the phones and the TV see it (votes only after the reveal).
import { NextResponse } from 'next/server';
import { loadRound, toPublic } from '@/lib/quizround';

export async function GET() {
  const { round } = await loadRound();
  return NextResponse.json(toPublic(round), { headers: { 'Cache-Control': 'no-store' } });
}
