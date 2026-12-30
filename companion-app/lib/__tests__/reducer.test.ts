import { describe, it, expect } from 'vitest';
import { TV_ONLY, bonusWinners, dispatch, drawTeams, itemProblem, moveProblem, initialStore, quizWinner, removeProblem } from '../reducer';
import { checkStarPass, findPaths, getStarSpot, shopsPassedEnRoute } from '../board';
import type { GameStore, Player } from '../game.types';
import {
  ALL_ITEM_IDS, CATCHER_PAYOUTS, CONFIG, RULE_CHANGES, EVENTS, ITEMS, LUCKY_OUTCOMES, MINIGAMES, MINIGAME_PAYOUT_OTHER, MINIGAME_PAYOUTS, TWO_TEAM_PAYOUTS, UNLUCKY_STAR_VALUE, TOP_TWO_PAYOUTS,
} from '../game.config';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Deterministic rng that cycles through the given values. */
function seq(...vals: number[]): () => number {
  let i = 0;
  return () => vals[i++ % vals.length];
}

/** Directly patches a player's state (bypasses the reducer — test only). */
function patch(store: GameStore, playerId: string, partial: Partial<Player>): GameStore {
  const player = { ...store.current.players[playerId], ...partial };
  return {
    ...store,
    current: { ...store.current, players: { ...store.current.players, [playerId]: player } },
  };
}

/** Directly sets state.round (bypasses the reducer — test only). */
function withRound(store: GameStore, round: number): GameStore {
  return { ...store, current: { ...store.current, round } };
}

/** Directly sets state.starSpot (bypasses the reducer — test only). */
function withStarSpot(store: GameStore, spot: 1 | 2 | 3 | 4): GameStore {
  return { ...store, current: { ...store.current, starSpot: spot } };
}

/** Directly sets state.phase (bypasses the reducer — test only). */
function withPhase(store: GameStore, phase: 'lobby' | 'playing' | 'minigame' | 'finished'): GameStore {
  return { ...store, current: { ...store.current, phase } };
}

/** A quiz battle at the front of the queue: both ready and the countdown over (test only). */
function started(s: GameStore): GameStore {
  const step = s.current.pendingQueue[0] as { quiz?: object };
  return { ...s, current: { ...s.current, pendingQueue: [{ ...step, quiz: { ...step.quiz, ready: ['p1', 'p2'], startedAt: Date.now() - 1 } } as never, ...s.current.pendingQueue.slice(1)] } };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const quizOf = (s: GameStore) => (s.current.pendingQueue[0] as any).quiz;

/** The popups one action made. */
const pops = (st: GameStore, id: string) => (st.current.changes ?? []).filter(c => c.id.startsWith(id));

/** 3-player store (Mia, Bob, Cy) in the playing phase. */
function mk3p(): GameStore {
  let s = initialStore();
  for (const [i, name] of ['Mia', 'Bob', 'Cy'].entries()) s = dispatch(s, { type: 'join', id: `j${i}`, playerId: `p${i + 1}`, character: name, realName: name, color: '#fff' });
  return dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1', 'p2', 'p3'] }, () => 0);
}

/** 2-player store in the playing phase. P1 goes first. */
function mk2(): GameStore {
  let s = initialStore();
  s = dispatch(s, { type: 'join', id: 'j1', playerId: 'p1', character: 'Mario', realName: 'Mia', color: '#E63946' });
  s = dispatch(s, { type: 'join', id: 'j2', playerId: 'p2', character: 'Luigi', realName: 'Bob', color: '#2E9E4F' });
  s = dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1', 'p2'] }, () => 0); // Star starts at spot 1
  return s;
}

// ─── Board routing ────────────────────────────────────────────────────────────

describe('findPaths', () => {
  it('finds a simple linear path', () => {
    const paths = findPaths(1, 4, 10);
    expect(paths).toContainEqual([1, 2, 3, 4]);
  });

  it('finds both fork directions from space 3', () => {
    const paths = findPaths(3, 4, 10);
    expect(paths.some(p => JSON.stringify(p) === JSON.stringify([3, 4]))).toBe(true);
    const paths2 = findPaths(3, 29, 10);
    expect(paths2.some(p => JSON.stringify(p) === JSON.stringify([3, 29]))).toBe(true);
  });

  it('finds indirect path through outer loop from fork 3', () => {
    // 3 → 4 → 5 → 6 → 25 → 26 → 27 → 28 → 32 (8 steps: the Star spot between 26 and 27 doesn't count)
    const paths = findPaths(3, 32, 20);
    const indirect = [3, 4, 5, 6, 25, 26, 27, 28, 32];
    expect(paths.some(p => JSON.stringify(p) === JSON.stringify(indirect))).toBe(true);
  });

  it('28 leads straight to 32, as on the printed board (not down to 29)', () => {
    expect(findPaths(26, 32, 10)).toContainEqual([26, 27, 28, 32]);
    expect(findPaths(28, 29, 10)).toEqual([]);
  });

  it('finds fork at space 6 (7 or 25)', () => {
    expect(findPaths(6, 7, 10).some(p => p[0] === 6 && p[1] === 7)).toBe(true);
    expect(findPaths(6, 25, 10).some(p => p[0] === 6 && p[1] === 25)).toBe(true);
  });

  it('finds fork at space 8 (9 or 48)', () => {
    expect(findPaths(8, 9, 10).some(p => p[0] === 8 && p[1] === 9)).toBe(true);
    expect(findPaths(8, 48, 10).some(p => p[0] === 8 && p[1] === 48)).toBe(true);
  });

  it('finds fork at space 37 (55 or 38)', () => {
    expect(findPaths(37, 55, 10).some(p => p[0] === 37 && p[1] === 55)).toBe(true);
    expect(findPaths(37, 38, 10).some(p => p[0] === 37 && p[1] === 38)).toBe(true);
  });

  it('handles board loop: space 60 connects to 46', () => {
    const paths = findPaths(59, 46, 10);
    expect(paths.some(p => p.includes(60) && p.includes(46))).toBe(true);
  });

  it('returns empty when destination unreachable within maxSteps', () => {
    const paths = findPaths(1, 60, 5);
    expect(paths).toHaveLength(0);
  });
});

// ─── Star spots are not steps (decided 30 Dec) ───────────────────────────────

describe('Star spots are not steps', () => {
  it('a Star spot is not a step: 11 → 12 is one step', () => {
    expect(findPaths(11, 12, 10)).toEqual([[11, 12]]);
  });

  it('passing between the two spaces offers the Star', () => {
    let s = patch(withStarSpot(mk2(), 1), 'p1', { space: 9, coins: 30 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 13 });
    expect(s.current.pendingQueue[0]).toEqual({ type: 'starOffer', starSpot: 1 });
  });

  it('stopping just before the Star does not offer it; the next move from there does', () => {
    let s = patch(withStarSpot(mk2(), 1), 'p1', { space: 9, coins: 30 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 11 });
    expect(s.current.pendingQueue.some(p => p.type === 'starOffer')).toBe(false);
    s = patch(s, 'p1', {});
    s = { ...s, current: { ...s.current, turnIndex: 0, phase: 'playing', pendingQueue: [] } };
    s = dispatch(s, { type: 'enterSpace', id: 'e2', playerId: 'p1', spaceId: 12 });
    expect(s.current.pendingQueue[0]).toEqual({ type: 'starOffer', starSpot: 1 });
  });

  it('a player left on an old Star spot position (saved before the change) moves on from the space before it', () => {
    const s = dispatch(patch(mk2(), 'p1', { space: 101 }), { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 13 });
    expect(s.current.players.p1.space).toBe(13);
  });

  it('a Star spot id (101–104) is not a space you can enter', () => {
    const s0 = patch(mk2(), 'p1', { space: 9 });
    expect(dispatch(s0, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 101 })).toBe(s0);
  });

  it('ignores a space that is not on the board', () => {
    const s0 = patch(mk2(), 'p1', { space: 9 });
    const s = dispatch(s0, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 99 });
    expect(s).toBe(s0);
  });
});

// ─── Star detection ───────────────────────────────────────────────────────────

describe('checkStarPass', () => {
  it('returns "all" when only path crosses the star spot', () => {
    // Star 1: afterSpace=11, beforeSpace=12. Only path from 1 to 12 goes through 11→12.
    expect(checkStarPass(1, 12, getStarSpot(1), 20)).toBe('all');
  });

  it('returns "some" when only some paths cross the star spot', () => {
    // Star 2: afterSpace=26, beforeSpace=27.
    // From 24 to 32: [24,29,30,31,32] skips star; [24,4,5,6,25,26,⭐2,27,28,32] crosses it.
    expect(checkStarPass(24, 32, getStarSpot(2), 20)).toBe('some');
  });

  it('returns "some" from space 47 to 32 (same fork)', () => {
    // Space 47 also forks to [4, 29], same "some" situation.
    expect(checkStarPass(47, 32, getStarSpot(2), 20)).toBe('some');
  });

  it('returns "none" when no path crosses the star spot', () => {
    // Path 1→2→3→4→5 never crosses star 1 (between 11 and 12).
    expect(checkStarPass(1, 5, getStarSpot(1), 20)).toBe('none');
  });

  it('returns "none" when destination is before the star gap', () => {
    expect(checkStarPass(1, 10, getStarSpot(1), 20)).toBe('none');
  });
});

describe('shopsPassedEnRoute', () => {
  it('detects shop 1 passed between spaces 48 and 54', () => {
    // Path: 48→49→50→51(shop 1)→52→53→54
    const shops = shopsPassedEnRoute(48, 54, 20);
    expect(shops).toContain(1);
  });

  it('does not report shop when player lands on it (destination)', () => {
    // Landing on 51 is a space effect, not a "passed" shop.
    const shops = shopsPassedEnRoute(50, 51, 20);
    expect(shops).not.toContain(1);
  });

  it('detects shop 3 at space 58 when passing through', () => {
    const shops = shopsPassedEnRoute(57, 59, 20);
    expect(shops).toContain(3);
  });
});

// ─── Join and start ───────────────────────────────────────────────────────────

describe('removePlayer', () => {
  function lobby2(): GameStore {
    let s = initialStore();
    s = dispatch(s, { type: 'join', id: 'j1', playerId: 'p1', character: 'Mario', realName: 'Mia', color: '#E63946' });
    s = dispatch(s, { type: 'join', id: 'j2', playerId: 'p2', character: 'Luigi', realName: 'Bob', color: '#2E9E4F' });
    return s;
  }

  it('removes a player in the lobby, logs it, and undo brings them back', () => {
    let s = dispatch(lobby2(), { type: 'removePlayer', id: 'r1', playerId: 'p1' });
    expect(s.current.players['p1']).toBeUndefined();
    expect(s.current.players['p2']).toBeDefined();
    expect(s.current.log.some(l => l.description.includes('Removed'))).toBe(true);
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.players['p1'].realName).toBe('Mia');
  });

  it('the character can be taken again after a removal', () => {
    let s = dispatch(lobby2(), { type: 'removePlayer', id: 'r1', playerId: 'p1' });
    s = dispatch(s, { type: 'join', id: 'j3', playerId: 'p1', character: 'Mario', realName: 'Zoe', color: '#E63946' });
    expect(s.current.players['p1'].realName).toBe('Zoe');
  });

  it('after the start, keeps the player (frozen) instead of deleting them', () => {
    let s = dispatch(lobby2(), { type: 'startGame', id: 's1', turnOrder: ['p1', 'p2'] });
    s = dispatch(s, { type: 'removePlayer', id: 'r1', playerId: 'p1' });
    expect(s.current.players['p1'].left).toBe(true);
  });
});

describe('going home mid-game (removePlayer after the start)', () => {
  function mk3(): GameStore {
    let s = initialStore();
    s = dispatch(s, { type: 'join', id: 'j1', playerId: 'p1', character: 'Mario', realName: 'Mia', color: '#E63946' });
    s = dispatch(s, { type: 'join', id: 'j2', playerId: 'p2', character: 'Luigi', realName: 'Bob', color: '#2E9E4F' });
    s = dispatch(s, { type: 'join', id: 'j3', playerId: 'p3', character: 'Peach', realName: 'Cy', color: '#F4A6C6' });
    return dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1', 'p2', 'p3'] }, () => 0);
  }
  const home = (s: GameStore, id: string) => dispatch(s, { type: 'removePlayer', id: `rm-${id}`, playerId: id });

  it('freezes the player and takes them out of the turn order', () => {
    let s = mk3();
    s = { ...s, current: { ...s.current, players: { ...s.current.players, p2: { ...s.current.players.p2, stars: 2, coins: 33 } } } };
    s = home(s, 'p2');
    expect(s.current.turnOrder).toEqual(['p1', 'p3']);
    expect(s.current.players.p2).toMatchObject({ left: true, stars: 2, coins: 33 });
    expect(s.current.turnIndex).toBe(0); // still p1's turn
  });

  it('skips a player who leaves before their turn', () => {
    let s = home(mk3(), 'p2');
    s = dispatch(s, { type: 'skipTurn', id: 'st1' });
    expect(s.current.turnOrder[s.current.turnIndex]).toBe('p3');
  });

  it('a player who leaves on their own turn: the next player is up', () => {
    let s = dispatch(mk3(), { type: 'skipTurn', id: 'st1' }); // p2's turn
    s = home(s, 'p2');
    expect(s.current.turnOrder[s.current.turnIndex]).toBe('p3');
    expect(s.current.phase).toBe('playing');
  });

  it('the last player of the round leaving on their turn goes to the minigame', () => {
    let s = dispatch(mk3(), { type: 'skipTurn', id: 'st1' });
    s = dispatch(s, { type: 'skipTurn', id: 'st2' }); // p3's turn
    s = home(s, 'p3');
    expect(s.current.phase).toBe('minigame');
    expect(s.current.turnIndex).toBe(0);
  });

  it('keeps the current player when someone earlier in the order leaves', () => {
    let s = dispatch(mk3(), { type: 'skipTurn', id: 'st1' });
    s = dispatch(s, { type: 'skipTurn', id: 'st2' }); // p3's turn
    s = home(s, 'p1');
    expect(s.current.turnOrder[s.current.turnIndex]).toBe('p3');
  });

  it('gets no minigame coins', () => {
    let s = home(mk3(), 'p2');
    s = withPhase(s, 'minigame');
    s = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'cupHead',
      rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 2 }, { playerId: 'p3', rank: 4 }] });
    expect(s.current.players.p2.coins).toBe(CONFIG.startCoins);
    expect(s.current.players.p1.coins).toBe(CONFIG.startCoins + MINIGAME_PAYOUTS[1]);
  });

  it('cannot be picked as an item target', () => {
    let s = home(mk3(), 'p2');
    s = { ...s, current: { ...s.current, players: { ...s.current.players, p1: { ...s.current.players.p1, items: ['shell'] } } } };
    expect(itemProblem(s.current, 'p1', 'shell', 'p2')).toBe('Pick a player');
    expect(itemProblem(s.current, 'p1', 'shell', 'p3')).toBeNull();
  });

  it('wins no bonus Stars', () => {
    let s = home(mk3(), 'p2');
    s = { ...s, current: { ...s.current, stats: { p2: { minigameCoins: 99, maxCoins: 99, eventLandings: 9, luckyLandings: 9, coinsLost: 99 } } } };
    expect(bonusWinners(s.current, 'minigame').winners).not.toContain('p2');
  });

  it('is refused while a step is waiting, twice, after the game, or for the last player', () => {
    let s = mk3();
    expect(removeProblem({ ...s.current, pendingQueue: [{ type: 'applySpace' } as never] }, 'p2')).toBe('Finish the current step first');
    s = home(s, 'p2');
    expect(removeProblem(s.current, 'p2')).toContain('already');
    s = home(s, 'p3');
    expect(removeProblem(s.current, 'p1')).toContain('last player');
    expect(removeProblem(withPhase(mk3(), 'finished').current, 'p1')).toBe('The game is over');
  });

  it('undo brings them back into the turn order', () => {
    let s = home(mk3(), 'p2');
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.turnOrder).toEqual(['p1', 'p2', 'p3']);
    expect(s.current.players.p2.left).toBeFalsy();
  });
});

describe('join and startGame', () => {
  it('players start with the configured coin amount', () => {
    const s = mk2();
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins);
  });

  it('phase transitions to playing after startGame', () => {
    expect(mk2().current.phase).toBe('playing');
  });

  it('ignores duplicate join', () => {
    let s = mk2();
    s = dispatch(s, { type: 'join', id: 'j1-dup', playerId: 'p1', character: 'Peach', realName: 'X', color: '#fff' });
    expect(s.current.players['p1'].character).toBe('Mario'); // unchanged
  });

  it('an ignored action adds no undo step', () => {
    let s = mk2();
    const before = s.history.length;
    s = dispatch(s, { type: 'join', id: 'late', playerId: 'p3', character: 'Peach', realName: 'X', color: '#fff' });
    expect(s.history.length).toBe(before);
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.phase).toBe('lobby'); // undid startGame, not the ignored join
  });
});

// ─── Space effects ────────────────────────────────────────────────────────────

describe('coins space', () => {
  it('awards +3 coins', () => {
    let s = patch(mk2(), 'p1', { space: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 1 });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.coinsGain);
  });
});

describe('loseCoins space', () => {
  it('deducts 3 coins', () => {
    let s = patch(mk2(), 'p1', { space: 13 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 14 });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins - CONFIG.coinsLoss);
  });

  it('coins never go below 0', () => {
    let s = patch(mk2(), 'p1', { space: 13, coins: 1 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 14 });
    expect(s.current.players['p1'].coins).toBe(0);
  });
});

describe('gift space', () => {
  it('gives a random item (rng=0 → mushroom, highest weight)', () => {
    let s = patch(mk2(), 'p1', { space: 1 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 2 }, seq(0));
    expect(s.current.players['p1'].items).toContain('mushroom');
  });

  it('queues giftSwap when inventory is full', () => {
    let s = patch(mk2(), 'p1', { space: 1, items: ['shell', 'warpCard', 'booBell'] });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 2 }, seq(0));
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'giftSwap', newItem: 'mushroom' });
  });

  it('swaps an item when answerPending giftSwap is accepted', () => {
    let s = patch(mk2(), 'p1', { space: 1, items: ['shell', 'warpCard', 'booBell'] });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 2 }, seq(0));
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'giftSwap', swapOut: 'shell' } });
    expect(s.current.players['p1'].items).toContain('mushroom');
    expect(s.current.players['p1'].items).not.toContain('shell');
    expect(s.current.pendingQueue).toHaveLength(0);
  });

  it('declines the swap when swapOut is null', () => {
    let s = patch(mk2(), 'p1', { space: 1, items: ['shell', 'warpCard', 'booBell'] });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 2 }, seq(0));
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'giftSwap', swapOut: null } });
    expect(s.current.players['p1'].items).not.toContain('mushroom');
    expect(s.current.players['p1'].items).toHaveLength(3); // unchanged
  });
});

describe('lucky space', () => {
  // LUCKY_OUTCOMES weights: 5, 3, 2 (total 10): +5 below 0.5, +10 from 0.5, item from 0.8
  it('+5 coins outcome (rng=0 → weight-first pick)', () => {
    let s = patch(mk2(), 'p1', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0));
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 5 + CONFIG.landingCoins);
  });

  it('+10 coins outcome (rng=0.5 → skips weight-5 bucket)', () => {
    let s = patch(mk2(), 'p1', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0.5));
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 10 + CONFIG.landingCoins);
  });

  it('item outcome (rng=0.8) gives a random item', () => {
    let s = patch(mk2(), 'p1', { space: 4 });
    // rng=0.8 → item outcome, then rng=0 → mushroom
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0.8, 0));
    expect(s.current.players['p1'].items).toContain('mushroom');
  });
});

describe('lucky space popup data', () => {
  it('tags coin results for the popup', () => {
    let s = patch(mk2(), 'p1', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0.5));
    expect(s.current.log.find(e => e.lucky)?.lucky).toEqual({ coins: 10 });
  });

  it('tags item results, and a full bag asks for a swap', () => {
    let s = patch(mk2(), 'p1', { space: 4, items: ['shell', 'shell', 'shell'] });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0.8, 0));
    expect(s.current.log.find(e => e.lucky)?.lucky).toEqual({ item: 'mushroom', bagFull: true });
    expect(s.current.pendingQueue[0]).toEqual({ type: 'giftSwap', newItem: 'mushroom' });
  });
});

describe('resetGame', () => {
  it('goes back to an empty lobby with the new game id, and undo restores the game', () => {
    let s = patch(mk2(), 'p1', { coins: 42 });
    s = dispatch(s, { type: 'resetGame', id: 'r1', gameId: 'g2' });
    expect(s.current.phase).toBe('lobby');
    expect(s.current.players).toEqual({});
    expect(s.current.gameId).toBe('g2');
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.players['p1'].coins).toBe(42);
  });
});

describe('event space', () => {
  // Event weights 3, 1, 1, 2, 3 (total 10):
  // 0.0 → yoshisEgg, 0.3 → boosBargain, 0.45 → hauntedMirror, 0.6 → starShuffle, 0.9 → shootingStar

  const crack = (s: GameStore, rng: number) =>
    dispatch(s, { type: 'answerPending', id: 'egg', playerId: 'p1', answer: { type: 'yoshisEgg' } }, seq(rng));

  it("yoshisEgg: waits for the tap, then +5 coins (rng 0)", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0));
    expect(s.current.pendingQueue[0]).toEqual({ type: 'yoshisEgg' });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins);   // nothing drawn yet
    s = crack(s, 0);                                                  // coins (weight 5 first)
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.yoshiEggCoins + CONFIG.landingCoins);
    expect(s.current.pendingQueue).toEqual([]);
  });

  it("yoshisEgg: nothing (rng 0.9)", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0));
    s = crack(s, 0.9);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.landingCoins); // unchanged
  });

  it("yoshisEgg: an item into a full bag asks for a swap", () => {
    let s = patch(mk2(), 'p1', { space: 16, items: ['shell', 'shell', 'shell'] });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0));
    s = dispatch(s, { type: 'answerPending', id: 'egg', playerId: 'p1', answer: { type: 'yoshisEgg' } }, seq(0.6, 0));
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'giftSwap' });
  });

  it("yoshisEgg: only the lander can crack it", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0));
    const after = dispatch(s, { type: 'answerPending', id: 'egg', playerId: 'p2', answer: { type: 'yoshisEgg' } }, seq(0));
    expect(after).toBe(s);
  });

  it("boosBargain: queues pending step (rng=[0.3])", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.3));
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'booBargain' });
  });

  it("boosBargain: steal coins subtracts cost and adds stolen amount", () => {
    let s = patch(mk2(), 'p1', { space: 16 }); // p1=15, p2=15
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.3));
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'booBargain', choice: 'stealCoins', targetId: 'p2' } });
    // steal = min(10, 15) = 10; p1 net = -5+10 = +5; p2 net = -10
    expect(s.current.players['p1'].coins).toBe(20 + CONFIG.landingCoins);
    expect(s.current.players['p2'].coins).toBe(5);
  });

  // Boo's Bargain Star deal (confirmed 27 Dec): pay booBargainStarCost, take one Star from a player who has one.
  const landOnBoo = (s: GameStore) => dispatch(patch(s, 'p1', { space: 16 }), { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.3));
  const stealStar = (s: GameStore, targetId = 'p2') =>
    dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'booBargain', choice: 'stealStar', targetId } });

  it("boosBargain: steal a Star pays the cost and moves one Star", () => {
    let s = patch(patch(mk2(), 'p1', { coins: 40 }), 'p2', { stars: 2 });
    s = stealStar(landOnBoo(s));
    expect(s.current.players['p1'].coins).toBe(40 - CONFIG.booBargainStarCost + CONFIG.landingCoins);
    expect(s.current.players['p1'].stars).toBe(1);
    expect(s.current.players['p2'].stars).toBe(1);
    expect(s.current.stats?.['p2']?.starsLost).toBe(1); // counts for the Unlucky Star
    expect(s.current.pendingQueue).toHaveLength(0);
  });

  it("boosBargain: no Star deal without enough coins or from a player with no Star", () => {
    let poor = patch(patch(mk2(), 'p1', { coins: CONFIG.booBargainStarCost - 1 }), 'p2', { stars: 1 });
    poor = stealStar(landOnBoo(poor));
    expect(poor.current.players['p1'].stars).toBe(0);
    expect(poor.current.players['p2'].stars).toBe(1);
    let empty = patch(mk2(), 'p1', { coins: 40 });
    empty = stealStar(landOnBoo(empty));
    expect(empty.current.players['p1'].coins).toBe(40 + CONFIG.landingCoins); // nothing paid
    expect(empty.current.players['p1'].stars).toBe(0);
  });

  it("boosBargain: you can't steal from yourself", () => {
    const s = landOnBoo(patch(mk2(), 'p1', { coins: 40, stars: 1 }));
    expect(stealStar(s, 'p1')).toBe(s);
  });

  it("boosBargain: undo gives the Star back", () => {
    const before = landOnBoo(patch(patch(mk2(), 'p1', { coins: 40 }), 'p2', { stars: 1 }));
    const after = dispatch(stealStar(before), { type: 'undo', id: 'u1' });
    expect(after.current.players['p2'].stars).toBe(1);
    expect(after.current.players['p1'].coins).toBe(before.current.players['p1'].coins);
  });

  it("boosBargain: skip leaves coins unchanged", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.3));
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'booBargain', choice: 'skip' } });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.landingCoins);
    expect(s.current.pendingQueue).toHaveLength(0);
  });

  it("hauntedMirror: swaps board positions (rng=[0.45, 0])", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = patch(s, 'p2', { space: 30 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.45, 0));
    // After landing, p1.space is updated to 17, then swapped with p2.space=30
    expect(s.current.players['p1'].space).toBe(30);
    expect(s.current.players['p2'].space).toBe(17);
  });

  it("starShuffle: moves star to a different spot (rng=[0.6, 0])", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    // rng=0.6 → starShuffle; rng=0 → picks others[0] = spot 2 (current=1)
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.6, 0));
    expect(s.current.starSpot).toBe(2);
  });

  it("starShuffle: the TV always gets a 'Star moved' notice, even with one player", () => {
    let s = initialStore();
    s = dispatch(s, { type: 'join', id: 'j1', playerId: 'p1', character: 'Mario', realName: 'Mia', color: '#E63946' });
    s = dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1'] }, () => 0);
    s = patch(s, 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.6, 0));
    const tv = (s.current.changes ?? []).filter(c => c.starMovedTo && c.playerId === TV_ONLY);
    expect(tv).toHaveLength(1);
    expect(tv[0].starMovedTo).toBe(s.current.starSpot);
    expect(tv[0].reason).toBe("Star Shuffle");
    // the lander gets no separate Star notice (their event popup says it)
    expect((s.current.changes ?? []).some(c => c.starMovedTo && c.playerId === 'p1')).toBe(false);
  });

  it("the TV gets a 'Star moved' notice when the host moves the Star, and undo removes it", () => {
    const before = mk2();
    const s = dispatch(before, { type: 'moveStar', id: 'm1', newSpot: 3 });
    expect((s.current.changes ?? []).filter(c => c.starMovedTo === 3).map(c => c.playerId).sort()).toEqual([TV_ONLY, 'p1', 'p2'].sort());
    const undone = dispatch(s, { type: 'undo', id: 'u1' });
    expect((undone.current.changes ?? []).some(c => c.starMovedTo)).toBe(false);
  });

  it("shootingStar: waits for the player to spin, then the drawn player pays 1 coin", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.9));
    expect(s.current.pendingQueue[0]).toEqual({ type: 'shootingStar' });
    expect(s.current.players['p1'].coins).toBe(15); // nothing yet
    s = dispatch(s, { type: 'answerPending', id: 'a1', playerId: 'p1', answer: { type: 'shootingStar' } }, seq(0));
    expect(s.current.players['p1'].coins).toBe(16 + CONFIG.landingCoins); // +1 from p2 (only other player)
    expect(s.current.players['p2'].coins).toBe(14);
    expect(s.current.pendingQueue).toEqual([]);
  });

  it("shootingStar: a broke player gives 0 (clamped)", () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = patch(s, 'p2', { coins: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.9));
    s = dispatch(s, { type: 'answerPending', id: 'a1', playerId: 'p1', answer: { type: 'shootingStar' } }, seq(0));
    expect(s.current.players['p1'].coins).toBe(15 + CONFIG.landingCoins); // gained nothing
    expect(s.current.log[1].description).toMatch(/^Shooting Star: \S+ Has No Coins$/);
    expect(s.current.log[1].notes?.['p2']).toBe('Shooting Star: Drawn, but You Have No Coins');
    expect(s.current.players['p2'].coins).toBe(0);
  });

  it("shootingStar: the spin picks how many of the others pay, and which", () => {
    let s = initialStore();
    for (const [id, c] of [['p1', 'Mario'], ['p2', 'Luigi'], ['p3', 'Peach'], ['p4', 'Daisy']]) {
      s = dispatch(s, { type: 'join', id: `j-${id}`, playerId: id, character: c, realName: id, color: '#fff' });
    }
    s = dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1', 'p2', 'p3', 'p4'] });
    s = patch(s, 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.9));
    // count: rng 0.5 → 1 + floor(0.5 × 3) = 2 players; shuffle with rng 0 keeps a fixed order
    s = dispatch(s, { type: 'answerPending', id: 'a1', playerId: 'p1', answer: { type: 'shootingStar' } }, seq(0.5, 0, 0));
    const paid = ['p2', 'p3', 'p4'].filter(id => s.current.players[id].coins === CONFIG.startCoins - 1);
    expect(paid).toHaveLength(2);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 2 + CONFIG.landingCoins);
    // Says who pays whom; each player reads their own version
    const line = s.current.log[1];
    expect(line.description).toMatch(/^Shooting Star: p\d and p\d Each Pay p1 1 Coin$/);
    expect(line.notes?.['p1']).toMatch(/^Shooting Star: p\d and p\d Each Pay You 1 Coin$/);
    for (const id of paid) expect(line.notes?.[id]).toBe('Shooting Star: You Pay p1 1 Coin');
    expect(s.current.log[1].big).toBe(true); // others paid: the screen and the other phones pop it up
  });
});

describe('vs space and 1 vs 1 battles', () => {
  /** p1 lands on VS and challenges p2 for 2 coins. */
  function challenged(): GameStore {
    let s = patch(mk2(), 'p1', { space: 9 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 });
    return dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p2', stake: 2 } });
  }

  /** As challenged(), then p2 picks Deathroll. */
  function inDeathroll(): GameStore {
    return dispatch(challenged(), { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId: 'deathroll' } });
  }

  it('landing on VS queues chooseVsOpponent', () => {
    let s = patch(mk2(), 'p1', { space: 9 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
  });

  it('the challenge is not big: the screen shows its challenge banner instead of a popup', () => {
    const line = challenged().current.log.find(e => e.description.startsWith('VS Battle:'))!;
    expect(line.big).toBeFalsy();
  });

  it('cannot challenge yourself', () => {
    let s = patch(mk2(), 'p1', { space: 9 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 });
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p1', stake: 2 } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
  });

  it('choosing an opponent and stake lets the opponent pick the battle', () => {
    const s = challenged();
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle', attackerId: 'p1', defenderId: 'p2', stake: 2 });
  });

  it('only the challenged player can pick the battle', () => {
    let s = challenged();
    s = dispatch(s, { type: 'answerPending', id: 'e3', playerId: 'p1', answer: { type: 'chooseVsBattle', battleId: 'deathroll' } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle' });
  });

  it('an unknown battle is ignored', () => {
    let s = challenged();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    s = dispatch(s, { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId: 'nope' as any } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle' });
  });

  /** p1 (coins a) lands on VS against p2 (coins b) and offers the given stake. */
  function offer(a: number, b: number, stake: number): GameStore {
    let s = patch(mk2(), 'p1', { space: 9, coins: a });
    s = patch(s, 'p2', { coins: b });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 });
    return dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p2', stake } });
  }

  it('the challenger can stake up to what the poorer player has', () => {
    expect(offer(20, 7, 7).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle', stake: 7 });
    expect(offer(4, 30, 4).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle', stake: 4 });
  });

  it('a stake above the poorer player\'s coins is refused', () => {
    expect(offer(20, 7, 8).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
  });

  it('a stake below the minimum, or not a whole number, is refused', () => {
    expect(offer(20, 20, 0).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
    expect(offer(20, 20, 2.5).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
  });

  it('if a player has 0 coins the battle is played for 0', () => {
    expect(offer(20, 0, 0).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle', stake: 0 });
    expect(offer(20, 0, 1).current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
  });

  it('picking Deathroll starts a deathroll with the challenger rolling first', () => {
    const s = inDeathroll();
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'deathroll', stake: 2, currentRollerId: 'p1', currentMax: CONFIG.deathrollStart });
  });

  it('the server rolls: a non-1 roll lowers the max and swaps the roller', () => {
    let s = inDeathroll();
    // rng=0.495 → floor(0.495*100)+1 = 50
    s = dispatch(s, { type: 'answerPending', id: 'e4', playerId: 'p1', answer: { type: 'deathroll' } }, seq(0.495));
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'deathroll', currentMax: 50, lastRoll: 50, currentRollerId: 'p2' });
  });

  it('only the current roller can roll', () => {
    let s = inDeathroll();
    const before = s.current.pendingQueue[0];
    s = dispatch(s, { type: 'answerPending', id: 'e4', playerId: 'p2', answer: { type: 'deathroll' } }, seq(0.5));
    expect(s.current.pendingQueue[0]).toEqual(before);
  });

  it('rolling 1 ends the deathroll: roller pays the stake', () => {
    let s = inDeathroll();
    s = dispatch(s, { type: 'answerPending', id: 'e4', playerId: 'p1', answer: { type: 'deathroll' } }, seq(0.495)); // 50
    s = dispatch(s, { type: 'answerPending', id: 'e5', playerId: 'p2', answer: { type: 'deathroll' } }, seq(0)); // 1
    expect(s.current.players['p1'].coins).toBe(17 + CONFIG.landingCoins);
    expect(s.current.players['p2'].coins).toBe(13);
    const result = s.current.log.find(l => / Beat /.test(l.description));
    expect(result?.big).toBe(true); // the result pops up on the screen
    expect(result?.description).toMatch(/: \S+ Beat \S+ and Wins \d+ Coins?$/);
    expect(result?.notes?.['p2']).toMatch(/: You Lost to \S+$/); // the loser's popup: no "+" under "You lost"
    expect(result?.notes?.['p1']).toMatch(/: You Beat \S+ and Win \d+ Coins?$/);
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.turnIndex).toBe(1);
  });

  const QUOTE = { id: 'q1', kind: 'quote' as const, quote: 'Always late, never sorry' };
  const PHOTO = { id: 'ph1', kind: 'photo' as const };

  /** As challenged(), then p2 picks a quiz battle with the submission the server picked. */
  function picked(battleId: 'guessTheQuote' | 'zoomedPhoto' = 'guessTheQuote', submission: { id: string; kind: 'quote' | 'photo'; quote?: string } = QUOTE): GameStore {
    return dispatch(challenged(), { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId, submission } });
  }
  /** As picked(), then both are ready and the countdown is over. */
  function inQuiz(battleId: 'guessTheQuote' | 'zoomedPhoto' = 'guessTheQuote', submission: { id: string; kind: 'quote' | 'photo'; quote?: string } = QUOTE): GameStore {
    return started(picked(battleId, submission));
  }

  it('picking a quiz battle shows the submission and waits for the host', () => {
    const s = inQuiz();
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'vsBattle', battleId: 'guessTheQuote', stake: 2, quiz: { id: 'q1', kind: 'quote', quote: 'Always late, never sorry' } });
    expect(s.current.usedSubmissions).toEqual(['q1']);
    expect(s.current.turnIndex).toBe(0);
  });

  it('the quote shows once both duelists are ready, after a countdown; nobody can guess before', () => {
    let s = picked();
    s = guess(s, 'p1', 'Joe');
    expect(quizOf(s).guesses).toBeUndefined();
    s = dispatch(s, { type: 'quizReady', id: 'r1', playerId: 'p1' });
    expect(quizOf(s)).toMatchObject({ ready: ['p1'] });
    expect(quizOf(s).startedAt).toBeUndefined();
    s = dispatch(s, { type: 'quizReady', id: 'r2', playerId: 'p2' });
    expect(quizOf(s).startedAt).toBeGreaterThan(Date.now() + 1000); // counting down
    s = guess(s, 'p1', 'Joe');
    expect(quizOf(s).guesses).toBeUndefined();
  });

  it('everyone may guess, not only the duelists', () => {
    let s = inQuiz();
    s = guess(s, 'p1', 'Kevin');
    s = guess(s, 'p1', 'Joe');            // locked
    s = guess(s, 'p3', 'Joe');            // not a player
    expect(quizOf(s).guesses).toEqual({ p1: 'Kevin' });
  });

  it('time up: a phone can only end the guessing once the time is really over', () => {
    let s = inQuiz();
    s = dispatch(s, { type: 'quizTimeUp', id: 't1', playerId: 'p1', answer: 'Joe' });
    expect(quizOf(s).answer).toBeUndefined();
    s = { ...s, current: { ...s.current, pendingQueue: [{ ...s.current.pendingQueue[0], quiz: { ...quizOf(s), startedAt: Date.now() - CONFIG.quizGuessSeconds * 1000 - 1 } } as never, ...s.current.pendingQueue.slice(1)] } };
    s = dispatch(s, { type: 'quizTimeUp', id: 't2', playerId: 'p1', answer: 'Joe' });
    expect(quizOf(s).answer).toBe('Joe');
  });

  it('both right: the one who locked in first wins', () => {
    let s = guess(guess(inQuiz(), 'p2', 'Joe'), 'p1', 'Joe');
    const q = quizOf(s);
    s = { ...s, current: { ...s.current, pendingQueue: [{ ...s.current.pendingQueue[0], quiz: { ...q, guessAt: { p2: 100, p1: 200 } } } as never] } };
    s = payOut(dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' }));
    expect(s.current.players['p2'].coins).toBe(17);
    expect(s.current.players['p1'].coins).toBe(13 + CONFIG.landingCoins);
  });

  it('a photo with a full version is marked, so the TV can show it at the reveal', () => {
    const s = inQuiz('zoomedPhoto', { id: 'ph2', kind: 'photo', hasFull: true } as never);
    expect(s.current.pendingQueue[0]).toMatchObject({ quiz: { id: 'ph2', kind: 'photo', hasFull: true } });
  });

  it('a quiz battle without a submission, or with the wrong kind, is refused', () => {
    let s = dispatch(challenged(), { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId: 'guessTheQuote' } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle' });
    s = dispatch(challenged(), { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId: 'guessTheQuote', submission: PHOTO } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle' });
  });

  it('a submission already shown this game is refused', () => {
    const s0 = challenged();
    const s = dispatch({ ...s0, current: { ...s0.current, usedSubmissions: ['q1'] } },
      { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId: 'guessTheQuote', submission: QUOTE } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle' });
  });

  const guess = (s: GameStore, playerId: string, g: string) =>
    dispatch(s, { type: 'quizGuess', id: `g-${playerId}-${g}`, playerId, guess: g });

  const payOut = (s: GameStore) => dispatch(s, { type: 'resolveVsBattle', id: 'pay' });

  it('reveal shows the answer; the host\'s pay out gives the right guess the stake and the game goes on', () => {
    let s = inQuiz('zoomedPhoto', PHOTO);
    s = guess(s, 'p1', 'Kevin');
    s = guess(s, 'p2', 'Joe');
    expect(s.current.pendingQueue[0]).toMatchObject({ quiz: { guesses: { p1: 'Kevin', p2: 'Joe' } } });
    s = payOut(s);
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'vsBattle' }); // reveal first
    s = dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'vsBattle', quiz: { answer: 'Joe' } }); // still on the TV
    expect(s.current.players['p2'].coins).toBe(15);
    expect(s.current.log[0].description).toBe('The Photo Shows Joe! Right: Bob (1 of 2)');
    // the guesses decide, whatever winner is sent
    s = dispatch(s, { type: 'resolveVsBattle', id: 'pay', winnerId: 'p1' });
    expect(s.current.players['p2'].coins).toBe(17);
    expect(s.current.players['p1'].coins).toBe(13 + CONFIG.landingCoins);
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.turnIndex).toBe(1);
  });

  it('a guess is locked once picked, only a guest, only before the reveal', () => {
    let s = inQuiz();
    s = guess(s, 'p1', 'Kevin');
    s = guess(s, 'p1', 'Joe');            // locked
    s = guess(s, 'p3', 'Joe');            // not in the battle
    s = guess(s, 'p2', 'Nobody');         // not a guest
    expect((s.current.pendingQueue[0] as { quiz: { guesses: object } }).quiz.guesses).toEqual({ p1: 'Kevin' });
    s = dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' });
    s = guess(s, 'p2', 'Joe');            // too late
    expect((s.current.pendingQueue[0] as { quiz: { guesses: object } }).quiz.guesses).toEqual({ p1: 'Kevin' });
    // p2 never guessed, so counts as wrong: p1 was wrong too, a tie
    expect(quizWinner(s.current.pendingQueue[0] as never)).toBeNull();
  });

  it('both wrong is a tie: no coins move, and undo brings the revealed battle back', () => {
    let s = guess(guess(inQuiz('zoomedPhoto', PHOTO), 'p1', 'Kevin'), 'p2', 'Khoa');
    s = payOut(dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' }));
    expect(s.current.players['p1'].coins).toBe(15 + CONFIG.landingCoins);
    expect(s.current.players['p2'].coins).toBe(15);
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.turnIndex).toBe(1);
    expect(s.current.log[1].description).toMatch(/Nobody Guessed Right/);
    expect(s.current.log[1].big).toBe(true); // a tie touches both: the screen pops it up
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'vsBattle', quiz: { answer: 'Joe' } });
  });

  it('both right at the very same moment is a tie', () => {
    let s = guess(guess(inQuiz(), 'p1', 'Joe'), 'p2', 'Joe');
    const q = quizOf(s);
    s = { ...s, current: { ...s.current, pendingQueue: [{ ...s.current.pendingQueue[0], quiz: { ...q, guessAt: { p1: 100, p2: 100 } } } as never] } };
    s = payOut(dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' }));
    expect(s.current.players['p1'].coins).toBe(15 + CONFIG.landingCoins);
    expect(s.current.players['p2'].coins).toBe(15);
    expect(s.current.log[1].description).toMatch(/Both Right at the Same Moment/);
  });

  it('reveal without an answer, or twice, changes nothing', () => {
    let s = inQuiz();
    expect(dispatch(s, { type: 'revealQuizAnswer', id: 'v0' }).current.pendingQueue[0]).not.toHaveProperty('quiz.answer');
    s = dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' });
    s = dispatch(s, { type: 'revealQuizAnswer', id: 'v2', answer: 'Kevin' });
    expect(s.current.pendingQueue[0]).toMatchObject({ quiz: { answer: 'Joe' } });
  });

  it('undo takes the submission back, so it can be shown again', () => {
    let s = inQuiz();
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.usedSubmissions ?? []).toEqual([]);
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle' });
  });

  it('resolveVsBattle does nothing when no quiz battle is waiting', () => {
    let s = inDeathroll();
    const before = s.current;
    s = dispatch(s, { type: 'resolveVsBattle', id: 'r1', winnerId: 'p1' });
    expect(s.current.pendingQueue).toEqual(before.pendingQueue);
    expect(s.current.players).toEqual(before.players);
  });
});

describe('answerPending responder', () => {
  it('another player cannot answer the current player\'s step', () => {
    let s = patch(mk2(), 'p1', { space: 9 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 });
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p2', answer: { type: 'chooseVsOpponent', opponentId: 'p1', stake: 1 } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
  });
});

describe('shop space', () => {
  it('landing on shop queues a shop pending step', () => {
    let s = patch(mk2(), 'p1', { space: 50 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 51 });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'shop', shopId: 1 });
  });

  it('buying an item deducts its price and adds it to inventory', () => {
    let s = patch(mk2(), 'p1', { space: 50 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 51 });
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'shop', itemId: 'mushroom' } });
    expect(s.current.players['p1'].items).toContain('mushroom');
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins - 3 + CONFIG.landingCoins); // mushroom costs 3
  });

  it('cannot buy when player cannot afford the item', () => {
    let s = patch(mk2(), 'p1', { space: 50, coins: 2 }); // below mushroom price of 3
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 51 });
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'shop', itemId: 'mushroom' } });
    expect(s.current.players['p1'].items).not.toContain('mushroom');
    expect(s.current.players['p1'].coins).toBe(2 + CONFIG.landingCoins);
  });

  it('passing a shop en route queues a shop visit before the space effect', () => {
    // 48 → 49 → 50 → 51(shop 1) → 52 → 53 → 54(event)
    let s = patch(mk2(), 'p1', { space: 48 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 54 });
    // Queue should start with shop(1), then applySpace(54)
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'shop', shopId: 1 });
    expect(s.current.pendingQueue[1]).toMatchObject({ type: 'applySpace', spaceId: 54 });
  });
});

describe('bowser space', () => {
  it('rounds 1-4: costs 5 coins (asleep)', () => {
    let s = patch(mk2(), 'p1', { space: 14 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 });
    expect(s.current.round).toBe(1);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins - CONFIG.bowserSleepCost);
  });

  // Bowser wheel weights: bowsersToll=2, starGrab=1, bowserTax=2, bowserRevolution=1, bowsersCharity=2, coinSwap=1, fakeGift=2 (total=11)
  it('round 5+: bowsersToll (rng=0) loses half coins', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0));
    expect(s.current.players['p1'].coins).toBe(8); // 15 - floor(15/2)=7 = 8
  });

  it('round 5+: starGrab (rng=0.25) loses 20 coins if no star', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.25));
    expect(s.current.players['p1'].coins).toBe(0); // 15-20 clamped to 0
  });

  it('round 5+: starGrab loses 1 star when player has one', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14, stars: 2 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.25));
    expect(s.current.players['p1'].stars).toBe(1);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins); // coins unchanged
  });

  it('round 5+: bowserTax (rng=0.35) hits every player', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.35));
    expect(s.current.players['p1'].coins).toBe(10);
    expect(s.current.players['p2'].coins).toBe(10);
  });

  it('round 5+: bowserRevolution (rng=0.5) redistributes coins equally', () => {
    let s = withRound(mk2(), 5);
    s = patch(s, 'p1', { space: 14, coins: 10 });
    s = patch(s, 'p2', { coins: 20 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.5));
    expect(s.current.players['p1'].coins).toBe(15); // (10+20)/2 = 15
    expect(s.current.players['p2'].coins).toBe(15);
  });

  it("round 5+: Bowser's Charity (rng=0.65) gives 10 coins to the last of the others", () => {
    let s = withRound(mk3p(), 5);
    s = patch(patch(patch(s, 'p1', { space: 14, coins: 30 }), 'p2', { coins: 4, stars: 1 }), 'p3', { coins: 8 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.65, 0));
    expect(s.current.players['p1'].coins).toBe(20);
    expect(s.current.players['p3'].coins).toBe(18); // no Star: last, even with more coins than p2
    expect(s.current.log[0].description).toContain('to Cy (Last Place)');
    expect(pops(s, 'e1').map(c => [c.playerId, c.coins]).sort()).toEqual([['p1', -10], ['p3', 10]]);
  });

  it("Bowser's Charity: with fewer than 10 coins the lander gives all they have", () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14, coins: 4 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.65, 0));
    expect(s.current.players['p1'].coins).toBe(0);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins + 4);
    expect(s.current.log[0].description).toContain('(All They Had)');
  });

  it('round 5+: Coin Swap (rng=0.78) swaps coins with a random other player', () => {
    let s = withRound(patch(patch(mk2(), 'p1', { space: 14, coins: 3 }), 'p2', { coins: 40 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.78, 0));
    expect(s.current.players['p1'].coins).toBe(40);
    expect(s.current.players['p2'].coins).toBe(3);
    expect(pops(s, 'e1').every(c => c.bowserSpin)).toBe(true);
  });

  it('round 5+: fakeGift (rng=0.85) gives 1 coin', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14 }), 5);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.85));
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 1);
  });
});

// ─── Star offer ───────────────────────────────────────────────────────────────

describe('star offer', () => {
  it('shows star offer when guaranteed route crosses the star (all)', () => {
    // Star 1 (between 11→12). From 3 to 12 (10 steps), only path crosses star 1.
    let s = patch(mk2(), 'p1', { space: 3, coins: 25 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 12 });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'starOffer', starSpot: 1 });
  });

  it('shows star offer when some routes cross the star (some)', () => {
    // Star 2 (between 26→27). From 24 to 32: via 29–31 skips star, via 4…28 crosses (9 steps).
    let s = withStarSpot(patch(mk2(), 'p1', { space: 24, coins: 25 }), 2);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 32 });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'starOffer', starSpot: 2 });
  });

  it('no star offer when route does not cross the star', () => {
    // Path 1→5 does not pass 11→12.
    let s = patch(mk2(), 'p1', { space: 1, coins: 25 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0));
    expect(s.current.pendingQueue.some(p => p.type === 'starOffer')).toBe(false);
  });

  it('no star offer when player cannot afford it', () => {
    // Player has 15 coins, starPrice is 20 → no offer shown
    let s = patch(mk2(), 'p1', { space: 3 }); // 15 coins < 20
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 12 }, seq(0));
    expect(s.current.players['p1'].space).toBe(12); // moved, just no offer
    expect(s.current.pendingQueue.some(p => p.type === 'starOffer')).toBe(false);
  });

  it('buying the star deducts price, increments stars, moves star', () => {
    let s = patch(mk2(), 'p1', { space: 3, coins: 25 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 12 });
    // rng=0 for pickOtherStarSpot: others=[2,3,4] → index 0 → spot 2
    // Then space 12 is 'lucky', rng=0 again → coins +5
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'starOffer', buy: true } }, seq(0));
    expect(s.current.players['p1'].stars).toBe(1);
    expect(s.current.players['p1'].coins).toBe(10 + CONFIG.landingCoins); // 25-20+5 (lucky)
    expect(s.current.starSpot).toBe(2); // moved from 1 to 2
  });

  it('skipping the star does not deduct coins', () => {
    let s = patch(mk2(), 'p1', { space: 3, coins: 25 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 12 });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'starOffer' });
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'starOffer', buy: false } }, seq(0));
    expect(s.current.players['p1'].stars).toBe(0);
    expect(s.current.starSpot).toBe(1); // unchanged
  });
});

// ─── Turn management ──────────────────────────────────────────────────────────

describe('turn management', () => {
  it('advances to next player after a completed turn', () => {
    let s = patch(mk2(), 'p1', { space: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 1 });
    expect(s.current.turnIndex).toBe(1);
  });

  it('wrong player cannot enter a space on another player\'s turn', () => {
    let s = patch(mk2(), 'p2', { space: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p2', spaceId: 1 });
    // p2's space and coins should be unchanged; it's p1's turn
    expect(s.current.turnIndex).toBe(0);
    expect(s.current.players['p2'].space).toBe(0);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins);
  });

  it('after the last player phase becomes minigame', () => {
    let s = mk2();
    s = patch(s, 'p1', { space: 0 });
    s = patch(s, 'p2', { space: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 1 });
    s = dispatch(s, { type: 'enterSpace', id: 'e2', playerId: 'p2', spaceId: 1 });
    expect(s.current.phase).toBe('minigame');
  });

  it('nextRound increments round and returns to playing', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, { type: 'nextRound', id: 'nr1' });
    expect(s.current.phase).toBe('playing');
    expect(s.current.round).toBe(2);
    expect(s.current.turnIndex).toBe(0);
  });

  it('nextRound after final round transitions to finished', () => {
    let s = withPhase(withRound(mk2(), CONFIG.rounds), 'minigame');
    s = dispatch(s, { type: 'nextRound', id: 'nr8' });
    expect(s.current.phase).toBe('finished');
  });

  it('skipTurn advances without space effects', () => {
    let s = mk2();
    s = dispatch(s, { type: 'skipTurn', id: 'st1' });
    expect(s.current.turnIndex).toBe(1);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins); // unchanged
  });
});

// ─── Minigame payout ──────────────────────────────────────────────────────────

describe('drawLetter (Stadt Land Fluss)', () => {
  /** Minigame phase with Stadt Land Fluss drawn. */
  function slf(): GameStore {
    const s = withPhase(mk2(), 'minigame');
    return { ...s, current: { ...s.current, minigameId: 'stadtLandFluss', minigameLetters: [] } };
  }

  it('draws one letter per round, never the same twice, and stops after the last round', () => {
    let s = slf();
    // rng 0 always takes the first letter still free
    for (let i = 0; i < 4; i++) s = dispatch(s, { type: 'drawLetter', id: `l${i}` }, () => 0);
    expect(s.current.minigameLetters).toEqual(['A', 'B', 'C']);
    expect(s.current.log[0].description).toBe('Letter, Round 3 of 3: C');
  });

  it('does nothing for a game without letters', () => {
    const s0 = withPhase(mk2(), 'minigame');
    const s = dispatch({ ...s0, current: { ...s0.current, minigameId: 'cupFlip' } }, { type: 'drawLetter', id: 'l1' });
    expect(s.current.minigameLetters ?? []).toEqual([]);
  });

  it('the next round clears the letters; undo takes one back', () => {
    let s = dispatch(slf(), { type: 'drawLetter', id: 'l1' }, () => 0.5);
    expect(s.current.minigameLetters).toEqual(['N']);
    expect(dispatch(s, { type: 'undo', id: 'u1' }).current.minigameLetters).toEqual([]);
    s = dispatch(s, { type: 'nextRound', id: 'n1' });
    expect(s.current.minigameLetters).toEqual([]);
  });
});

describe('drawMinigame', () => {
  it('draws a game only after the round is over', () => {
    const s = dispatch(mk2(), { type: 'drawMinigame', id: 'd1' });
    expect(s.current.minigameId ?? null).toBeNull();
  });

  it('draws a random game and records it as played', () => {
    const s = dispatch(withPhase(mk2(), 'minigame'), { type: 'drawMinigame', id: 'd1' }, seq(0));
    expect(s.current.minigameId).toBe(MINIGAMES[0].id);
    expect(s.current.playedMinigames).toEqual([MINIGAMES[0].id]);
  });

  it('cannot draw twice in the same round', () => {
    let s = dispatch(withPhase(mk2(), 'minigame'), { type: 'drawMinigame', id: 'd1' }, seq(0));
    s = dispatch(s, { type: 'drawMinigame', id: 'd2' }, seq(0.99));
    expect(s.current.minigameId).toBe(MINIGAMES[0].id);
    expect(s.current.playedMinigames).toHaveLength(1);
  });

  it('nextRound clears the drawn game', () => {
    let s = dispatch(withPhase(mk2(), 'minigame'), { type: 'drawMinigame', id: 'd1' }, seq(0));
    s = dispatch(s, { type: 'nextRound', id: 'n1' });
    expect(s.current.minigameId).toBeNull();
  });

  it('never draws the same game twice across all 8 rounds', () => {
    let s = mk2();
    for (let r = 1; r <= CONFIG.rounds; r++) {
      s = withPhase(s, 'minigame');
      s = dispatch(s, { type: 'drawMinigame', id: `d${r}` }, seq(0)); // rng=0 always picks the first left
      s = dispatch(s, { type: 'nextRound', id: `n${r}` });
    }
    const played = s.current.playedMinigames ?? [];
    expect(played).toHaveLength(CONFIG.rounds);
    expect(new Set(played).size).toBe(CONFIG.rounds);
  });

  it('undo puts the drawn game back', () => {
    const before = withPhase(mk2(), 'minigame');
    let s = dispatch(before, { type: 'drawMinigame', id: 'd1' });
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.minigameId ?? null).toBeNull();
    expect(s.current.playedMinigames ?? []).toHaveLength(0);
  });
});

describe('payMinigame', () => {
  it('ranked: pays 1st/2nd/3rd/other from the config', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, {
      type: 'payMinigame', id: 'mg1', gameId: 'cupHead',
      rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 4 }],
    });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + MINIGAME_PAYOUTS[1]);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins + MINIGAME_PAYOUT_OTHER);
  });

  it('ranked team game: members sharing a place get the same payout', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, {
      type: 'payMinigame', id: 'mg1', gameId: 'candlePlate',
      rankings: [{ playerId: 'p1', rank: 2 }, { playerId: 'p2', rank: 2 }],
    });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + MINIGAME_PAYOUTS[2]);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins + MINIGAME_PAYOUTS[2]);
  });

  it('two teams: winners and losers', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, {
      type: 'payMinigame', id: 'mg1', gameId: 'cupFlip',
      rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 2 }],
    });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + TWO_TEAM_PAYOUTS.winner);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins + TWO_TEAM_PAYOUTS.loser);
  });

  it('top two (Cup crush): both winners get 10, everyone else 3; each popup says the place', () => {
    let s = withPhase(mk3p(), 'minigame');
    s = dispatch(s, {
      type: 'payMinigame', id: 'mg1', gameId: 'cupCrush',
      rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 1 }, { playerId: 'p3', rank: 2 }],
    });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + TOP_TWO_PAYOUTS.winner);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins + TOP_TWO_PAYOUTS.winner);
    expect(s.current.players['p3'].coins).toBe(CONFIG.startCoins + TOP_TWO_PAYOUTS.other);
    expect(pops(s, 'mg1').find(c => c.playerId === 'p3')?.reason).toBe(`Blindfold cup crush: Everyone Else, +${TOP_TWO_PAYOUTS.other} Coins`);
    expect(s.current.minigameResult?.rows.map(r => r.playerId)).toEqual(['p1', 'p2', 'p3']);
    expect(s.current.log[0].description).toBe('Blindfold cup crush: Mia & Bob win');
  });

  it('pays out once per round; another draw is refused after paying', () => {
    let s = withPhase(mk2(), 'minigame');
    s = { ...s, current: { ...s.current, minigameId: 'cupHead', playedMinigames: ['cupHead'] } };
    const paid = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'cupHead', rankings: [{ playerId: 'p1', rank: 1 }] });
    expect(dispatch(paid, { type: 'payMinigame', id: 'mg2', gameId: 'cupHead', rankings: [{ playerId: 'p1', rank: 1 }] })).toBe(paid);
    expect(dispatch(paid, { type: 'redrawMinigame', id: 'rd' })).toBe(paid);
  });

  it('redrawMinigame: draws another game and puts the first one back', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, { type: 'drawMinigame', id: 'd1' }, seq(0));
    const first = s.current.minigameId!;
    s = dispatch(s, { type: 'redrawMinigame', id: 'd2' }, seq(0));
    expect(s.current.minigameId).not.toBe(first);
    expect(s.current.playedMinigames).toEqual([s.current.minigameId]);
  });

  it('catcher: catcher gets base + per catch, everyone else base − per caught', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'dontGetCaught', rankings: [], catcherId: 'p1', caught: 4 });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CATCHER_PAYOUTS.catcherBase + 4 * CATCHER_PAYOUTS.perCatch);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins + CATCHER_PAYOUTS.dodgerBase - 4 * CATCHER_PAYOUTS.perCaught);
  });

  it('every minigame in the config has a known payout type', () => {
    for (const g of MINIGAMES) {
      expect(['ranked', 'twoTeam', 'topTwo', 'catcher']).toContain(g.payout);
    }
  });

  it('ignores an unknown game', () => {
    let s = withPhase(mk2(), 'minigame');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    s = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'nope' as any, rankings: [{ playerId: 'p1', rank: 1 }] });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins);
  });

  it('ignores payMinigame outside minigame phase', () => {
    let s = mk2();
    s = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'cupHead', rankings: [{ playerId: 'p1', rank: 1 }] });
    expect(s.current.phase).toBe('playing');
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins);
  });
});

// ─── Host actions ─────────────────────────────────────────────────────────────

describe('hostAdjust', () => {
  it('adjusts coins and stars directly', () => {
    let s = mk2();
    s = dispatch(s, { type: 'hostAdjust', id: 'ha1', playerId: 'p1', coinDelta: 5, starDelta: 2 });
    expect(s.current.players['p1'].coins).toBe(20);
    expect(s.current.players['p1'].stars).toBe(2);
  });

  it('coins cannot go below 0 via hostAdjust', () => {
    let s = mk2();
    s = dispatch(s, { type: 'hostAdjust', id: 'ha1', playerId: 'p1', coinDelta: -100 });
    expect(s.current.players['p1'].coins).toBe(0);
  });

  it('moveStar changes the active star spot', () => {
    let s = mk2();
    s = dispatch(s, { type: 'moveStar', id: 'ms1', newSpot: 3 });
    expect(s.current.starSpot).toBe(3);
  });
});

// ─── Use item ─────────────────────────────────────────────────────────────────

describe('useItem', () => {
  it('shell: target loses 8 coins, item is consumed', () => {
    expect(CONFIG.shellCost).toBe(8);
    let s = patch(mk2(), 'p1', { items: ['shell'] });
    s = dispatch(s, { type: 'useItem', id: 'ui1', playerId: 'p1', itemId: 'shell', targetId: 'p2' });
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins - CONFIG.shellCost);
    expect(s.current.players['p1'].items).not.toContain('shell');
  });

  it('warpCard: swaps positions', () => {
    let s = patch(mk2(), 'p1', { space: 10, items: ['warpCard'] });
    s = patch(s, 'p2', { space: 30 });
    s = dispatch(s, { type: 'useItem', id: 'ui1', playerId: 'p1', itemId: 'warpCard', targetId: 'p2' });
    expect(s.current.players['p1'].space).toBe(30);
    expect(s.current.players['p2'].space).toBe(10);
  });

  it('booBell: steals everything when the target has less than the cap', () => {
    let s = patch(mk2(), 'p1', { items: ['booBell'] });
    s = patch(s, 'p2', { coins: 5 }); // has less than booBellMax
    s = dispatch(s, { type: 'useItem', id: 'ui1', playerId: 'p1', itemId: 'booBell', targetId: 'p2' });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 5); // stole all 5
    expect(s.current.players['p2'].coins).toBe(0);
  });

  it('booBell: capped at booBellMax (15) when the target has more', () => {
    let s = patch(mk2(), 'p1', { items: ['booBell'] });
    s = patch(s, 'p2', { coins: 40 });
    s = dispatch(s, { type: 'useItem', id: 'ui1', playerId: 'p1', itemId: 'booBell', targetId: 'p2' });
    expect(CONFIG.booBellMax).toBe(15);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 15);
    expect(s.current.players['p2'].coins).toBe(40 - 15);
  });

  it('cannot use an item you do not have', () => {
    let s = mk2();
    const coinsBefore = s.current.players['p1'].coins;
    s = dispatch(s, { type: 'useItem', id: 'ui1', playerId: 'p1', itemId: 'shell' });
    // Item not in inventory — no effect
    expect(s.current.players['p1'].items).toHaveLength(0);
    expect(s.current.players['p1'].coins).toBe(coinsBefore);
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins);
  });
});

// ─── Idempotency ──────────────────────────────────────────────────────────────

describe('idempotency', () => {
  it('the same action ID is processed only once', () => {
    let s = patch(mk2(), 'p1', { space: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'dup', playerId: 'p1', spaceId: 1 });
    const after = s;
    s = dispatch(s, { type: 'enterSpace', id: 'dup', playerId: 'p1', spaceId: 1 });
    expect(s).toBe(after); // exact same reference → no change
  });
});

// ─── Undo ─────────────────────────────────────────────────────────────────────

describe('undo', () => {
  it('restores state before the last action', () => {
    let s = patch(mk2(), 'p1', { space: 0 });
    const before = s.current;
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 1 });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.coinsGain);
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current).toEqual(before);
  });

  it('a re-dispatched action after undo is processed normally', () => {
    let s = patch(mk2(), 'p1', { space: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 1 });
    s = dispatch(s, { type: 'undo', id: 'u1' });
    // e1 is no longer in processedActionIds → should be accepted again
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 1 });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.coinsGain);
  });

  it('no-op when nothing to undo', () => {
    // initialStore() has no history (no actions dispatched yet)
    const s = initialStore();
    const after = dispatch(s, { type: 'undo', id: 'u1' });
    expect(after).toBe(s);
  });

  it('history is capped at undoLimit', () => {
    let s = mk2();
    for (let i = 0; i < CONFIG.undoLimit + 5; i++) {
      s = dispatch(s, { type: 'hostAdjust', id: `ha${i}`, playerId: 'p1', coinDelta: 1 });
    }
    expect(s.history.length).toBe(CONFIG.undoLimit);
  });
});

// ─── Change popups ────────────────────────────────────────────────────────────

describe('changes for popups', () => {
  const changesOf = (s: GameStore, id: string) => (s.current.changes ?? []).filter(c => c.playerId === id);

  it('a minigame payout records a change for every player paid', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, {
      type: 'payMinigame', id: 'mg1', gameId: 'cupHead',
      rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 4 }],
    });
    expect(changesOf(s, 'p1')[0]).toMatchObject({ coins: MINIGAME_PAYOUTS[1], stars: 0 });
    expect(changesOf(s, 'p2')[0]).toMatchObject({ coins: MINIGAME_PAYOUT_OTHER });
    expect(changesOf(s, 'p1')[0].reason).toBe(`Cup head battle: 1st, +${MINIGAME_PAYOUTS[1]} Coins`);
  });

  it('a Shell records a loss for the target and the used item for the thrower', () => {
    let s = patch(mk2(), 'p1', { items: ['shell'] });
    s = dispatch(s, { type: 'useItem', id: 'ui1', playerId: 'p1', itemId: 'shell', targetId: 'p2' });
    expect(changesOf(s, 'p2')[0]).toMatchObject({ coins: -CONFIG.shellCost });
    expect(changesOf(s, 'p1')[0]).toMatchObject({ coins: 0, itemsLost: ['shell'] });
  });

  it('a Lucky space result is marked lucky', () => {
    let s = patch(mk2(), 'p1', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0.5));
    expect(changesOf(s, 'p1')[1]).toMatchObject({ coins: 10, lucky: true });
    expect(changesOf(s, 'p1')[0]).toMatchObject({ coins: CONFIG.landingCoins, reason: `Space: +${CONFIG.landingCoins} Coins` });
  });

  it('nothing changed → no popup; undo takes the change back', () => {
    let s = mk2();
    s = dispatch(s, { type: 'skipTurn', id: 'k1' });
    expect(s.current.changes ?? []).toEqual([]);
    s = dispatch(s, { type: 'hostAdjust', id: 'h1', playerId: 'p2', coinDelta: 4 });
    expect(changesOf(s, 'p2')).toHaveLength(1);
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(changesOf(s, 'p2')).toHaveLength(0);
  });
});

// ─── Move limit ───────────────────────────────────────────────────────────────

describe('move limit (die goes to 10)', () => {
  it('allows 10 steps, refuses 11 (Star spots don\'t count)', () => {
    const s0 = patch(mk2(), 'p1', { space: 3 });
    expect(moveProblem(s0.current, 'p1', 13)).toBeNull();          // 3 → 13 past Star spot 1 = 10
    expect(moveProblem(s0.current, 'p1', 14)).toContain('11 steps');
    const s = dispatch(s0, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 14 });
    expect(s).toBe(s0); // refused: nothing changed
  });

  it('a Mushroom adds 3 steps for this move only', () => {
    let s = patch(mk2(), 'p1', { space: 3, items: ['mushroom'] });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'mushroom' });
    expect(moveProblem(s.current, 'p1', 15)).toBeNull();           // 13 steps
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 13 }, seq(0));
    expect(s.current.players['p1'].space).toBe(13);
    expect(s.current.bonusSteps).toBe(0);
  });

  it('a Golden Mushroom means 2 throws: up to 20 steps', () => {
    let s = patch(mk2(), 'p1', { space: 4, items: ['goldenMushroom'] });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'goldenMushroom' });
    expect(moveProblem(s.current, 'p1', 45)).toBeNull();           // 20 steps
    const plain = patch(mk2(), 'p1', { space: 4 });
    expect(moveProblem(plain.current, 'p1', 45)).toContain('at most 10');
  });

  it('the first move from the start counts from before space 1', () => {
    const s = mk2();
    expect(moveProblem(s.current, 'p1', 10)).toBeNull();
    expect(moveProblem(s.current, 'p1', 11)).toContain('11 steps');
  });
});

// ─── Using items from the phone ───────────────────────────────────────────────

describe('item use rules', () => {
  it('a Shell without a target (or at yourself) is refused and not used up', () => {
    let s = patch(mk2(), 'p1', { items: ['shell'] });
    expect(itemProblem(s.current, 'p1', 'shell')).toBe('Pick a player');
    expect(itemProblem(s.current, 'p1', 'shell', 'p1')).toBe('Pick another player');
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'shell' });
    expect(s.current.players['p1'].items).toEqual(['shell']);
  });

  it('only on your own turn', () => {
    const s = patch(mk2(), 'p2', { items: ['shell'] }); // p1's turn
    expect(itemProblem(s.current, 'p2', 'shell', 'p1')).toContain('your turn');
  });

  it('a Super Shield blocks a Shell; both are used up', () => {
    let s = patch(patch(mk2(), 'p1', { items: ['shell'] }), 'p2', { items: ['superShield'] });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'shell', targetId: 'p2' });
    expect(s.current.players['p2'].coins).toBe(CONFIG.startCoins);
    expect(s.current.players['p2'].items).toEqual([]);
    expect(s.current.players['p1'].items).toEqual([]);
    expect(s.current.log[0].description).toContain('blocked');
  });

  it('a blocked attack tells both players: the attacker and the one it protected', () => {
    let s = patch(patch(mk2(), 'p1', { items: ['booBell'] }), 'p2', { items: ['superShield'] });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'booBell', targetId: 'p2' });
    const blocked = (s.current.changes ?? []).filter(c => c.blocked);
    expect(blocked.map(c => c.playerId).sort()).toEqual(['p1', 'p2']);
    expect(blocked[0].blocked).toEqual({ itemId: 'booBell', attackerId: 'p1', attackerName: 'Mia', targetId: 'p2', targetName: 'Bob' });
  });

  it('an attack that goes through is not marked as blocked', () => {
    let s = patch(mk2(), 'p1', { items: ['shell'] });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'shell', targetId: 'p2' });
    expect((s.current.changes ?? []).some(c => c.blocked)).toBe(false);
  });

  it('the Super Shield cannot be used directly', () => {
    const s = patch(mk2(), 'p1', { items: ['superShield'] });
    expect(itemProblem(s.current, 'p1', 'superShield')).toContain('works by itself');
  });

  it('a Warp Card tells the other player where they were moved', () => {
    let s = patch(patch(mk2(), 'p1', { space: 10, items: ['warpCard'] }), 'p2', { space: 30 });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'warpCard', targetId: 'p2' });
    const forP2 = (s.current.changes ?? []).find(c => c.playerId === 'p2');
    expect(forP2).toMatchObject({ movedTo: 10 });
  });
});

describe('event and lucky odds come from the config', () => {
  const pickBucket = (weights: number[], r: number) => {
    let x = r * weights.reduce((a, b) => a + b, 0);
    return weights.findIndex(w => (x -= w) < 0);
  };
  it('events: Yoshi 3, Boo 1, Mirror 1, Shuffle 2, Shooting Star 3 out of 10', () => {
    expect(EVENTS.map(e => [e.id, e.weight])).toEqual([
      ['yoshisEgg', 3], ['boosBargain', 1], ['hauntedMirror', 1], ['starShuffle', 2], ['shootingStar', 3],
    ]);
    expect(pickBucket(EVENTS.map(e => e.weight), 0.95)).toBe(4);
  });
  it('lucky: +5 is 5, +10 is 3, item is 2 out of 10', () => {
    expect(LUCKY_OUTCOMES.map(o => o.weight)).toEqual([5, 3, 2]);
  });
});

describe('shop stock', () => {
  const stock = (shop: 1 | 2 | 3) => ALL_ITEM_IDS.filter(id => ITEMS[id].shops.includes(shop));
  it('every shop has 5 items', () => {
    expect(stock(1)).toEqual(['mushroom', 'superShield', 'customDice', 'warpCard', 'reverseMushroom']);
    expect(stock(2)).toEqual(['mushroom', 'goldenMushroom', 'shell', 'warpCard', 'reverseMushroom']);
    expect(stock(3)).toEqual(['superShield', 'goldenMushroom', 'shell', 'customDice', 'booBell']);
  });

  it('every item is sold somewhere', () => {
    for (const id of ALL_ITEM_IDS) expect(ITEMS[id].shops.length).toBeGreaterThan(0);
  });
});

// ─── Reverse Mushroom ─────────────────────────────────────────────────────────

describe('Reverse Mushroom', () => {
  it('can be used on another player or on yourself', () => {
    let s = patch(mk2(), 'p1', { items: ['reverseMushroom', 'reverseMushroom'] });
    expect(itemProblem(s.current, 'p1', 'reverseMushroom')).toBe('Pick a player');
    expect(itemProblem(s.current, 'p1', 'reverseMushroom', 'p1')).toBeNull();
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'reverseMushroom', targetId: 'p2' });
    expect(s.current.players['p2'].reversed).toBe(true);
    expect((s.current.changes ?? []).find(c => c.playerId === 'p2')).toMatchObject({ reversed: true });
    s = dispatch(s, { type: 'useItem', id: 'u2', playerId: 'p1', itemId: 'reverseMushroom', targetId: 'p1' });
    expect(s.current.players['p1'].reversed).toBe(true);
  });

  it('a Super Shield blocks it', () => {
    let s = patch(patch(mk2(), 'p1', { items: ['reverseMushroom'] }), 'p2', { items: ['superShield'] });
    s = dispatch(s, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'reverseMushroom', targetId: 'p2' });
    expect(s.current.players['p2'].reversed).toBeFalsy();
    expect(s.current.players['p2'].items).toEqual([]);
  });

  it('the next move goes backwards (Star spots count), then the flag is gone', () => {
    let s = patch(mk2(), 'p1', { space: 12, reversed: true });
    expect(moveProblem(s.current, 'p1', 13)).not.toBeNull();         // forward is not allowed
    expect(moveProblem(s.current, 'p1', 5)).toBeNull();              // 12 → ★1 → 11 … 5 = 8 steps
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }, seq(0));
    expect(s.current.players['p1'].space).toBe(5);
    expect(s.current.players['p1'].reversed).toBe(false);
  });

  it('at a fork they may turn and go forward down the other path', () => {
    const s = patch(mk2(), 'p1', { space: 5, reversed: true });
    expect(moveProblem(s.current, 'p1', 29)).toBeNull();             // 5 → 4 → 3, then forward to 29
    expect(moveProblem(s.current, 'p1', 2)).toBeNull();              // or keep going back
  });

  it('passing the Star backwards still offers it', () => {
    let s = patch(withStarSpot(mk2(), 1), 'p1', { space: 13, coins: 30, reversed: true });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 11 });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'starOffer', starSpot: 1 });
  });

  it('from the start there is no backwards, so it moves forward', () => {
    const s = patch(mk2(), 'p1', { reversed: true }); // space null = start
    expect(moveProblem(s.current, 'p1', 5)).toBeNull();
  });
});

// ─── "Your event" popups ──────────────────────────────────────────────────────

describe('event popups', () => {
  // The space's own popup (the +3 for landing comes after it, as its own popup)
  const mine = (s: GameStore) => (s.current.changes ?? []).find(c => c.playerId === 'p1' && !c.reason.startsWith('Space:'));
  const land = (rng: number[]) => dispatch(patch(mk2(), 'p1', { space: 16 }), { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(...rng));

  const crackEgg = (s: GameStore, rng: number) =>
    dispatch(s, { type: 'answerPending', id: 'egg', playerId: 'p1', answer: { type: 'yoshisEgg' } }, seq(rng));

  it("Yoshi's Egg coins: titled with the event, once cracked", () => {
    const s = land([0]);
    expect(mine(s)).toBeUndefined(); // the egg is showing, nothing drawn yet
    expect(mine(crackEgg(s, 0))).toMatchObject({ event: "Yoshi's Egg", coins: CONFIG.yoshiEggCoins });
  });

  it("an empty Yoshi's Egg still pops up", () => {
    expect(mine(crackEgg(land([0]), 0.95))).toMatchObject({ event: "Yoshi's Egg", coins: 0 });
  });

  it('Star Shuffle pops up for the lander', () => {
    const c = mine(land([0.6, 0]));
    expect(c).toMatchObject({ event: 'Star Shuffle' });
    expect(c?.reason).toContain('Star Moved to Spot');
  });

  it('Haunted Mirror tells the lander where they ended up', () => {
    let s = patch(patch(mk2(), 'p1', { space: 16 }), 'p2', { space: 40 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.45, 0));
    expect(mine(s)).toMatchObject({ event: 'Haunted Mirror', movedTo: 40 });
  });

  it('Shooting Star: the result after the spin is titled', () => {
    let s = land([0.9]);
    expect(mine(s)).toBeUndefined(); // nothing yet: the spin panel is showing
    s = dispatch(s, { type: 'answerPending', id: 'a1', playerId: 'p1', answer: { type: 'shootingStar' } }, seq(0));
    expect(mine(s)).toMatchObject({ event: 'Shooting Star', coins: 1 });
  });
});

// ─── Bonus Stars ──────────────────────────────────────────────────────────────

describe('bonus Stars', () => {
  it('counts minigame coins, highest balance and Event/VS/Bowser landings', () => {
    let s = withPhase(mk2(), 'minigame');
    s = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'cupHead', rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 4 }] });
    expect(s.current.stats?.p1.minigameCoins).toBe(MINIGAME_PAYOUTS[1]);
    expect(s.current.stats?.p1.maxCoins).toBe(CONFIG.startCoins + MINIGAME_PAYOUTS[1]);

    let t = patch(mk2(), 'p1', { space: 9 });
    t = dispatch(t, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 }); // VS space
    expect(t.current.stats?.p1.eventLandings).toBe(1);
  });

  it('after the last round, the host reveals them one by one; ties all win', () => {
    let s = withPhase(mk2(), 'minigame');
    s = { ...s, current: { ...s.current, round: CONFIG.rounds } };
    s = dispatch(s, { type: 'payMinigame', id: 'mg1', gameId: 'cupHead', rankings: [{ playerId: 'p1', rank: 1 }, { playerId: 'p2', rank: 2 }] });
    s = dispatch(s, { type: 'nextRound', id: 'nr' }, () => 0.999); // the shuffle keeps the order: the first 3 are drawn
    expect(s.current.phase).toBe('finished');
    expect(s.current.bonusStarIds).toEqual(['minigame', 'coin', 'event']);

    s = dispatch(s, { type: 'revealBonusStar', id: 'b1' });               // Minigame Star → p1
    expect(s.current.bonusAwards?.[0]).toMatchObject({ id: 'minigame', winners: ['p1'] });
    expect(s.current.players['p1'].stars).toBe(1);
    expect((s.current.changes ?? []).find(c => c.playerId === 'p1')).toMatchObject({ stars: 1, bonusStar: 'Minigame Star' });

    s = dispatch(s, { type: 'revealBonusStar', id: 'b2' });               // Coin Star → p1 (highest balance)
    s = dispatch(s, { type: 'revealBonusStar', id: 'b3' });               // Event Star → nobody landed: nobody
    expect(s.current.bonusAwards?.map(a => a.id)).toEqual(['minigame', 'coin', 'event']);
    expect(s.current.bonusAwards?.[2].winners).toEqual([]);
    const after = dispatch(s, { type: 'revealBonusStar', id: 'b4' });     // no fourth
    expect(after).toBe(s);
  });

  it('bonus Stars can only be revealed once the game is finished', () => {
    const s = mk2();
    expect(dispatch(s, { type: 'revealBonusStar', id: 'b1' })).toBe(s);
  });
});

describe('Lucky and Unlucky Star', () => {
  it('counts Lucky space landings', () => {
    let s = patch(mk2(), 'p1', { space: 3 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 5 }); // Lucky
    expect(s.current.stats?.p1.luckyLandings).toBe(1);
    expect(bonusWinners(s.current, 'lucky').winners).toEqual(['p1']);
  });

  it('counts coins lost to red spaces and other players, not what you spend', () => {
    let s = patch(mk2(), 'p1', { space: 3 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 6 }); // red
    expect(s.current.stats?.p1.coinsLost).toBe(CONFIG.coinsLoss);

    let t = patch(patch(mk2(), 'p1', { items: ['shell'] }), 'p2', { coins: 3 });
    t = dispatch(t, { type: 'useItem', id: 'u1', playerId: 'p1', itemId: 'shell', targetId: 'p2' });
    expect(t.current.stats?.p2.coinsLost).toBe(3);                // only what they had
    expect(t.current.stats?.p1?.coinsLost ?? 0).toBe(0);
    expect(bonusWinners(t.current, 'unlucky')).toEqual({ winners: ['p2'], score: 3 });
  });

  it('a Star lost counts as UNLUCKY_STAR_VALUE coins', () => {
    const st = { ...mk2().current, stats: { p1: { minigameCoins: 0, maxCoins: 0, eventLandings: 0, coinsLost: 5 }, p2: { minigameCoins: 0, maxCoins: 0, eventLandings: 0, starsLost: 1 } } };
    expect(bonusWinners(st, 'unlucky')).toEqual({ winners: ['p2'], score: UNLUCKY_STAR_VALUE });
  });
});

describe('board: the 48 branch', () => {
  it('rejoins the bottom path at 20 (54 → 20)', () => {
    expect(findPaths(53, 21, 10, false)).toContainEqual([53, 54, 20, 21]);
    expect(findPaths(54, 55, 3, false)).toEqual([]);
  });
});

describe('popups: one per step', () => {
  it('a shop purchase and then the Event space pop up separately, purchase first', () => {
    let s = patch(mk2(), 'p1', { space: 48, coins: 30 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 54 });
    s = dispatch(s, { type: 'answerPending', id: 'a1', playerId: 'p1', answer: { type: 'shop', itemId: 'mushroom' } }, seq(0.6, 0)); // Star Shuffle
    const mine = (s.current.changes ?? []).filter(c => c.playerId === 'p1').reverse(); // oldest first, as the phone shows them
    expect(mine).toHaveLength(3); // purchase, event, then +3 for landing
    expect(mine[2]).toMatchObject({ coins: CONFIG.landingCoins });
    expect(mine[0]).toMatchObject({ coins: -ITEMS.mushroom.price, itemsGained: ['mushroom'] });
    expect(mine[0].event).toBeUndefined();
    expect(mine[1]).toMatchObject({ event: 'Star Shuffle', coins: 0, itemsGained: [] });
    expect(mine[0].id).not.toBe(mine[1].id);
    expect(s.current.marks).toBeUndefined(); // never saved
  });
});

describe('popups: the Star moved', () => {
  const forP = (s: GameStore, pid: string) => (s.current.changes ?? []).filter(c => c.playerId === pid).reverse(); // oldest first

  it('after a purchase: the buyer sees their Star first, then everyone sees where it went', () => {
    let s = patch(withStarSpot(mk2(), 1), 'p1', { space: 9, coins: 30 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 12 });
    s = dispatch(s, { type: 'answerPending', id: 'a1', playerId: 'p1', answer: { type: 'starOffer', buy: true } });
    const spot = s.current.starSpot;
    expect(spot).not.toBe(1);
    const p1 = forP(s, 'p1').filter(c => c.stars || c.starMovedTo);
    expect(p1[0]).toMatchObject({ stars: 1 });
    expect(p1[1]).toMatchObject({ starMovedTo: spot, reason: expect.stringContaining('bought the Star') });
    expect(forP(s, 'p2').find(c => c.starMovedTo)).toMatchObject({ starMovedTo: spot });
  });

  it('Star Shuffle: everyone else gets the popup; the lander has their event popup', () => {
    let s = patch(mk2(), 'p1', { space: 16 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 17 }, seq(0.6, 0));
    expect(forP(s, 'p1').some(c => c.starMovedTo)).toBe(false);
    expect(forP(s, 'p1').find(c => c.event)).toMatchObject({ event: 'Star Shuffle' });
    expect(forP(s, 'p2').find(c => c.starMovedTo)).toMatchObject({ starMovedTo: s.current.starSpot, reason: 'Star Shuffle' });
  });

  it('the host moving the Star tells everyone; moving it to the same spot does nothing', () => {
    let s = withStarSpot(mk2(), 1);
    expect(dispatch(s, { type: 'moveStar', id: 'm0', newSpot: 1 })).toBe(s);
    s = dispatch(s, { type: 'moveStar', id: 'm1', newSpot: 3 });
    expect(forP(s, 'p1')[0]).toMatchObject({ starMovedTo: 3, reason: 'The host moved the Star' });
    expect(forP(s, 'p2')[0]).toMatchObject({ starMovedTo: 3 });
  });
});

describe('Star start spot', () => {
  it('is random when the game starts', () => {
    const lobby = { ...initialStore(), current: { ...initialStore().current } };
    const start = (r: number) => dispatch(lobby, { type: 'startGame', id: 's1', turnOrder: [] }, seq(r)).current.starSpot;
    expect([start(0), start(0.3), start(0.6), start(0.9)]).toEqual([1, 2, 3, 4]);
  });
});

describe('undo snapshots', () => {
  it('carry no popups; undo removes only the undone action’s popups', () => {
    let s = mk2();
    s = dispatch(s, { type: 'hostAdjust', id: 'h1', playerId: 'p1', coinDelta: 2 });
    s = dispatch(s, { type: 'moveStar', id: 'm1', newSpot: 3 });
    expect(s.history.every(h => h.changes === undefined)).toBe(true);
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.starSpot).toBe(1);
    const ids = (s.current.changes ?? []).map(c => c.id);
    expect(ids).toEqual(['h1:p1']);
  });
});

describe('revealWinner', () => {
  it('only after every bonus Star; logged and undoable', () => {
    let s = withPhase(mk2(), 'finished');
    expect(dispatch(s, { type: 'revealWinner', id: 'w0' })).toBe(s); // bonus Stars first
    for (let i = 0; i < 5; i++) s = dispatch(s, { type: 'revealBonusStar', id: `b${i}` });
    s = patch(s, 'p2', { stars: 9 });
    s = dispatch(s, { type: 'revealWinner', id: 'w1' });
    expect(s.current.winnerRevealedAt).toBeGreaterThan(0);
    expect(s.current.log[0].description).toContain('Bob');
    expect(dispatch(s, { type: 'revealWinner', id: 'w2' })).toBe(s); // once
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.winnerRevealedAt).toBeUndefined();
  });
});

describe('same-space battles (from CONFIG.sameSpaceBattleFromRound)', () => {
  function mk3(round: number): GameStore {
    let s = initialStore();
    s = dispatch(s, { type: 'join', id: 'j1', playerId: 'p1', character: 'Mario', realName: 'Mia', color: '#E63946' });
    s = dispatch(s, { type: 'join', id: 'j2', playerId: 'p2', character: 'Luigi', realName: 'Bob', color: '#2E9E4F' });
    s = dispatch(s, { type: 'join', id: 'j3', playerId: 'p3', character: 'Peach', realName: 'Cy', color: '#F4A6C6' });
    s = dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1', 'p2', 'p3'] }, () => 0);
    return withRound(s, round);
  }
  const R = CONFIG.sameSpaceBattleFromRound;

  it('before that round, sharing a space starts nothing', () => {
    let s = patch(patch(mk3(R - 1), 'p1', { space: 3 }), 'p2', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 4 });
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.turnIndex).toBe(1);
  });

  it('from that round, the lander challenges someone on their space, after the space', () => {
    let s = patch(patch(patch(mk3(R), 'p1', { space: 3 }), 'p2', { space: 4 }), 'p3', { space: 9 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 4 });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.coinsGain); // the space first
    expect(s.current.pendingQueue).toEqual([{ type: 'chooseVsOpponent', among: ['p2'] }]);
    expect(s.current.log[0].description).toMatch(/Same Space as Bob/);
    // only someone on the space
    const wrong = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p3', stake: 2 } });
    expect(wrong.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsOpponent' });
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p2', stake: 2 } });
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'chooseVsBattle', attackerId: 'p1', defenderId: 'p2', stake: 2 });
    expect(s.current.turnIndex).toBe(0);
  });

  it('several on the space: the lander picks one of them', () => {
    let s = patch(patch(patch(mk3(R), 'p1', { space: 3 }), 'p2', { space: 4 }), 'p3', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 4 });
    expect(s.current.pendingQueue).toEqual([{ type: 'chooseVsOpponent', among: ['p2', 'p3'] }]);
  });

  it('nobody else there, or only someone who went home: no battle', () => {
    let s = patch(patch(mk3(R), 'p1', { space: 3 }), 'p2', { space: 4 });
    s = dispatch(s, { type: 'removePlayer', id: 'rm', playerId: 'p2' });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 4 });
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.turnIndex).toBe(1);
  });

  it('on a VS space with someone there, the VS space battle comes first, then the same-space one', () => {
    const PHOTO = { id: 'ph1', kind: 'photo' as const };
    let s = patch(patch(mk3(R), 'p1', { space: 9 }), 'p2', { space: 10 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 10 });
    expect(s.current.pendingQueue).toEqual([{ type: 'chooseVsOpponent' }]);
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p3', stake: 1 } });
    s = dispatch(s, { type: 'answerPending', id: 'e3', playerId: 'p3', answer: { type: 'chooseVsBattle', battleId: 'zoomedPhoto', submission: PHOTO } });
    s = dispatch(s, { type: 'revealQuizAnswer', id: 'v1', answer: 'Joe' });
    s = dispatch(s, { type: 'resolveVsBattle', id: 'pay' });
    expect(s.current.pendingQueue).toEqual([{ type: 'chooseVsOpponent', among: ['p2'] }]);
    expect(s.current.turnIndex).toBe(0);
  });

  it('undo takes the battle back to the move', () => {
    let s = patch(patch(mk3(R), 'p1', { space: 3 }), 'p2', { space: 4 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 4 });
    s = dispatch(s, { type: 'undo', id: 'u1' });
    expect(s.current.players['p1'].space).toBe(3);
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.sameSpaceCheck).toBeUndefined();
  });
});

describe('minigame teams', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
  const sizes = (t: string[][]) => t.map(x => x.length).sort();

  it('two teams: everyone in exactly one, sizes differ by at most 1', () => {
    for (const n of [7, 8, 9, 10]) {
      const t = drawTeams(ids(n), { count: 2 }, Math.random);
      expect(t).toHaveLength(2);
      expect(t.flat().sort()).toEqual(ids(n).sort());
      expect(Math.abs(t[0].length - t[1].length)).toBeLessThanOrEqual(1);
    }
  });

  it('pairs: teams of 2, an odd player makes one team of 3', () => {
    expect(sizes(drawTeams(ids(10), { size: 2 }, Math.random))).toEqual([2, 2, 2, 2, 2]);
    expect(sizes(drawTeams(ids(8), { size: 2 }, Math.random))).toEqual([2, 2, 2, 2]);
    const t = drawTeams(ids(9), { size: 2 }, Math.random);
    expect(sizes(t)).toEqual([2, 2, 2, 3]);
    expect(t.flat().sort()).toEqual(ids(9).sort());
  });

  it('catcher: one random catcher against everyone else', () => {
    const t = drawTeams(ids(8), { catcher: true }, Math.random);
    expect(t.map(x => x.length)).toEqual([1, 7]);
    expect(t.flat().sort()).toEqual(ids(8).sort());
  });

  function inMinigame(): GameStore {
    let s = initialStore();
    for (const [i, c] of ['Mario', 'Luigi', 'Peach', 'Yoshi'].entries()) {
      s = dispatch(s, { type: 'join', id: `j${i}`, playerId: `p${i + 1}`, character: c, realName: `N${i}`, color: '#E63946' });
    }
    s = dispatch(s, { type: 'startGame', id: 'sg', turnOrder: ['p1', 'p2', 'p3', 'p4'] }, () => 0);
    return withPhase(s, 'minigame');
  }
  const cupFlip = MINIGAMES.findIndex(g => g.id === 'cupFlip');
  const solo = MINIGAMES.findIndex(g => g.id === 'krillion');
  const pick = (i: number) => () => (i + 0.5) / MINIGAMES.length; // draws MINIGAMES[i] first

  it('drawing a team game draws teams (not players who went home); a solo game has none; next round clears them', () => {
    let s = dispatch(inMinigame(), { type: 'removePlayer', id: 'rm', playerId: 'p4' });
    s = withPhase(s, 'minigame');
    s = dispatch(s, { type: 'drawMinigame', id: 'd1' }, pick(cupFlip));
    expect(s.current.minigameId).toBe('cupFlip');
    expect(s.current.minigameTeams?.flat().sort()).toEqual(['p1', 'p2', 'p3']);
    expect(s.current.log[0].description).toMatch(/^Team 1: .* · Team 2: /);
    s = dispatch(s, { type: 'drawTeams', id: 'd2' });
    expect(s.current.minigameTeams).toHaveLength(2);
    s = dispatch(s, { type: 'nextRound', id: 'n1' });
    expect(s.current.minigameTeams).toBeUndefined();

    const c = dispatch(inMinigame(), { type: 'drawMinigame', id: 'd1' }, pick(MINIGAMES.findIndex(g => g.id === 'dontGetCaught')));
    expect(c.current.minigameTeams?.map(x => x.length)).toEqual([1, 3]);
    expect(c.current.log[0].description).toMatch(/^Catcher: .* · Dodgers: /);

    let t = dispatch(inMinigame(), { type: 'drawMinigame', id: 'd1' }, pick(solo));
    expect(t.current.minigameId).toBe('krillion');
    expect(t.current.minigameTeams).toBeUndefined();
    t = dispatch(t, { type: 'drawTeams', id: 'd2' });
    expect(t.current.minigameTeams).toBeUndefined();
  });
});

describe('order of a move', () => {
  it('passing the Star and landing on red: the Star offer comes first, with the coins from before the red space', () => {
    let s = withStarSpot(patch(mk2(), 'p1', { space: 25, coins: CONFIG.starPrice + 1 }), 2); // Star spot 2 lies between 26 and 27 (red)
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 27 });
    expect(s.current.pendingQueue.map(p => p.type)).toEqual(['starOffer', 'applySpace']);
    expect(s.current.players['p1'].coins).toBe(CONFIG.starPrice + 1);
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'starOffer', buy: true } });
    expect(s.current.players['p1'].stars).toBe(1);
    expect(s.current.players['p1'].coins).toBe(Math.max(0, 1 - CONFIG.coinsLoss));
  });
});

describe('Bowser wheel on the TV, and new-rules announcements', () => {
  it('a wheel spin is recorded for the TV and its popups wait for it; asleep Bowser has no spin', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 14 }), CONFIG.bowserSleepRounds + 1);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.35)); // Bowser Tax
    expect(s.current.bowserSpin).toMatchObject({ playerId: 'p1', eventId: 'bowserTax' });
    expect(s.current.log[0].bowser).toBe(true);
    const popups = (s.current.changes ?? []).filter(c => c.id.startsWith('e1'));
    expect(popups.map(c => c.playerId).sort()).toEqual(['p1', 'p2']);
    expect(popups.every(c => c.bowserSpin)).toBe(true);

    let a = withRound(patch(mk2(), 'p1', { space: 14 }), CONFIG.bowserSleepRounds);
    a = dispatch(a, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 });
    expect(a.current.bowserSpin).toBeUndefined();
  });

  it('everyone a Bowser result is about gets a popup, even when nothing changed', () => {
    // Bowser's Toll with 1 coin: halves to 0 lost, still a popup for the lander only
    let s = withRound(patch(mk2(), 'p1', { space: 14, coins: 1 }), CONFIG.bowserSleepRounds + 1);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0));
    expect(pops(s, 'e1').map(c => [c.playerId, c.coins, c.bowserHit])).toEqual([['p1', 0, "Bowser's Toll"]]);
    // Bowser Tax: a player with 0 coins still hears about it
    s = withRound(patch(patch(mk2(), 'p1', { space: 14 }), 'p2', { coins: 0 }), CONFIG.bowserSleepRounds + 1);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.35));
    expect(pops(s, 'e1').map(c => c.playerId).sort()).toEqual(['p1', 'p2']);
    expect(pops(s, 'e1').every(c => c.bowserHit === 'Bowser Tax' && c.bowserSpin)).toBe(true);
    // Bowser Revolution with equal coins: nothing changes, both get a popup
    s = withRound(patch(mk2(), 'p1', { space: 14 }), CONFIG.bowserSleepRounds + 1);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 }, seq(0.5));
    expect(pops(s, 'e1').map(c => c.playerId).sort()).toEqual(['p1', 'p2']);
    // The popup says what really happened to each player
    s = withRound(patch(patch(patch(mk2(), 'p1', { space: 14 }), 'p2', { coins: 0 }), 'p1', { coins: 3 }), CONFIG.bowserSleepRounds + 1);
    s = dispatch(s, { type: 'enterSpace', id: 'e2', playerId: 'p1', spaceId: 15 }, seq(0.35));
    expect(Object.fromEntries(pops(s, 'e2').map(c => [c.playerId, [c.coins, c.reason]]))).toEqual({
      p1: [-3, 'Bowser Tax: −3 Coins (All You Had)'], p2: [0, 'Bowser Tax: No Coins to Lose'],
    });
    // Asleep with fewer coins than the cost: others read "All They Had", the player "All You Had"
    s = patch(mk2(), 'p1', { space: 14, coins: 1 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 });
    expect(s.current.log.find(l => l.bowserHit)?.description).toBe('Bowser Asleep: −1 Coin (All They Had)');
    expect(pops(s, 'e1')[0].reason).toBe('Bowser Asleep: −1 Coin (All You Had)');
    // Asleep with 0 coins
    s = patch(mk2(), 'p1', { space: 14, coins: 0 });
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 15 });
    expect(pops(s, 'e1').map(c => [c.playerId, c.bowserHit])).toEqual([['p1', 'Bowser is asleep']]);
  });

  it('the round where rules start announces them; the host or the first move closes it', () => {
    const into = (round: number) => dispatch(withPhase(withRound(mk2(), round - 1), 'minigame'), { type: 'nextRound', id: 'n' });
    const s = into(CONFIG.sameSpaceBattleFromRound);
    const expected = RULE_CHANGES.filter(r => r.fromRound === CONFIG.sameSpaceBattleFromRound).map(r => r.id);
    expect(s.current.announcement).toEqual({ round: CONFIG.sameSpaceBattleFromRound, ids: expected });
    expect(s.current.log[0].description).toMatch(/^New from Round/);
    expect(dispatch(s, { type: 'dismissAnnouncement', id: 'd' }).current.announcement).toBeUndefined();
    const moved = dispatch(patch(s, 'p1', { space: 1 }), { type: 'enterSpace', id: 'e', playerId: 'p1', spaceId: 2 });
    expect(moved.current.announcement).toBeUndefined();
    expect(into(3).current.announcement).toBeUndefined();
  });
});

describe('+3 for landing (gift, Lucky, event, VS, shop)', () => {
  const landOn = (from: number, to: number, rng = seq(0.99)) =>
    dispatch(patch(mk2(), 'p1', { space: from }), { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: to }, rng);

  it('red, Bowser and blue spaces pay nothing extra', () => {
    expect(landOn(13, 14).current.players['p1'].coins).toBe(CONFIG.startCoins - CONFIG.coinsLoss);       // red
    expect(landOn(14, 15).current.players['p1'].coins).toBe(CONFIG.startCoins - CONFIG.bowserSleepCost); // Bowser, asleep
    expect(landOn(3, 4).current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.coinsGain);          // blue
  });

  it('comes after everything: the Star offer uses the coins from before the +3', () => {
    let s = withStarSpot(patch(mk2(), 'p1', { space: 11, coins: CONFIG.starPrice }), 1);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 12 }, seq(0.99)); // Lucky space 12
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'starOffer' });
    expect(s.current.players['p1'].coins).toBe(CONFIG.starPrice);
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'starOffer', buy: true } });
    expect(s.current.players['p1'].stars).toBe(1);
    expect(s.current.log[0].description).toBe(`Space: +${CONFIG.landingCoins} Coins`);
  });

  it('a VS space pays the +3 only after the battle', () => {
    let s = landOn(9, 10);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins); // waiting to pick an opponent
    s = dispatch(s, { type: 'answerPending', id: 'e2', playerId: 'p1', answer: { type: 'chooseVsOpponent', opponentId: 'p2', stake: 2 } });
    s = dispatch(s, { type: 'answerPending', id: 'e3', playerId: 'p2', answer: { type: 'chooseVsBattle', battleId: 'zoomedPhoto', submission: { id: 'ph9', kind: 'photo' } } });
    s = started(s);
    s = dispatch(s, { type: 'quizGuess', id: 'g', playerId: 'p1', guess: 'Joe' });
    s = dispatch(s, { type: 'revealQuizAnswer', id: 'v', answer: 'Joe' });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins);
    s = dispatch(s, { type: 'resolveVsBattle', id: 'r' });
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + 2 + CONFIG.landingCoins);
    expect(s.current.log[0].description).toBe(`Space: +${CONFIG.landingCoins} Coins`);
  });
});

describe('shops closed in the last round', () => {
  it('landing on a shop in the last round: no shop, just the coins for landing', () => {
    let s = withRound(patch(mk2(), 'p1', { space: 50 }), CONFIG.rounds);
    s = dispatch(s, { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 51 });
    expect(s.current.pendingQueue).toHaveLength(0);
    expect(s.current.players['p1'].coins).toBe(CONFIG.startCoins + CONFIG.landingCoins);
    expect(s.current.log[1].description).toBe('Shop 1: Closed in the Last Round');
    expect(s.current.turnIndex).toBe(1);
  });

  it('passing a shop in the last round opens nothing; the round before it still does', () => {
    const pass = (round: number) => dispatch(withRound(patch(mk2(), 'p1', { space: 50 }), round), { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 52 });
    expect(pass(CONFIG.rounds).current.pendingQueue.some(p => p.type === 'shop')).toBe(false);
    expect(pass(CONFIG.rounds - 1).current.pendingQueue[0]).toMatchObject({ type: 'shop', shopId: 1 });
  });

  it('the last round announces it', () => {
    const s = dispatch(withPhase(withRound(mk2(), CONFIG.rounds - 1), 'minigame'), { type: 'nextRound', id: 'n' });
    expect(s.current.announcement?.ids).toContain('shopsClosed');
  });
});

describe('history: a line for every landing', () => {
  it('says who landed where, and is not part of the popup text', () => {
    const s = dispatch(patch(mk2(), 'p1', { space: 3 }), { type: 'enterSpace', id: 'e1', playerId: 'p1', spaceId: 4 });
    const line = s.current.log.find(e => e.landed === 4);
    expect(line?.description).toBe('Landed on Space 4 (Blue Space)');
    expect(pops(s, 'e1').find(c => c.playerId === 'p1')?.reason).toBe(`Blue Space: +${CONFIG.coinsGain} Coins`);
  });
});

describe('player corrections', () => {
  const enter = (s: GameStore, id: string, playerId: string, spaceId: number) => dispatch(s, { type: 'enterSpace', id, playerId, spaceId }, seq(0.99));

  it('Undo my turn: back to before the turn, while nobody else has played since', () => {
    let s = patch(mk2(), 'p1', { space: 3 });
    const before = s.current;
    s = enter(s, 'e1', 'p1', 4);
    expect(s.current.turnIndex).toBe(1);
    s = dispatch(s, { type: 'undoMyTurn', id: 'u1', playerId: 'p1' });
    expect(s.current.players.p1).toEqual(before.players.p1);
    expect(s.current.turnIndex).toBe(0);
    expect(s.current.log[0].description).toBe('Turn Undone: Mia goes again');
    expect(dispatch(s, { type: 'undoMyTurn', id: 'u2', playerId: 'p1' })).toBe(s); // once
    s = enter(s, 'e2', 'p1', 5);                                                   // and goes again
    expect(s.current.players.p1.space).toBe(5);
  });

  it('Undo my turn also works in the middle of the turn (e.g. a shop is waiting)', () => {
    let s = patch(mk2(), 'p1', { space: 50, coins: 30 });
    s = enter(s, 'e1', 'p1', 51);
    expect(s.current.pendingQueue[0]).toMatchObject({ type: 'shop' });
    s = dispatch(s, { type: 'undoMyTurn', id: 'u1', playerId: 'p1' });
    expect(s.current.pendingQueue).toEqual([]);
    expect(s.current.players.p1.space).toBe(50);
  });

  it('Undo my turn is refused for another player, and once the next player has started', () => {
    let s = patch(mk2(), 'p1', { space: 3 });
    s = enter(s, 'e1', 'p1', 4);
    expect(dispatch(s, { type: 'undoMyTurn', id: 'u1', playerId: 'p2' })).toBe(s);
    s = enter(s, 'e2', 'p2', 2);
    expect(dispatch(s, { type: 'undoMyTurn', id: 'u2', playerId: 'p1' })).toBe(s);
  });

  it('the host can undo a player\'s undo', () => {
    let s = enter(patch(mk2(), 'p1', { space: 3 }), 'e1', 'p1', 4);
    const after = s.current.players.p1;
    s = dispatch(s, { type: 'undoMyTurn', id: 'u1', playerId: 'p1' });
    s = dispatch(s, { type: 'undo', id: 'hu' });
    expect(s.current.players.p1).toEqual(after);
  });

  it('Fix my space: moves only the token, until the player before them starts their next turn', () => {
    let s = mk3p();
    s = enter(s, 'e1', 'p1', 4);   // p1's turn
    s = enter(s, 'e2', 'p2', 3);   // p2
    const coins = s.current.players.p1.coins;
    s = dispatch(s, { type: 'fixMySpace', id: 'f1', playerId: 'p1', spaceId: 5 });
    expect(s.current.players.p1).toMatchObject({ space: 5, coins });
    expect(s.current.log[0].description).toBe('Space Fixed: 4 → 5 (Nothing Else Changes)');
    s = enter(s, 'e3', 'p3', 2);   // p3 is before p1: once they have started, it is too late
    expect(dispatch(s, { type: 'fixMySpace', id: 'f2', playerId: 'p1', spaceId: 6 })).toBe(s);
  });

  it('Fix my space is refused before your first turn and during your own turn', () => {
    let s = mk3p();
    expect(dispatch(s, { type: 'fixMySpace', id: 'f1', playerId: 'p2', spaceId: 5 })).toBe(s);
    s = patch(s, 'p1', { items: ['mushroom'] });
    s = dispatch(s, { type: 'useItem', id: 'i1', playerId: 'p1', itemId: 'mushroom' });
    expect(dispatch(s, { type: 'fixMySpace', id: 'f2', playerId: 'p1', spaceId: 5 })).toBe(s);
  });
});
