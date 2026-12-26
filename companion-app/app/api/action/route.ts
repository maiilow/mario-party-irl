// POST /api/action
// Accepts any game action, dispatches it through the reducer, and saves the result.
// Host-only actions require the HOST_PIN in the request body.
// Player actions require a valid session token matching action.playerId.
import { NextRequest, NextResponse } from 'next/server';
import { dispatch, itemProblem, moveProblem } from '@/lib/reducer';
import { loadStore, saveStore, getSession } from '@/lib/db';
import type { Action } from '@/lib/game.types';

// Actions only the host may send.
const HOST_ACTIONS = new Set([
  'startGame', 'hostAdjust', 'moveStar', 'payMinigame', 'resolveVsBattle', 'drawMinigame', 'nextRound', 'skipTurn', 'resetGame', 'revealBonusStar', 'revealWinner', 'undo',
]);

export async function POST(req: NextRequest) {
  let body: { action: Action; pin?: string; token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { action, pin, token } = body;
  if (!action?.id || !action?.type) {
    return NextResponse.json({ error: 'Missing action.id or action.type' }, { status: 400 });
  }

  // Players join through /api/join, which checks the character and name.
  if (action.type === 'join') {
    return NextResponse.json({ error: 'Join through /api/join' }, { status: 400 });
  }

  const store = await loadStore();

  // A reset gets a fresh game id from the server, which ends every player link of the old game.
  if (action.type === 'resetGame') action.gameId = crypto.randomUUID();

  // Authorization
  if (HOST_ACTIONS.has(action.type)) {
    if (!pin || pin !== process.env.HOST_PIN) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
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

  // Say why a move is refused, instead of quietly ignoring it
  if (action.type === 'enterSpace') {
    const problem = moveProblem(store.current, action.playerId, action.spaceId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  if (action.type === 'useItem') {
    const problem = itemProblem(store.current, action.playerId, action.itemId, action.targetId);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  const newStore = dispatch(store, action);
  await saveStore(newStore);

  return NextResponse.json({ ok: true, state: newStore.current });
}
