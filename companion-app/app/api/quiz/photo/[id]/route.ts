// GET /api/quiz/photo/<id>          the zoomed-in photo
// GET /api/quiz/photo/<id>?full=1   the full photo
// Only for a photo a VS battle in this game has already shown; the full photo
// only once the host has revealed who it is (or the battle is over).
import { NextRequest, NextResponse } from 'next/server';
import { loadCurrent } from '@/lib/db';
import { quizPhoto } from '@/lib/quiz';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const state = await loadCurrent();
  if (!(state.usedSubmissions ?? []).includes(id)) {
    return NextResponse.json({ error: 'Not shown in this game' }, { status: 404 });
  }
  const full = req.nextUrl.searchParams.get('full') === '1';
  const step = state.pendingQueue[0];
  if (full && step?.type === 'vsBattle' && step.quiz?.id === id && !step.quiz.answer) {
    return NextResponse.json({ error: 'Not revealed yet' }, { status: 404 });
  }
  const photo = await quizPhoto(id, full);
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return new NextResponse(photo, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
}
