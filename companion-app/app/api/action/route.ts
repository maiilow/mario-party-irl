// POST /api/action
// Accepts any game action, dispatches it through the reducer, and saves the result.
// Host-only actions need the host signed in (cookie, see lib/auth.ts) or the HOST_PIN in the request body.
// Player actions require a valid session token matching action.playerId.
import { NextRequest, NextResponse } from 'next/server';
import { signedInAs } from '@/lib/auth';
import { allGuessed, dispatch, fixSpaceProblem, itemProblem, moveProblem, removeProblem, undoTurnProblem } from '@/lib/reducer';
import { newActionId } from '@/lib/actionId';
import { loadVersioned, saveStore, getSession, deleteSessions, SaveConflict } from '@/lib/db';
import { VS_BATTLES } from '@/lib/game.config';
import { pickSubmission, quizAnswer } from '@/lib/quiz';
import type { Action } from '@/lib/game.types';

// Actions only the host may send.
const HOST_ACTIONS = new Set([
  'startGame', 'hostAdjust', 'moveStar', 'payMinigame', 'resolveVsBattle', 'revealQuizAnswer', 'drawMinigame', 'redrawMinigame', 'drawTeams', 'dismissAnnouncement', 'drawLetter', 'nextRound', 'skipTurn', 'resetGame', 'removePlayer', 'revealBonusStar', 'revealWinner', 'undo',
]);

type Body = { action: Action; pin?: string; token?: string };

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  // Someone else saved between our read and our save: read the new game and apply this action to it
  for (let attempt = 0; ; attempt++) {
    try {
      return await handle(req, structuredClone(body));
    } catch (e) {
      if (!(e instanceof SaveConflict)) throw e;
      if (attempt >= 4) return NextResponse.json({ error: 'Busy, tap again' }, { status: 409 });
      await new Promise(r => setTimeout(r, 30 + Math.random() * 120));
    }
  }
}

async function handle(req: NextRequest, body: Body) {
  const { action, pin, token } = body;
  if (!action?.id || !action?.type) {
    return NextResponse.json({ error: 'Missing action.id or action.type' }, { status: 400 });
  }

  // Players join through /api/join, which checks the character and name.
  if (action.type === 'join') {
    return NextResponse.json({ error: 'Join through /api/join' }, { status: 400 });
  }

  const { store, version } = await loadVersioned();

  // A reset gets a fresh game id from the server, which ends every player link of the old game.
  if (action.type === 'resetGame') action.gameId = crypto.randomUUID();

  // Authorization
  if (HOST_ACTIONS.has(action.type)) {
    // The host page is signed in by cookie; scripts can still send the PIN.
    const isHost = (pin && pin === process.env.HOST_PIN) || (await signedInAs(req)) === 'host';
    if (!isHost) {
      return NextResponse.json({ error: 'Host PIN needed: reload /host and type it again' }, { status: 403 });
    }
  } else {
    // Player action — session token must match action.playerId
    if (!token) {
      return NextResponse.json({ error: 'Missing session token' }, { status: 401 });
    }
    const sessionPlayerId = await getSession(token, store.current.gameId);
    const actionPlayerId = (action as { playerId?: string }).playerId;
    if (!sessionPlayerId || sessionPlayerId !== actionPlayerId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }
  }

  if (action.type === 'removePlayer') {
    const problem = removeProblem(store.current, action.playerId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  // Say why a move is refused, instead of quietly ignoring it
  if (action.type === 'enterSpace') {
    const problem = moveProblem(store.current, action.playerId, action.spaceId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  if (action.type === 'useItem') {
    const problem = itemProblem(store.current, action.playerId, action.itemId, action.targetId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  // Quiz battles: the server picks a submission that neither player sent, and
  // looks up who it is about only when the host reveals it. Phones and the
  // host's screen never send these themselves.
  if (action.type === 'answerPending' && action.answer.type === 'chooseVsBattle') {
    const step = store.current.pendingQueue[0];
    const battle = VS_BATTLES.find(b => b.id === (action.answer as { battleId?: string }).battleId);
    delete (action.answer as { submission?: unknown }).submission;
    if (battle?.quiz && step?.type === 'chooseVsBattle' && step.defenderId === action.playerId) {
      const pick = await pickSubmission(store.current, battle.quiz, step.attackerId, step.defenderId);
      if (!pick) {
        return NextResponse.json({ error: `No ${battle.quiz === 'photo' ? 'photos' : 'quotes'} left that neither of you sent. Pick another battle.` }, { status: 400 });
      }
      action.answer.submission = pick;
    }
  }
  if (action.type === 'undoMyTurn') {
    const problem = undoTurnProblem(store, action.playerId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  if (action.type === 'fixMySpace') {
    const problem = fixSpaceProblem(store.current, action.playerId, action.spaceId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  if (action.type === 'revealQuizAnswer' || action.type === 'quizTimeUp') {
    const step = store.current.pendingQueue[0];
    delete action.answer;
    if (step?.type === 'vsBattle' && step.quiz) {
      const answer = await quizAnswer(step.quiz.id);
      if (!answer) return NextResponse.json({ error: 'That submission is gone from the database' }, { status: 404 });
      action.answer = answer;
    }
  }

  let newStore = dispatch(store, action);
  // The last guess is in: reveal straight away
  const step = newStore.current.pendingQueue[0];
  if (action.type === 'quizGuess' && newStore !== store && step?.type === 'vsBattle' && step.quiz && !step.quiz.answer && allGuessed(newStore.current, step.quiz)) {
    const answer = await quizAnswer(step.quiz.id);
    if (answer) newStore = dispatch(newStore, { type: 'revealQuizAnswer', id: newActionId(), answer });
  }
  if (newStore !== store) await saveStore(newStore, version);

  // A removed player's old links must not open the page of whoever takes the character next.
  if (action.type === 'removePlayer' && store.current.players[action.playerId] && !newStore.current.players[action.playerId]) {
    await deleteSessions(action.playerId, newStore.current.gameId);
  }

  return NextResponse.json({ ok: true, state: newStore.current });
}
