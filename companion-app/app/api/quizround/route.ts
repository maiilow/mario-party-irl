// GET /api/quizround                      the guest submissions not yet shown in tonight's game or the quiz round,
//                                          shuffled: [{ id, kind, quote?, hasFull }] (no answers)
// GET /api/quizround?answer=<id>          who it is (the host pressed Reveal)
// GET /api/quizround?photo=<id>[&full=1]  the zoomed-in (or full) photo
// Host only (the quiz round page on the TV computer, signed in with the host PIN).
// Reads the game, never changes it.
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { signedInAs } from '@/lib/auth';
import { loadCurrent } from '@/lib/db';
import { quizAnswer, quizPhoto } from '@/lib/quiz';
import { loadRound } from '@/lib/quizround';

export async function GET(req: NextRequest) {
  if ((await signedInAs(req)) !== 'host') {
    return NextResponse.json({ error: 'Host PIN needed: open /quizround and type it' }, { status: 403 });
  }
  const q = req.nextUrl.searchParams;
  const answerId = q.get('answer');
  if (answerId) {
    const answer = await quizAnswer(answerId);
    if (!answer) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ answer }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const photoId = q.get('photo');
  if (photoId) {
    const photo = await quizPhoto(photoId, q.get('full') === '1');
    if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return new NextResponse(photo, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
  }

  const [state, { round }] = await Promise.all([loadCurrent(), loadRound()]);
  const used = new Set([...(state.usedSubmissions ?? []), ...round.shown]);
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!);
  const { data, error } = await db.from('quiz_submissions')
    .select('id, kind, quote, full_path, game_id')
    .is('game_id', null); // guest submissions only, never test ones
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const items = (data ?? [])
    .filter(r => !used.has(r.id) && (r.kind === 'photo' || r.kind === 'quote'))
    .map(r => r.kind === 'quote' ? { id: r.id, kind: 'quote' as const, quote: r.quote ?? '' } : { id: r.id, kind: 'photo' as const, hasFull: !!r.full_path });
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return NextResponse.json({ items, shownInGame: used.size }, { headers: { 'Cache-Control': 'no-store' } });
}
