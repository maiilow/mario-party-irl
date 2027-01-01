// POST /api/quizround/control { op: 'start', filter } | { op: 'next' } | { op: 'reveal' } | { op: 'stop' }
// Host only. start: a new round (skips what the game or this round already showed) and
// shows the first item; next: the next item, 10 s to vote; reveal: the answer and the votes.
import { NextRequest, NextResponse } from 'next/server';
import { signedInAs } from '@/lib/auth';
import { loadCurrent } from '@/lib/db';
import { quizAnswer } from '@/lib/quiz';
import { loadItem, remainingIds, toPublic, updateRound, type QRFilter, type QRState } from '@/lib/quizround';

async function showNext(r: QRState): Promise<QRState> {
  while (r.queue.length) {
    const id = r.queue.shift()!;
    const item = await loadItem(id);
    if (!item) continue; // deleted in the meantime
    r.shown.push(id);
    r.number += 1;
    r.current = { ...item, startedAt: Date.now() };
    r.votes = {};
    return r;
  }
  r.current = null; // all done
  r.votes = {};
  return r;
}

export async function POST(req: NextRequest) {
  let body: { op?: string; filter?: QRFilter; pin?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const isHost = (body.pin && body.pin === process.env.HOST_PIN) || (await signedInAs(req)) === 'host';
  if (!isHost) return NextResponse.json({ error: 'Host PIN needed' }, { status: 403 });

  let result: QRState | string;
  if (body.op === 'start') {
    const filter: QRFilter = body.filter === 'photo' || body.filter === 'quote' ? body.filter : 'all';
    const game = await loadCurrent();
    const players = Object.values(game.players).filter(p => !p.left).map(p => ({ id: p.id, name: p.realName }));
    result = await updateRound(async r => {
      const queue = await remainingIds(filter, new Set([...(game.usedSubmissions ?? []), ...r.shown]));
      return showNext({ ...r, active: true, filter, queue, players, number: 0, total: queue.length, current: null, votes: {} });
    });
  } else if (body.op === 'next') {
    result = await updateRound(r => (r.active ? showNext(r) : 'No quiz running'));
  } else if (body.op === 'reveal') {
    result = await updateRound(async r => {
      if (!r.active || !r.current) return 'Nothing to reveal';
      if (r.current.answer) return r;
      const answer = await quizAnswer(r.current.id);
      if (!answer) return 'That submission is gone from the database';
      r.current = { ...r.current, answer };
      return r;
    });
  } else if (body.op === 'stop') {
    result = await updateRound(r => ({ ...r, active: false, current: null, queue: [], votes: {} }));
  } else {
    return NextResponse.json({ error: 'Unknown op' }, { status: 400 });
  }
  if (typeof result === 'string') return NextResponse.json({ error: result }, { status: 409 });
  return NextResponse.json(toPublic(result));
}
