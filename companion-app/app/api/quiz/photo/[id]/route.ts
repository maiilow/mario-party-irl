// GET /api/quiz/photo/<id>
// Serves a quiz photo, but only one a VS battle in this game has already shown.
import { NextRequest, NextResponse } from 'next/server';
import { loadCurrent } from '@/lib/db';
import { quizPhoto } from '@/lib/quiz';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const state = await loadCurrent();
  if (!(state.usedSubmissions ?? []).includes(id)) {
    return NextResponse.json({ error: 'Not shown in this game' }, { status: 404 });
  }
  const photo = await quizPhoto(id);
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return new NextResponse(photo, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
}
