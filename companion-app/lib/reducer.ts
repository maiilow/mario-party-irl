import {
  type Action,
  type GameState,
  type GameStore,
  type ItemId,
  type LogEntry,
  type PendingStep,
  type PlayerChange,
  type PlayerStats,
  type Player,
  type QuizPick,
  type QuizShown,
} from './game.types';
import {
  ALL_ITEM_IDS,
  BONUS_STARS,
  EVENT_STAR_SPACES,
  UNLUCKY_STAR_VALUE,
  BOWSER_WHEEL,
  CATCHER_PAYOUTS,
  CONFIG,
  EVENTS,
  ITEMS,
  LUCKY_OUTCOMES,
  MINIGAME_PAYOUT_OTHER,
  MINIGAME_PAYOUTS,
  LETTERS,
  MINIGAME_LETTERS,
  MINIGAME_TEAMS,
  RULE_CHANGES,
  LANDING_COINS_SPACES,
  type TeamSpec,
  teamName,
  MINIGAMES,
  QUIZ,
  TWO_TEAM_PAYOUTS,
  VS_BATTLES,
  GUESTS,
  TOP_TWO_PAYOUTS,
  BONUS_STARS_DRAWN,
  YOSHI_EGG_OUTCOMES,
  type BonusStarId,
  type BowserEventId,
  type EventId,
} from './game.config';
import {
  START_ID,
  isBoardPosition,
  stepsBetween,
  checkStarPass,
  getSpace,
  getStarSpot,
  shopsPassedEnRoute,
} from './board';
import { SPACE_LOG_NAME } from './board-utils';

// ─── Utility helpers ─────────────────────────────────────────────────────────

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function clampCoins(n: number): number {
  return Math.max(0, n);
}

function logEntry(
  playerId: string | null,
  description: string,
  coinDelta?: number,
  starDelta?: number,
): LogEntry {
  return { id: uid(), timestamp: Date.now(), playerId, description, coinDelta, starDelta };
}

/** Pick a random item from a weighted list. */
function weightedPick<T extends { weight: number }>(items: readonly T[], rng: () => number): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r < 0) return item;
  }
  return items[items.length - 1];
}

/** Still playing: in the turn order (a player who went home is not). */
export function isActive(state: GameState, id: string | undefined): boolean {
  return !!id && state.turnOrder.includes(id) && !!state.players[id] && !state.players[id].left;
}

/** Pick a random other player ID (excluding excludeId). */
function pickOtherPlayer(state: GameState, excludeId: string, rng: () => number): string {
  const others = state.turnOrder.filter(id => id !== excludeId);
  return others[Math.floor(rng() * others.length)];
}

/** Pick a random star spot that is not the current one. */
function pickOtherStarSpot(current: 1 | 2 | 3 | 4, rng: () => number): 1 | 2 | 3 | 4 {
  const others = ([1, 2, 3, 4] as const).filter(s => s !== current);
  return others[Math.floor(rng() * others.length)];
}

/** Give an item to a player. Returns updated state (coins not changed). */
function giveItem(state: GameState, playerId: string, itemId: ItemId): GameState {
  const p = state.players[playerId];
  return setPlayer(state, { ...p, items: [...p.items, itemId] });
}

/** Pick a random item from the gift weight pool. */
function pickRandomItem(rng: () => number): ItemId {
  return weightedPick(
    ALL_ITEM_IDS.map(id => ({ id, weight: ITEMS[id].giftWeight })),
    rng,
  ).id;
}

function setPlayer(state: GameState, player: Player): GameState {
  return { ...state, players: { ...state.players, [player.id]: player } };
}

// What a fixed loss really cost a player who had fewer coins: "−5 coins", "−3 coins (all you had)", "no coins to lose"
function lossText(lost: number, wanted: number, who: 'You' | 'They' = 'They'): string {
  return lost === 0 ? 'No Coins to Lose' : lost < wanted ? `−${coinCount(lost)} (All ${who} Had)` : `−${coinCount(lost)}`;
}

/** "Kevin", "Kevin and Lukas", "Kevin, Lukas and Joe". */
function nameList(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "1 Coin", "5 Coins": an amount of coins for log lines. */
function coinCount(n: number): string {
  return `${n} ${n === 1 ? 'Coin' : 'Coins'}`;
}

/** "+3", "−2", "0": a change with its sign, for log lines. */
function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

function addCoins(state: GameState, playerId: string, delta: number): GameState {
  const p = state.players[playerId];
  return setPlayer(state, { ...p, coins: clampCoins(p.coins + delta) });
}

function addLog(state: GameState, entry: LogEntry): GameState {
  return { ...state, log: [entry, ...state.log] };
}

function enqueue(state: GameState, ...steps: PendingStep[]): GameState {
  return { ...state, pendingQueue: [...state.pendingQueue, ...steps] };
}

function dequeueFirst(state: GameState): GameState {
  return { ...state, pendingQueue: state.pendingQueue.slice(1) };
}

function prependQueue(state: GameState, ...steps: PendingStep[]): GameState {
  return { ...state, pendingQueue: [...steps, ...state.pendingQueue] };
}

// ─── Initial state ────────────────────────────────────────────────────────────

export function emptyState(): GameState {
  return {
    phase: 'lobby',
    round: 1,
    turnOrder: [],
    turnIndex: 0,
    starSpot: 1,
    players: {},
    pendingQueue: [],
    minigameId: null,
    playedMinigames: [],
    log: [],
    processedActionIds: [],
  };
}

export function initialStore(): GameStore {
  return { current: emptyState(), history: [] };
}

// ─── Turn management ─────────────────────────────────────────────────────────

function advanceTurn(state: GameState): GameState {
  state = { ...state, bonusSteps: 0, sameSpaceCheck: undefined, landingCoins: undefined };
  const next = (state.turnIndex + 1) % state.turnOrder.length;
  const isLastPlayerInRound = state.turnIndex === state.turnOrder.length - 1;

  if (isLastPlayerInRound) {
    return { ...state, turnIndex: 0, phase: 'minigame' };
  }
  return { ...state, turnIndex: next };
}

function currentPlayerId(state: GameState): string {
  return state.turnOrder[state.turnIndex];
}

/**
 * Who must answer the step at the front of the queue.
 * null = nobody on a phone (the host resolves it, or the queue is empty).
 */
export function pendingResponder(state: GameState): string | null {
  const step = state.pendingQueue[0];
  if (!step) return null;
  switch (step.type) {
    case 'chooseVsBattle': return step.defenderId;
    case 'deathroll':      return step.currentRollerId;
    case 'vsBattle':       return null;
    case 'applySpace':     return null;
    default:               return currentPlayerId(state);
  }
}

/**
 * The winner of a quiz battle once the answer is revealed: the only duelist who
 * guessed right, or if both did, the one who locked in first (decided 30 Dec).
 * null = a tie (both wrong; no guess counts as wrong).
 */
export function quizWinner(step: { attackerId: string; defenderId: string; quiz?: QuizShown }): string | null {
  const q = step.quiz;
  if (!q?.answer) return null;
  const right = [step.attackerId, step.defenderId].filter(id => q.guesses?.[id] === q.answer);
  if (right.length === 1) return right[0];
  if (right.length === 2) {
    const [a, b] = right.map(id => q.guessAt?.[id]);
    if (a !== undefined && b !== undefined && a !== b) return a < b ? right[0] : right[1];
  }
  return null;
}

/** When the guessing ends in a quiz battle (everyone has CONFIG.quizGuessSeconds once it shows). */
export function quizDeadline(quiz: QuizShown): number | null {
  return quiz.startedAt ? quiz.startedAt + CONFIG.quizGuessSeconds * 1000 : null;
}

/** Everyone still in the game has locked in a guess. */
export function allGuessed(state: GameState, quiz: QuizShown): boolean {
  return state.turnOrder.filter(id => isActive(state, id)).every(id => quiz.guesses?.[id]);
}

/** The highest VS stake: what the poorer of the two players has. */
export function vsMaxStake(a: Player, b: Player): number {
  return Math.min(a.coins, b.coins);
}

/** The loser pays the stake (capped at what they have) to the winner. */
function payStake(state: GameState, winnerId: string, loserId: string, stake: number, label: string): GameState {
  const actual = Math.min(stake, state.players[loserId].coins);
  state = addCoins(state, loserId, -actual);
  state = addCoins(state, winnerId, actual);
  const w = state.players[winnerId].realName, l = state.players[loserId].realName;
  const text = actual > 0 ? `${label}: ${w} Beat ${l} and Wins ${coinCount(actual)}` : `${label}: ${w} Beat ${l}, ${l} Has No Coins to Pay`;
  // Each of the two reads their own version
  const notes = {
    [winnerId]: actual > 0 ? `${label}: You Beat ${l} and Win ${coinCount(actual)}` : `${label}: You Beat ${l}, but ${l} Has No Coins`,
    [loserId]: actual > 0 ? `${label}: You Lost to ${w}` : `${label}: You Lost to ${w}, No Coins to Pay`,
  };
  // A battle result touches both players: the screen and the other phones pop it up
  return addLog(state, { ...logEntry(winnerId, text, actual), notes, big: true });
}

// ─── Space effects ────────────────────────────────────────────────────────────

function applyCoinsSpace(state: GameState, playerId: string): GameState {
  state = addCoins(state, playerId, CONFIG.coinsGain);
  return addLog(state, logEntry(playerId, `Blue Space: +${coinCount(CONFIG.coinsGain)}`, CONFIG.coinsGain));
}

function applyLoseCoinsSpace(state: GameState, playerId: string): GameState {
  state = loseCoinsUnlucky(state, playerId, CONFIG.coinsLoss).state;
  return addLog(state, logEntry(playerId, `Red Space: −${coinCount(CONFIG.coinsLoss)}`, -CONFIG.coinsLoss));
}

function applyGiftSpace(state: GameState, playerId: string, rng: () => number): GameState {
  const p = state.players[playerId];
  const item = pickRandomItem(rng);

  if (p.items.length >= CONFIG.itemLimit) {
    state = addLog(state, logEntry(playerId, `Gift: ${ITEMS[item].name} (Bag Full, Choose a Swap)`));
    return enqueue(state, { type: 'giftSwap', newItem: item });
  }

  state = giveItem(state, playerId, item);
  return addLog(state, logEntry(playerId, `Gift: ${ITEMS[item].name}`));
}

function applyLuckySpace(state: GameState, playerId: string, rng: () => number): GameState {
  const outcome = weightedPick(LUCKY_OUTCOMES, rng);

  if (outcome.type === 'coins') {
    state = addCoins(state, playerId, outcome.amount);
    return addLog(state, { ...logEntry(playerId, `Lucky Payout: +${coinCount(outcome.amount)}`, outcome.amount), lucky: { coins: outcome.amount } });
  }

  // item outcome
  const item = pickRandomItem(rng);
  if (state.players[playerId].items.length >= CONFIG.itemLimit) {
    state = addLog(state, { ...logEntry(playerId, `Lucky Payout: ${ITEMS[item].name} (Bag Full, Choose a Swap)`), lucky: { item, bagFull: true } });
    return enqueue(state, { type: 'giftSwap', newItem: item });
  }
  state = giveItem(state, playerId, item);
  return addLog(state, { ...logEntry(playerId, `Lucky Payout: ${ITEMS[item].name}`), lucky: { item } });
}

/**
 * Shooting Star draw: a random number of the other players (1 to all of them,
 * each count equally likely), picked at random, each pay shootingStarCoins
 * (less if they have less).
 */
function drawShootingStar(state: GameState, playerId: string, rng: () => number): GameState {
  const others = state.turnOrder.filter(id => id !== playerId);
  if (others.length === 0) return state;
  const count = 1 + Math.floor(rng() * others.length);
  const pool = [...others];
  for (let i = pool.length - 1; i > 0; i--) {          // shuffle
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const payers = pool.slice(0, count);

  let gained = 0;
  const paidBy: Record<string, number> = {};
  for (const id of payers) {
    const paid = loseCoinsUnlucky(state, id, CONFIG.shootingStarCoins);
    state = paid.state;
    paidBy[id] = paid.lost;
    gained += paid.lost;
  }
  state = addCoins(state, playerId, gained);
  const name = (id: string) => state.players[id].realName;
  // "Kevin and Lukas Each Pay Joe 1 Coin, Khoa Has No Coins": who pays whom, grouped by amount
  const text = (to: string) => {
    const amounts = [...new Set(payers.map(id => paidBy[id]))].filter(a => a > 0).sort((a, b) => b - a);
    const parts = amounts.map(a => {
      const ids = payers.filter(id => paidBy[id] === a);
      return `${nameList(ids.map(name))} ${ids.length === 1 ? 'Pays' : 'Each Pay'} ${to} ${coinCount(a)}`;
    });
    const broke = payers.filter(id => paidBy[id] === 0);
    if (broke.length) parts.push(`${nameList(broke.map(name))} ${broke.length === 1 ? 'Has' : 'Have'} No Coins`);
    return `Shooting Star: ${parts.join(', ')}`;
  };
  // Each player reads their own version: the lander "…Pay You…", a payer "You Pay Joe 1 Coin"
  const notes: Record<string, string> = { [playerId]: text('You') };
  for (const id of payers) {
    notes[id] = paidBy[id] > 0 ? `Shooting Star: You Pay ${name(playerId)} ${coinCount(paidBy[id])}` : `Shooting Star: Drawn, but You Have No Coins`;
  }
  return addLog(state, { ...logEntry(playerId, text(name(playerId)), gained), notes, big: true }); // others pay: the screen pops it up
}

/** Yoshi's Egg, once the player taps it: draw what's inside. */
function crackEgg(state: GameState, playerId: string, rng: () => number): GameState {
  const outcome = weightedPick(YOSHI_EGG_OUTCOMES, rng);
  if (outcome.type === 'coins') {
    state = addCoins(state, playerId, CONFIG.yoshiEggCoins);
    return addLog(state, logEntry(playerId, `Yoshi's Egg: +${coinCount(CONFIG.yoshiEggCoins)}`, CONFIG.yoshiEggCoins));
  }
  if (outcome.type === 'item') return applyGiftSpace(state, playerId, rng);
  return addLog(state, logEntry(playerId, "Yoshi's Egg: Empty"));
}

function applyEventSpace(state: GameState, playerId: string, rng: () => number): GameState {
  const event = weightedPick(EVENTS, rng); // weights from game.config.ts
  const before = state.log.length;
  state = applyEvent(state, playerId, event.id, rng);
  // Events that finish straight away: tag their result for the "Your event" popup.
  // Events with a choice (Boo's Bargain, Shooting Star) tag their result when answered.
  return event.kind === 'auto' ? tagEvent(state, before, event.name) : state;
}

/** Mark the log lines added since `before` as the result of an Event space. */
function tagEvent(state: GameState, before: number, eventName: string): GameState {
  const added = state.log.length - before;
  if (added <= 0) return state;
  return { ...state, log: [...state.log.slice(0, added).map(e => ({ ...e, event: eventName })), ...state.log.slice(added)] };
}

const eventName = (id: EventId) => EVENTS.find(e => e.id === id)!.name;

function applyEvent(state: GameState, playerId: string, eventId: EventId, rng: () => number): GameState {
  switch (eventId) {
    case 'yoshisEgg': {
      // The player taps the egg on their phone; what's inside is drawn when they do
      state = addLog(state, logEntry(playerId, "Yoshi's Egg: Tap to Crack It"));
      return enqueue(state, { type: 'yoshisEgg' });
    }

    case 'boosBargain': {
      state = addLog(state, logEntry(playerId, "Boo's Bargain: Choose Your Deal"));
      return enqueue(state, { type: 'booBargain' });
    }

    case 'hauntedMirror': {
      const targetId = pickOtherPlayer(state, playerId, rng);
      const p = state.players[playerId];
      const t = state.players[targetId];
      state = setPlayer(state, { ...p, space: t.space });
      state = setPlayer(state, { ...t, space: p.space });
      state = addLog(state, { ...logEntry(playerId, `Haunted Mirror: ${p.realName} swapped spaces with ${t.realName}`), big: true });
      return state;
    }

    case 'starShuffle': {
      const newSpot = pickOtherStarSpot(state.starSpot, rng);
      state = { ...state, starSpot: newSpot };
      state = addLog(state, logEntry(playerId, `Star Shuffle: Star Moved to Spot ${newSpot}`)); // the lander's event
      return state;
    }

    case 'shootingStar': {
      // The player spins on their phone; the draw happens when they answer
      state = addLog(state, logEntry(playerId, 'Shooting Star: Spin to See Who Pays'));
      return enqueue(state, { type: 'shootingStar' });
    }

    default:
      return state;
  }
}

function applyVsSpace(state: GameState): GameState {
  return enqueue(state, { type: 'chooseVsOpponent' });
}

/** Shops open in every round but the last (CONFIG.shopsClosedLastRound). */
export function shopsOpen(round: number): boolean {
  return !(CONFIG.shopsClosedLastRound && round >= CONFIG.rounds);
}

function applyShopSpace(state: GameState, shopId: 1 | 2 | 3): GameState {
  if (!shopsOpen(state.round)) {
    return addLog(state, logEntry(currentPlayerId(state), `Shop ${shopId}: Closed in the Last Round`));
  }
  return enqueue(state, { type: 'shop', shopId });
}

function applyBowserSpace(state: GameState, playerId: string, rng: () => number): GameState {
  if (state.round <= CONFIG.bowserSleepRounds) {
    const lost = Math.min(state.players[playerId].coins, CONFIG.bowserSleepCost);
    state = addCoins(state, playerId, -lost);
    state = addLog(state, { ...logEntry(playerId, `Bowser Asleep: ${lossText(lost, CONFIG.bowserSleepCost)}`, -lost), bowserHit: 'Bowser is asleep',
      ...(lost < CONFIG.bowserSleepCost && lost > 0 ? { notes: { [playerId]: `Bowser Asleep: ${lossText(lost, CONFIG.bowserSleepCost, 'You')}` } } : {}) });
    return state;
  }

  const spin = weightedPick(BOWSER_WHEEL, rng);
  // The TV spins the wheel to this result; phones wait for it (log lines tagged bowser)
  state = { ...state, bowserSpin: { playerId, eventId: spin.id, at: Date.now() } };
  const before = state.log.length;
  state = applyBowserEvent(state, playerId, spin.id, rng);
  const added = state.log.length - before;
  return added > 0 ? { ...state, log: [...state.log.slice(0, added).map(e => ({ ...e, bowser: true, bowserHit: spin.name })), ...state.log.slice(added)] } : state;
}

function applyBowserEvent(state: GameState, playerId: string, eventId: BowserEventId, rng: () => number): GameState {
  switch (eventId) {
    case 'bowsersToll': {
      const p = state.players[playerId];
      const lost = Math.floor(p.coins / 2);
      state = addCoins(state, playerId, -lost);
      state = addLog(state, logEntry(playerId, lost > 0 ? `Bowser's Toll: −${coinCount(lost)}`
        : p.coins === 0 ? "Bowser's Toll: No Coins to Lose" : "Bowser's Toll: Nothing to Lose", -lost));
      return state;
    }

    case 'starGrab': {
      const p = state.players[playerId];
      if (p.stars > 0) {
        state = setPlayer(state, { ...p, stars: p.stars - 1 });
        state = addLog(state, logEntry(playerId, "Bowser's Star Grab: −1 Star", 0, -1));
      } else {
        const lost = Math.min(p.coins, CONFIG.starGrabFallback);
        state = addCoins(state, playerId, -lost);
        state = addLog(state, { ...logEntry(playerId, `Bowser's Star Grab: No Star, ${lossText(lost, CONFIG.starGrabFallback)}`, -lost),
          ...(lost < CONFIG.starGrabFallback && lost > 0 ? { notes: { [playerId]: `Bowser's Star Grab: No Star, ${lossText(lost, CONFIG.starGrabFallback, 'You')}` } } : {}) });
      }
      return state;
    }

    case 'bowserTax': {
      const notes: Record<string, string> = {};
      for (const id of state.turnOrder) {
        const lost = Math.min(state.players[id].coins, 5);
        if (lost < 5) notes[id] = `Bowser Tax: ${lossText(lost, 5, 'You')}`;
        state = addCoins(state, id, -lost);
      }
      state = addLog(state, { ...logEntry(null, 'Bowser Tax: Everyone −5 Coins'), ...(Object.keys(notes).length ? { notes } : {}) });
      return state;
    }

    case 'bowserRevolution': {
      const total = state.turnOrder.reduce((s, id) => s + state.players[id].coins, 0);
      const share = Math.floor(total / state.turnOrder.length);
      for (const id of state.turnOrder) {
        state = setPlayer(state, { ...state.players[id], coins: share });
      }
      state = addLog(state, logEntry(null, `Bowser Revolution: Everyone Now Has ${coinCount(share)}`));
      return state;
    }

    case 'bowsersCharity': {
      // The lander gives bowserCharityCoins (or all they have) to the last of the other players
      // (fewest Stars, then fewest coins; a tie is drawn at random).
      const others = state.turnOrder.filter(id => id !== playerId && isActive(state, id));
      if (others.length === 0) return addLog(state, logEntry(playerId, "Bowser's Charity: Nobody to Give To"));
      const rank = (id: string) => [state.players[id].stars, state.players[id].coins];
      const [ls, lc] = others.map(rank).reduce((m, r) => (r[0] < m[0] || (r[0] === m[0] && r[1] < m[1]) ? r : m));
      const lastOnes = others.filter(id => rank(id)[0] === ls && rank(id)[1] === lc);
      const toId = lastOnes[Math.floor(rng() * lastOnes.length)];
      const given = Math.min(state.players[playerId].coins, CONFIG.bowserCharityCoins);
      state = addCoins(state, playerId, -given);
      state = addCoins(state, toId, given);
      const to = state.players[toId].realName;
      return addLog(state, logEntry(playerId, given > 0
        ? `Bowser's Charity: ${state.players[playerId].realName} gives ${coinCount(given)}${given < CONFIG.bowserCharityCoins ? ' (All They Had)' : ''} to ${to} (Last Place)`
        : `Bowser's Charity: No Coins to Give to ${to} (Last Place)`, -given));
    }

    case 'coinSwap': {
      const others = state.turnOrder.filter(id => id !== playerId && isActive(state, id));
      if (others.length === 0) return addLog(state, logEntry(playerId, 'Coin Swap: Nobody to Swap With'));
      const otherId = others[Math.floor(rng() * others.length)];
      const mine = state.players[playerId].coins, theirs = state.players[otherId].coins;
      state = setPlayer(state, { ...state.players[playerId], coins: theirs });
      state = setPlayer(state, { ...state.players[otherId], coins: mine });
      return addLog(state, logEntry(playerId, `Coin Swap: ${state.players[playerId].realName} (${mine}) and ${state.players[otherId].realName} (${theirs}) swap Coins`, theirs - mine));
    }

    case 'fakeGift': {
      state = addCoins(state, playerId, 1);
      state = addLog(state, logEntry(playerId, 'Fake Gift: +1 Coin', 1));
      return state;
    }

    default: {
      const _: never = eventId;
      return state;
    }
  }
}

// ─── Queue processing ─────────────────────────────────────────────────────────

/**
 * Processes all automatic pending steps from the front of the queue.
 * Stops at the first interactive step.
 * When the queue empties, advances the turn.
 */
function processQueue(state: GameState, rng: () => number): GameState {
  while (state.pendingQueue.length > 0) {
    const step = state.pendingQueue[0];

    if (step.type !== 'applySpace') {
      // Interactive step — stop and wait for answerPending
      return state;
    }

    // applySpace is automatic: dequeue first, then apply the effect.
    // Mark the step so what happens here pops up apart from what came before.
    state = { ...state, marks: [...(state.marks ?? []), { players: state.players, logLength: state.log.length, starSpot: state.starSpot }] };
    state = dequeueFirst(state);
    const { spaceId } = step;
    const playerId = currentPlayerId(state);
    const space = getSpace(spaceId);

    switch (space.type) {
      case 'coins':
        state = applyCoinsSpace(state, playerId);
        break;
      case 'loseCoins':
        state = applyLoseCoinsSpace(state, playerId);
        break;
      case 'gift':
        state = applyGiftSpace(state, playerId, rng);
        break;
      case 'lucky':
        state = bumpStats(state, playerId, s => ({ ...s, luckyLandings: (s.luckyLandings ?? 0) + 1 }));
        state = applyLuckySpace(state, playerId, rng);
        break;
      case 'event':
        state = applyEventSpace(state, playerId, rng);
        break;
      case 'vs':
        state = applyVsSpace(state);
        break;
      case 'shop':
        if (space.shop != null) {
          state = applyShopSpace(state, space.shop as 1 | 2 | 3);
        }
        break;
      case 'bowser':
        state = applyBowserSpace(state, playerId, rng);
        break;
    }
    // Loop continues — might be more automatic steps (e.g., giftSwap could follow)
  }

  // Queue is empty. From round CONFIG.sameSpaceBattleFromRound: if the player who
  // landed (own roll) shares the space with anyone, they challenge one of them.
  if (state.sameSpaceCheck !== undefined && state.phase === 'playing') {
    const spaceId = state.sameSpaceCheck;
    state = { ...state, sameSpaceCheck: undefined };
    const playerId = currentPlayerId(state);
    const among = state.players[playerId]?.space === spaceId
      ? state.turnOrder.filter(id => id !== playerId && isActive(state, id) && state.players[id].space === spaceId)
      : []; // moved away by the space itself (Haunted Mirror…)
    if (among.length > 0) {
      const names = among.map(id => state.players[id].realName).join(' and ');
      state = addLog(state, logEntry(playerId, `Same Space as ${names}: VS Battle!`));
      return enqueue(state, { type: 'chooseVsOpponent', among });
    }
  }

  // Last of all: the coins for landing on a gift, Lucky, event, VS, shop or Star space
  if (state.landingCoins && state.phase === 'playing') {
    const playerId = currentPlayerId(state);
    state = { ...state, landingCoins: undefined };
    if (isActive(state, playerId)) {
      // Its own popup step, after the space's result
      state = { ...state, marks: [...(state.marks ?? []), { players: state.players, logLength: state.log.length, starSpot: state.starSpot }] };
      state = addCoins(state, playerId, CONFIG.landingCoins);
      state = addLog(state, logEntry(playerId, `Space: +${coinCount(CONFIG.landingCoins)}`, CONFIG.landingCoins));
    }
  }

  // Queue is empty — advance turn unless we're not in playing phase
  if (state.phase === 'playing') {
    state = advanceTurn(state);
  }

  return state;
}

/** Ends the VS battle at the front of the queue: the winner takes the stake, or a tie (null) moves no coins. */
function finishVsBattle(state: GameState, step: Extract<PendingStep, { type: 'vsBattle' }>, winnerId: string | null, rng: () => number): GameState {
  const battle = VS_BATTLES.find(b => b.id === step.battleId)!;
  state = dequeueFirst(state);
  if (winnerId === null) {
    const names = `${state.players[step.attackerId].realName} and ${state.players[step.defenderId].realName}`;
    const both = !!step.quiz?.answer && step.quiz.guesses?.[step.attackerId] === step.quiz.answer;
    const why = step.quiz ? (both ? 'Both Right at the Same Moment' : 'Nobody Guessed Right') : 'Tie';
    state = addLog(state, { ...logEntry(null, `${battle.name}: ${why}, ${names} Keep Their Coins`), big: true });
  } else {
    const loserId = winnerId === step.attackerId ? step.defenderId : step.attackerId;
    state = payStake(state, winnerId, loserId, step.stake, battle.name);
  }
  return processQueue(state, rng);
}

/**
 * Random teams for this round's minigame (MINIGAME_TEAMS), from the players still
 * in the game. { count }: sizes differ by at most 1. { size }: with players left
 * over, the first teams get one extra each.
 */
export function drawTeams(ids: string[], spec: TeamSpec, rng: () => number): string[][] {
  const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if ('catcher' in spec) return pool.length ? [[pool[0]], pool.slice(1)] : [];
  const count = Math.max(1, Math.min(pool.length, 'count' in spec ? spec.count : Math.floor(pool.length / spec.size)));
  const teams: string[][] = Array.from({ length: count }, () => []);
  if ('count' in spec) {
    pool.forEach((id, i) => teams[i % count].push(id));
  } else {
    // Full teams first; anyone left over joins a team (the first ones), one each.
    const full = count * spec.size;
    pool.forEach((id, i) => teams[i < full ? Math.floor(i / spec.size) : (i - full) % count].push(id));
  }
  return teams;
}

function withTeams(state: GameState, rng: () => number): GameState {
  const spec = state.minigameId ? MINIGAME_TEAMS[state.minigameId] : undefined;
  if (!spec) return state;
  const teams = drawTeams(state.turnOrder.filter(id => isActive(state, id)), spec, rng);
  state = { ...state, minigameTeams: teams };
  const text = teams.map((t, i) => `${teamName(state.minigameId, i)}: ${t.map(id => state.players[id].realName).join(', ')}`).join(' · ');
  return addLog(state, logEntry(null, text));
}

// ─── Enter space ──────────────────────────────────────────────────────────────

/** A Reverse Mushroom sends this move backwards (not from the start, where there is no backwards). */
export function movesBackwards(player: Player): boolean {
  return !!player.reversed && player.space !== null;
}

/** Most steps this player may move this turn: the die, plus any Mushroom used. */
export function maxStepsThisTurn(state: GameState): number {
  return CONFIG.maxRoll + (state.bonusSteps ?? 0);
}

/**
 * Why this move is not allowed, or null if it is. A move may be at most the
 * die's 10 steps, plus 3 for a Mushroom or 10 for a Golden Mushroom (2 throws)
 * used this turn. Used by the reducer and by /api/action for a clear message.
 */
export function moveProblem(state: GameState, playerId: string, spaceId: number): string | null {
  if (!isBoardPosition(spaceId)) return 'That space is not on the board';
  const player = state.players[playerId];
  const fromId = player?.space ?? START_ID;
  const steps = stepsBetween(fromId, spaceId, !!player && movesBackwards(player));
  const max = maxStepsThisTurn(state);
  if (steps > max) {
    return steps === Infinity
      ? 'You cannot reach that space from where you are'
      : `That is ${steps} steps away. You can move at most ${max} this turn`;
  }
  return null;
}


// ─── Bonus Star counters ──────────────────────────────────────────────────────

function statsOf(state: GameState, playerId: string): PlayerStats {
  return state.stats?.[playerId] ?? { minigameCoins: 0, maxCoins: state.players[playerId]?.coins ?? 0, eventLandings: 0 };
}

function bumpStats(state: GameState, playerId: string, change: (s: PlayerStats) => PlayerStats): GameState {
  return { ...state, stats: { ...(state.stats ?? {}), [playerId]: change(statsOf(state, playerId)) } };
}

/** Take coins from a player because of a red space or another player; counts for the Unlucky Star. */
function loseCoinsUnlucky(state: GameState, playerId: string, amount: number): { state: GameState; lost: number } {
  const lost = Math.min(amount, state.players[playerId].coins);
  state = addCoins(state, playerId, -lost);
  if (lost > 0) state = bumpStats(state, playerId, s => ({ ...s, coinsLost: (s.coinsLost ?? 0) + lost }));
  return { state, lost };
}

/** After every action: remember each player's highest coin balance (Coin Star). */
function trackMaxCoins(state: GameState): GameState {
  let changed = false;
  const stats = { ...(state.stats ?? {}) };
  for (const p of Object.values(state.players)) {
    const s = stats[p.id] ?? statsOf(state, p.id);
    if (!stats[p.id] || p.coins > s.maxCoins) {
      stats[p.id] = { ...s, maxCoins: Math.max(s.maxCoins, p.coins) };
      changed = true;
    }
  }
  return changed ? { ...state, stats } : state;
}

/** The players with the best score for a bonus Star (ties all win; nobody if the best is 0). */
/** The final ranking: most Stars, then most coins. */
export function finalRanking(state: GameState): Player[] {
  return Object.values(state.players).sort((a, b) => b.stars - a.stars || b.coins - a.coins);
}

/** Whoever is top of the final ranking (all of them if tied on Stars and coins). */
export function finalWinners(state: GameState): Player[] {
  const ranked = finalRanking(state);
  const top = ranked[0];
  return top ? ranked.filter(p => p.stars === top.stars && p.coins === top.coins) : [];
}

/** One player's score for a bonus Star. */
export function bonusScore(state: GameState, id: BonusStarId, pid: string): number {
  const s = statsOf(state, pid);
  switch (id) {
    case 'minigame': return s.minigameCoins;
    case 'coin':     return s.maxCoins;
    case 'event':    return s.eventLandings;
    case 'lucky':    return s.luckyLandings ?? 0;
    case 'unlucky':  return (s.coinsLost ?? 0) + (s.starsLost ?? 0) * UNLUCKY_STAR_VALUE;
  }
}

export function bonusWinners(state: GameState, id: BonusStarId): { winners: string[]; score: number } {
  const score = (pid: string) => bonusScore(state, id, pid);
  const ids = Object.keys(state.players).filter(pid => !state.players[pid].left); // went home: no bonus Stars
  const best = Math.max(0, ...ids.map(score));
  return { winners: best > 0 ? ids.filter(pid => score(pid) === best) : [], score: best };
}

function handleEnterSpace(
  state: GameState,
  playerId: string,
  spaceId: number,
  rng: () => number,
): GameState {
  if (state.phase !== 'playing') return state;
  if (currentPlayerId(state) !== playerId) return state;
  if (state.pendingQueue.length > 0) return state;
  if (moveProblem(state, playerId, spaceId)) return state;
  state = { ...state, announcement: undefined }; // the first move closes the new-rules announcement

  const player = state.players[playerId];
  const fromId = player.space ?? START_ID;
  const maxSteps = maxStepsThisTurn(state); // routes longer than this roll could not have happened
  const reverse = movesBackwards(player);

  // Move the player; any Mushroom bonus and Reverse Mushroom are used up by this move
  state = setPlayer(state, { ...player, space: spaceId, reversed: false });
  state = addLog(state, { ...logEntry(playerId, `Landed on Space ${spaceId} (${SPACE_LOG_NAME[getSpace(spaceId).type]})`), landed: spaceId });
  if ((EVENT_STAR_SPACES as readonly string[]).includes(getSpace(spaceId).type)) {
    state = bumpStats(state, playerId, s => ({ ...s, eventLandings: s.eventLandings + 1 }));
  }
  state = { ...state, bonusSteps: 0 };

  // Build the pending queue
  const queue: PendingStep[] = [];

  // Check star on route
  const starSpot = getStarSpot(state.starSpot);
  const starResult = checkStarPass(fromId, spaceId, starSpot, maxSteps, reverse);
  if (starResult !== 'none' && player.coins >= CONFIG.starPrice) {
    queue.push({ type: 'starOffer', starSpot: state.starSpot });
  }

  // Check shops passed en route (not the landing space)
  const passedShops = shopsOpen(state.round) ? shopsPassedEnRoute(fromId, spaceId, maxSteps, reverse) : [];
  for (const shopId of passedShops) {
    queue.push({ type: 'shop', shopId });
  }

  // Deferred space effect
  queue.push({ type: 'applySpace', spaceId });

  state = { ...state, pendingQueue: queue };
  if (state.round >= CONFIG.sameSpaceBattleFromRound) state = { ...state, sameSpaceCheck: spaceId };
  if ((LANDING_COINS_SPACES as readonly string[]).includes(getSpace(spaceId).type)) state = { ...state, landingCoins: true };

  return processQueue(state, rng);
}

// ─── Answer pending ───────────────────────────────────────────────────────────

function handleAnswerPending(
  state: GameState,
  playerId: string,
  answer: { type: string; [k: string]: unknown },
  rng: () => number,
): GameState {
  if (state.pendingQueue.length === 0) return state;
  const step = state.pendingQueue[0];
  if (step.type !== answer.type) return state;
  if (pendingResponder(state) !== playerId) return state;

  switch (step.type) {
    case 'starOffer': {
      const ans = answer as { type: 'starOffer'; buy: boolean };
      state = dequeueFirst(state);
      if (ans.buy) {
        state = addCoins(state, playerId, -CONFIG.starPrice);
        const p = state.players[playerId];
        state = setPlayer(state, { ...p, stars: p.stars + 1 });
        // Star moves to a different spot after purchase
        const newSpot = pickOtherStarSpot(step.starSpot, rng);
        state = { ...state, starSpot: newSpot };
        state = addLog(state, logEntry(playerId, `Star Bought: −${coinCount(CONFIG.starPrice)}, Star Moves to Spot ${newSpot}`, -CONFIG.starPrice, 1));
      } else {
        state = addLog(state, logEntry(playerId, 'Star: Not Bought'));
      }
      return processQueue(state, rng);
    }

    case 'shop': {
      const ans = answer as { type: 'shop'; itemId: ItemId | null };
      state = dequeueFirst(state);
      if (ans.itemId !== null) {
        const p = state.players[playerId];
        const item = ITEMS[ans.itemId];
        if (p.coins >= item.price && p.items.length < CONFIG.itemLimit && item.shops.includes(step.shopId)) {
          state = addCoins(state, playerId, -item.price);
          state = giveItem(state, playerId, ans.itemId);
          state = addLog(state, logEntry(playerId, `Shop ${step.shopId}: Bought ${item.name} (−${coinCount(item.price)})`, -item.price));
        }
      } else {
        state = addLog(state, logEntry(playerId, `Shop ${step.shopId}: Bought Nothing`));
      }
      return processQueue(state, rng);
    }

    case 'chooseVsOpponent': {
      const ans = answer as { type: 'chooseVsOpponent'; opponentId: string; stake: number };
      const attacker = state.players[playerId];
      const defender = state.players[ans.opponentId];
      if (!defender || !isActive(state, ans.opponentId) || ans.opponentId === playerId) return state;
      if (step.among && !step.among.includes(ans.opponentId)) return state; // same-space battle

      // The challenger picks the stake, up to what the poorer player has.
      // OPEN: if either player has 0 coins the battle is played for 0.
      const { stake } = ans;
      const max = vsMaxStake(attacker, defender);
      const min = Math.min(CONFIG.vsMinStake, max);
      if (!Number.isInteger(stake) || stake < min || stake > max) return state;
      state = dequeueFirst(state);

      state = addLog(state, logEntry(playerId, `VS Battle: ${attacker.realName} challenges ${defender.realName} for ${coinCount(stake)}, ${defender.realName} picks the battle`)); // not big: the screen shows its challenge banner instead
      state = prependQueue(state, {
        type: 'chooseVsBattle',
        attackerId: playerId,
        defenderId: ans.opponentId,
        stake,
      });
      return processQueue(state, rng);
    }

    case 'chooseVsBattle': {
      const ans = answer as { type: 'chooseVsBattle'; battleId: string };
      const battle = VS_BATTLES.find(b => b.id === ans.battleId);
      if (!battle) return state;
      const { attackerId, defenderId, stake } = step;
      if (!battle.quiz) {
        state = dequeueFirst(state);
        state = addLog(state, logEntry(defenderId, `VS Battle: ${state.players[defenderId].realName} picks ${battle.name}`));
      }

      if (battle.id === 'deathroll') {
        return prependQueue(state, {
          type: 'deathroll',
          attackerId,
          defenderId,
          stake,
          currentRollerId: attackerId,
          currentMax: CONFIG.deathrollStart,
        });
      }
      if (battle.quiz) {
        // The server picked a submission neither player sent (/api/action).
        const pick = (answer as { submission?: QuizPick }).submission;
        const wanted: string = battle.quiz;
        if (!pick || pick.kind !== wanted) return state;
        if (QUIZ.noRepeats && (state.usedSubmissions ?? []).includes(pick.id)) return state;
        const quiz: QuizShown = { id: pick.id, kind: pick.kind, ...(pick.quote !== undefined ? { quote: pick.quote } : {}), ...(pick.hasFull ? { hasFull: true } : {}) };
        state = { ...state, usedSubmissions: [...(state.usedSubmissions ?? []), pick.id] };
        state = dequeueFirst(state);
        state = addLog(state, logEntry(defenderId, `VS Battle: ${state.players[defenderId].realName} picks ${battle.name}`));
        return prependQueue(state, { type: 'vsBattle', battleId: battle.id, attackerId, defenderId, stake, quiz });
      }
      return state;
    }

    case 'deathroll': {
      // The server rolls 1–currentMax for the current roller.
      const roll = Math.floor(rng() * step.currentMax) + 1;
      const rollerName = state.players[step.currentRollerId].realName;

      if (roll === 1) {
        const loserId = step.currentRollerId;
        const winnerId = loserId === step.attackerId ? step.defenderId : step.attackerId;
        state = dequeueFirst(state);
        state = addLog(state, logEntry(loserId, `Deathroll: ${rollerName} rolled 1 (of ${step.currentMax})`));
        state = payStake(state, winnerId, loserId, step.stake, 'Deathroll');
        return processQueue(state, rng);
      }

      const nextRollerId =
        step.currentRollerId === step.attackerId ? step.defenderId : step.attackerId;
      state = addLog(state, logEntry(step.currentRollerId, `Deathroll: ${rollerName} rolled ${roll} (of ${step.currentMax})`));
      return {
        ...state,
        pendingQueue: [
          { ...step, currentMax: roll, currentRollerId: nextRollerId, lastRoll: roll },
          ...state.pendingQueue.slice(1),
        ],
      };
    }

    case 'giftSwap': {
      const ans = answer as { type: 'giftSwap'; swapOut: ItemId | null };
      state = dequeueFirst(state);
      const p = state.players[playerId];
      if (ans.swapOut !== null && p.items.includes(ans.swapOut)) {
        const newItems = p.items.filter(i => i !== ans.swapOut);
        newItems.push(step.newItem);
        state = setPlayer(state, { ...p, items: newItems });
        state = addLog(state, logEntry(playerId, `Bag: Swapped ${ITEMS[ans.swapOut].name} for ${ITEMS[step.newItem].name}`));
      } else {
        state = addLog(state, logEntry(playerId, `Bag Full: Left the ${ITEMS[step.newItem].name}`));
      }
      return processQueue(state, rng);
    }

    case 'booBargain': {
      const ans = answer as { type: 'booBargain'; choice: string; targetId?: string };
      if (ans.targetId && (!isActive(state, ans.targetId) || ans.targetId === playerId)) return state;
      state = dequeueFirst(state);
      const logBefore = state.log.length;

      if (ans.choice === 'stealCoins' && ans.targetId) {
        const p = state.players[playerId];
        if (p.coins >= CONFIG.booBargainCoinCost) {
          const target = state.players[ans.targetId];
          const steal = Math.min(CONFIG.booBargainCoinMax, target.coins);
          state = addCoins(state, playerId, -CONFIG.booBargainCoinCost + steal);
          state = loseCoinsUnlucky(state, ans.targetId, steal).state;
          state = addLog(state, { ...logEntry(playerId, `Boo's Bargain: ${p.realName} stole ${coinCount(steal)} from ${target.realName}`, steal - CONFIG.booBargainCoinCost), big: true });
        }
      } else if (ans.choice === 'stealStar' && ans.targetId) {
        const p = state.players[playerId];
        const target = state.players[ans.targetId];
        if (p.coins >= CONFIG.booBargainStarCost && target.stars > 0) {
          state = addCoins(state, playerId, -CONFIG.booBargainStarCost);
          state = setPlayer(state, { ...target, stars: target.stars - 1 });
          state = bumpStats(state, ans.targetId, s => ({ ...s, starsLost: (s.starsLost ?? 0) + 1 }));
          const updatedP = state.players[playerId];
          state = setPlayer(state, { ...updatedP, stars: updatedP.stars + 1 });
          state = addLog(state, { ...logEntry(playerId, `Boo's Bargain: ${p.realName} stole a Star from ${target.realName}`, -CONFIG.booBargainStarCost, 1), big: true });
        }
      } else {
        state = addLog(state, logEntry(playerId, "Boo's Bargain: Skipped"));
      }
      state = tagEvent(state, logBefore, eventName('boosBargain'));
      return processQueue(state, rng);
    }

    case 'yoshisEgg': {
      state = dequeueFirst(state);
      const before = state.log.length;
      state = crackEgg(state, playerId, rng);
      state = tagEvent(state, before, eventName('yoshisEgg'));
      return processQueue(state, rng);
    }

    case 'shootingStar': {
      state = dequeueFirst(state);
      const before = state.log.length;
      state = drawShootingStar(state, playerId, rng);
      state = tagEvent(state, before, eventName('shootingStar'));
      return processQueue(state, rng);
    }

    case 'applySpace':
    case 'vsBattle':
      return state; // applySpace runs in processQueue; vsBattle is resolved by the host

    default: {
      const _: never = step;
      return state;
    }
  }
}

// ─── Use item ─────────────────────────────────────────────────────────────────

// Items used on another player. A Super Shield held by that player cancels them.
export const TARGET_ITEMS: readonly ItemId[] = ['shell', 'booBell', 'warpCard', 'reverseMushroom'];
// Target items that may also be used on yourself.
export const SELF_TARGET_ITEMS: readonly ItemId[] = ['reverseMushroom'];

/**
 * Why this item cannot be used now, or null if it can. Checked before the item
 * is used up, so a mistake never costs the item. Also gives /api/action its message.
 */
export function removeProblem(state: GameState, playerId: string): string | null {
  const p = state.players[playerId];
  if (!p) return 'No such player';
  if (state.phase === 'lobby') return null;
  if (state.phase === 'finished') return 'The game is over';
  if (p.left) return `${p.realName} has already gone home`;
  if (state.pendingQueue.length > 0) return 'Finish the current step first';
  if (state.turnOrder.length <= 1) return 'The last player can’t go home';
  return null;
}

export function itemProblem(state: GameState, playerId: string, itemId: ItemId, targetId?: string): string | null {
  const p = state.players[playerId];
  if (!p || !p.items.includes(itemId)) return 'You don’t have that item';
  if (itemId === 'superShield') return 'The Super Shield works by itself when someone attacks you';
  if (state.phase !== 'playing' || currentPlayerId(state) !== playerId) return 'Items can only be used on your turn';
  if (state.pendingQueue.length > 0) return 'Finish the current step first';
  if (TARGET_ITEMS.includes(itemId)) {
    if (!targetId || !isActive(state, targetId)) return 'Pick a player';
    if (targetId === playerId && !SELF_TARGET_ITEMS.includes(itemId)) return 'Pick another player';
  }
  return null;
}

// ─── Player corrections ───────────────────────────────────────────────────────

/** The player's own turn is the latest thing that happened (undoMyTurn): why not, or null. */
export function undoTurnProblem(store: GameStore, playerId: string): string | null {
  const s = store.current;
  const t = s.turnStart;
  if (!t || t.playerId !== playerId) return 'Only your own turn can be undone, while nobody else has played since';
  if (s.phase === 'finished' || s.phase === 'lobby') return 'The game is not running';
  if (s.round !== t.round || (s.phase === 'minigame' && s.minigameId)) return 'Too late: the minigame has been drawn. Ask the host';
  const steps = s.processedActionIds.length - t.actionCount;
  if (steps <= 0) return 'Nothing to undo yet';
  if (steps > store.history.length) return 'Too much has happened to undo it. Ask the host';
  return null;
}

/** fixMySpace: why not, or null. Open after your turn until the player before you starts their next one. */
export function fixSpaceProblem(state: GameState, playerId: string, spaceId: number): string | null {
  if (!isBoardPosition(spaceId)) return 'That space is not on the board';
  if (state.players[playerId]?.space === spaceId) return 'You are already on that space';
  return fixSpaceWindowProblem(state, playerId);
}

/** Whether "Fix my space" is open for this player now (null) or why not. */
export function fixSpaceWindowProblem(state: GameState, playerId: string): string | null {
  const p = state.players[playerId];
  if (!p || !isActive(state, playerId)) return 'You are not in the game';
  if (state.phase !== 'playing' && state.phase !== 'minigame') return 'The game is not running';
  const mine = state.lastTurnSeq?.[playerId];
  if (mine === undefined) return 'You have not had a turn yet';
  if (state.turnStart?.playerId === playerId && state.turnStart.round === state.round && state.turnStart.turnIndex === state.turnIndex && state.phase === 'playing') {
    return 'It is your turn: use Undo my turn instead';
  }
  const active = state.turnOrder.filter(id => isActive(state, id)).length;
  if ((state.turnSeq ?? 0) >= mine + active - 1 && active > 1) return 'Too late: the player before you has started their turn. Ask the host';
  return null;
}

function removeItem(state: GameState, playerId: string, itemId: ItemId): GameState {
  const p = state.players[playerId];
  const items = [...p.items];
  items.splice(items.indexOf(itemId), 1);
  return setPlayer(state, { ...p, items });
}

function handleUseItem(
  state: GameState,
  playerId: string,
  itemId: ItemId,
  targetId: string | undefined,
  _rng: () => number,
): GameState {
  if (itemProblem(state, playerId, itemId, targetId)) return state;
  const p = state.players[playerId];

  // Use the item up
  state = removeItem(state, playerId, itemId);

  // Super Shield: cancels the attack, and is used up too
  if (targetId && targetId !== playerId && TARGET_ITEMS.includes(itemId) && state.players[targetId].items.includes('superShield')) {
    state = removeItem(state, targetId, 'superShield');
    const target = state.players[targetId];
    const blocked = { itemId, attackerId: playerId, attackerName: p.realName, targetId, targetName: target.realName };
    return addLog(state, { ...logEntry(playerId, `Super Shield: ${target.realName} blocked ${p.realName}'s ${ITEMS[itemId].name}`), blocked, big: true });
  }

  switch (itemId) {
    case 'shell': {
      if (!targetId) return state;
      const target = state.players[targetId];
      if (!target) return state;
      state = loseCoinsUnlucky(state, targetId, CONFIG.shellCost).state;
      state = addLog(state, { ...logEntry(playerId, `Shell: ${p.realName} hit ${target.realName} (−${coinCount(CONFIG.shellCost)})`), big: true });
      return state;
    }

    case 'reverseMushroom': {
      const target = state.players[targetId!];
      state = setPlayer(state, { ...target, reversed: true });
      const who = targetId === playerId ? 'themselves' : target.realName;
      return addLog(state, { ...logEntry(playerId, `Reverse Mushroom: ${p.realName} used it on ${who}, next move goes backwards`), big: targetId !== playerId });
    }

    case 'warpCard': {
      if (!targetId) return state;
      const target = state.players[targetId];
      if (!target) return state;
      const mySpace = p.space;
      const theirSpace = target.space;
      state = setPlayer(state, { ...state.players[playerId], space: theirSpace });
      state = setPlayer(state, { ...target, space: mySpace });
      state = addLog(state, { ...logEntry(playerId, `Warp Card: ${p.realName} swapped places with ${target.realName}`), big: true });
      return state;
    }

    case 'booBell': {
      if (!targetId) return state;
      const target = state.players[targetId];
      if (!target) return state;
      const steal = Math.min(CONFIG.booBellMax, target.coins);
      state = loseCoinsUnlucky(state, targetId, steal).state;
      state = addCoins(state, playerId, steal);
      state = addLog(state, { ...logEntry(playerId, `Boo Bell: ${p.realName} stole ${coinCount(steal)} from ${target.realName}`), big: true });
      return state;
    }

    // Mushroom, Golden Mushroom, Custom Dice — movement bonuses noted in the log;
    // the actual extra movement is handled when the player enters their new space.
    case 'mushroom':
      state = { ...state, bonusSteps: (state.bonusSteps ?? 0) + CONFIG.mushRoll };
      state = addLog(state, logEntry(playerId, `Mushroom: +${CONFIG.mushRoll} Spaces This Turn`));
      return state;

    case 'goldenMushroom':
      state = { ...state, bonusSteps: (state.bonusSteps ?? 0) + CONFIG.goldenRoll };
      state = addLog(state, logEntry(playerId, 'Golden Mushroom: Throw the Dice Twice'));
      return state;

    case 'customDice':
      state = addLog(state, logEntry(playerId, 'Custom Dice: Choose Your Roll (1–10)'));
      return state;

    case 'superShield':
      return state; // passive, never used directly (itemProblem refuses it)

    default: {
      const _: never = itemId;
      return state;
    }
  }
}

// ─── Minigame payout ──────────────────────────────────────────────────────────

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

function handlePayMinigame(
  state: GameState,
  action: Extract<Action, { type: 'payMinigame' }>,
): GameState {
  if (state.phase !== 'minigame' || state.minigameResult) return state; // once per round (undo to correct it)
  const game = MINIGAMES.find(g => g.id === action.gameId);
  if (!game) return state;

  // What each player gets and their place, for the popups and the TV's results card
  const rows: Array<{ playerId: string; coins: number; place: string; order: number }> = [];
  let summary: string;

  if (game.payout === 'catcher') {
    const { catcherId } = action;
    if (!catcherId || !isActive(state, catcherId)) return state;
    const caught = Math.max(0, Math.floor(action.caught ?? 0));
    const catcherPay = CATCHER_PAYOUTS.catcherBase + caught * CATCHER_PAYOUTS.perCatch;
    const dodgerPay = Math.max(0, CATCHER_PAYOUTS.dodgerBase - caught * CATCHER_PAYOUTS.perCaught);
    for (const id of state.turnOrder) {
      rows.push(id === catcherId
        ? { playerId: id, coins: catcherPay, place: `Catcher, Caught ${caught}`, order: 0 }
        : { playerId: id, coins: dodgerPay, place: 'Dodger', order: 1 });
    }
    summary = `${game.name}: ${state.players[catcherId].realName} caught ${caught} (+${coinCount(catcherPay)}), Everyone Else +${coinCount(dodgerPay)}`;
  } else {
    for (const { playerId, rank } of action.rankings) {
      if (!isActive(state, playerId)) continue;
      if (game.payout === 'twoTeam') {
        rows.push({ playerId, coins: rank === 1 ? TWO_TEAM_PAYOUTS.winner : TWO_TEAM_PAYOUTS.loser, place: rank === 1 ? 'Winning Team' : 'Losing Team', order: rank });
      } else if (game.payout === 'topTwo') {
        rows.push({ playerId, coins: rank === 1 ? TOP_TWO_PAYOUTS.winner : TOP_TWO_PAYOUTS.other, place: rank === 1 ? 'Winner' : 'Everyone Else', order: rank });
      } else {
        rows.push({ playerId, coins: MINIGAME_PAYOUTS[rank] ?? MINIGAME_PAYOUT_OTHER, place: MINIGAME_PAYOUTS[rank] ? ordinal(rank) : 'Everyone Else', order: rank });
      }
    }
    const top = rows.filter(r => r.order === 1).map(r => state.players[r.playerId].realName);
    summary = top.length ? `${game.name}: ${top.join(' & ')} ${top.length === 1 ? 'wins' : 'win'}` : `${game.name}: Paid Out`;
  }

  rows.sort((x, y) => x.order - y.order || y.coins - x.coins);
  const notes: Record<string, string> = {};
  for (const r of rows) {
    state = addCoins(state, r.playerId, r.coins);
    notes[r.playerId] = `${game.name}: ${r.place}, +${coinCount(r.coins)}`;
  }
  state = { ...state, minigameResult: { gameId: game.id, at: Date.now(), rows: rows.map(({ playerId, coins, place }) => ({ playerId, coins, place })) } };
  return addLog(state, { ...logEntry(null, summary), notes });
}

/** The bonus Stars in play this game: the ones drawn at the end, or all of them in a game that ended before the draw existed. */
export function bonusStarsInPlay(state: GameState) {
  return state.bonusStarIds ? state.bonusStarIds.map(id => BONUS_STARS.find(b => b.id === id)!) : [...BONUS_STARS];
}

// ─── Main reducer ─────────────────────────────────────────────────────────────

function applyAction(state: GameState, action: Action, rng: () => number): GameState {
  switch (action.type) {
    case 'join': {
      if (state.phase !== 'lobby') return state;
      if (state.players[action.playerId]) return state; // already joined
      const player: Player = {
        id: action.playerId,
        character: action.character,
        realName: action.realName,
        color: action.color,
        stars: 0,
        coins: CONFIG.startCoins,
        space: null,
        items: [],
      };
      state = { ...state, players: { ...state.players, [action.playerId]: player } };
      state = addLog(state, logEntry(action.playerId, `Joined as ${action.character}`));
      return state;
    }

    case 'removePlayer': {
      const gone = state.players[action.playerId];
      if (!gone) return state;
      if (state.phase === 'lobby') {
        // In the lobby: the player is deleted, so the guest and the character are free again.
        const players = { ...state.players };
        delete players[action.playerId];
        state = { ...state, players };
        return addLog(state, logEntry(null, `Host: Removed ${gone.realName} (${gone.character})`));
      }
      // During the game (someone goes home): their Stars, coins and items stay as they are,
      // and they leave the turn order, so they get no more turns, payouts or bonus Stars
      // and nobody can pick them. They stay in the final ranking.
      if (removeProblem(state, action.playerId)) return state;
      const idx = state.turnOrder.indexOf(action.playerId);
      const turnOrder = state.turnOrder.filter(id => id !== action.playerId);
      let { turnIndex, phase } = state;
      let bonusSteps = state.bonusSteps;
      if (state.phase === 'playing') {
        if (idx < turnIndex) turnIndex -= 1;
        else if (idx === turnIndex) {
          // Their turn is skipped: the next player is up, or the round's minigame if they were last.
          bonusSteps = 0;
          if (turnIndex >= turnOrder.length) { turnIndex = 0; phase = 'minigame'; }
        }
      }
      state = { ...state, turnOrder, turnIndex, phase, bonusSteps };
      state = setPlayer(state, { ...gone, left: true });
      return addLog(state, logEntry(action.playerId, `Went Home: Keeps ${gone.stars} ⭐ and ${coinCount(gone.coins)}`));
    }

    case 'resetGame': {
      // Back to an empty lobby. Undo brings the old game back (dispatch keeps it in history).
      const fresh: GameState = { ...emptyState(), gameId: action.gameId };
      return addLog(fresh, logEntry(null, 'Host: Game Reset'));
    }

    case 'startGame': {
      if (state.phase !== 'lobby') return state;
      // The Star starts on a random spot
      const starSpot = ([1, 2, 3, 4] as const)[Math.floor(rng() * 4)];
      state = { ...state, phase: 'playing', turnOrder: action.turnOrder, turnIndex: 0, starSpot };
      return addLog(state, logEntry(null, `The Game Begins! Star at Spot ${starSpot}`));
    }

    case 'enterSpace':
      return handleEnterSpace(state, action.playerId, action.spaceId, rng);

    case 'answerPending':
      return handleAnswerPending(state, action.playerId, action.answer as { type: string; [k: string]: unknown }, rng);

    case 'useItem':
      return handleUseItem(state, action.playerId, action.itemId, action.targetId, rng);

    case 'hostAdjust': {
      const p = state.players[action.playerId];
      if (!p) return state;
      let updated = { ...p };
      if (action.coinDelta !== undefined) updated = { ...updated, coins: clampCoins(p.coins + action.coinDelta) };
      if (action.starDelta !== undefined) updated = { ...updated, stars: Math.max(0, p.stars + action.starDelta) };
      state = setPlayer(state, updated);
      state = addLog(state, logEntry(action.playerId, `Host Adjustment: ${signed(action.coinDelta ?? 0)} Coins, ${signed(action.starDelta ?? 0)} Stars`, action.coinDelta, action.starDelta));
      return state;
    }

    case 'moveStar':
      if (action.newSpot === state.starSpot) return state;
      return addLog({ ...state, starSpot: action.newSpot }, logEntry(null, `Host: Star Moved to Spot ${action.newSpot}`));

    case 'payMinigame': {
      const before = state;
      state = handlePayMinigame(state, action);
      // Minigame Star: count what each player was paid
      for (const p of Object.values(state.players)) {
        const won = p.coins - (before.players[p.id]?.coins ?? p.coins);
        if (won > 0) state = bumpStats(state, p.id, s => ({ ...s, minigameCoins: s.minigameCoins + won }));
      }
      return state;
    }

    case 'revealBonusStar': {
      if (state.phase !== 'finished') return state;
      const shown = state.bonusAwards ?? [];
      const def = bonusStarsInPlay(state)[shown.length];
      if (!def) return state;
      const { winners, score } = bonusWinners(state, def.id);
      for (const pid of winners) {
        const p = state.players[pid];
        state = setPlayer(state, { ...p, stars: p.stars + 1 });
      }
      state = { ...state, bonusAwards: [...shown, { id: def.id, winners, score, at: Date.now() }] };
      const names = winners.map(pid => state.players[pid].realName).join(', ');
      return addLog(state, {
        ...logEntry(null, winners.length
          ? `${def.name} (${def.description.toLowerCase()}): ${names} (${score} ${def.unit})`
          : `${def.name}: Nobody Qualified`),
        bonusStar: def.name,
      });
    }

    case 'revealWinner': {
      // After every bonus Star: the final ranking (Stars, then coins; ties all win)
      if (state.phase !== 'finished' || state.winnerRevealedAt) return state;
      if ((state.bonusAwards ?? []).length < bonusStarsInPlay(state).length) return state;
      const names = finalWinners(state).map(p => p.realName).join(' & ');
      return addLog({ ...state, winnerRevealedAt: Date.now() }, { ...logEntry(null, `And the Winner Is… ${names}!`), winner: true });
    }

    case 'drawMinigame': {
      // One random game per round, never one that was already drawn.
      if (state.phase !== 'minigame' || state.minigameId) return state;
      const played = state.playedMinigames ?? [];
      const pool = MINIGAMES.filter(g => !played.includes(g.id));
      if (pool.length === 0) return state;
      const game = pool[Math.floor(rng() * pool.length)];
      state = { ...state, minigameId: game.id, playedMinigames: [...played, game.id], minigameLetters: [], minigameTeams: undefined };
      state = addLog(state, logEntry(null, `Minigame, Round ${state.round}: ${game.name}`));
      return withTeams(state, rng);
    }

    case 'redrawMinigame': {
      // Another game instead of the drawn one (before paying out); the drawn one goes back in the pool.
      if (state.phase !== 'minigame' || !state.minigameId || state.minigameResult) return state;
      const current = state.minigameId;
      const played = (state.playedMinigames ?? []).filter(id => id !== current);
      const pool = MINIGAMES.filter(g => !played.includes(g.id) && g.id !== current);
      if (pool.length === 0) return state;
      const game = pool[Math.floor(rng() * pool.length)];
      state = { ...state, minigameId: game.id, playedMinigames: [...played, game.id], minigameLetters: [], minigameTeams: undefined };
      state = addLog(state, logEntry(null, `Minigame, Round ${state.round} (Redrawn): ${game.name}`));
      return withTeams(state, rng);
    }

    case 'dismissAnnouncement':
      return state.announcement ? { ...state, announcement: undefined } : state;

    case 'drawTeams':
      if (state.phase !== 'minigame' || !state.minigameId || !MINIGAME_TEAMS[state.minigameId]) return state;
      return withTeams(state, rng);

    case 'drawLetter': {
      // Letter games: a random starting letter per round, never one already drawn.
      const spec = state.phase === 'minigame' && state.minigameId ? MINIGAME_LETTERS[state.minigameId] : undefined;
      const drawn = state.minigameLetters ?? [];
      if (!spec || drawn.length >= spec.rounds) return state;
      const pool = [...LETTERS].filter(l => !drawn.includes(l));
      const letter = pool[Math.floor(rng() * pool.length)];
      state = { ...state, minigameLetters: [...drawn, letter] };
      return addLog(state, logEntry(null, `Letter, Round ${drawn.length + 1} of ${spec.rounds}: ${letter}`));
    }

    case 'quizGuess': {
      // Every player still in the game may guess, once the quote or photo shows, until the time is up
      const step = state.pendingQueue[0];
      if (!step || step.type !== 'vsBattle' || !step.quiz || step.quiz.answer) return state;
      if (!isActive(state, action.playerId)) return state;
      if (step.quiz.guesses?.[action.playerId]) return state; // locked once picked
      if (!(GUESTS as readonly string[]).includes(action.guess)) return state;
      const now = Date.now();
      const deadline = quizDeadline(step.quiz);
      if (!step.quiz.startedAt || now < step.quiz.startedAt - 1000) return state; // not shown yet (both Ready, then the countdown)
      if (deadline && now > deadline + 2000) return state;                       // time is up (a little slack for the network)
      const quiz: QuizShown = {
        ...step.quiz,
        guesses: { ...step.quiz.guesses, [action.playerId]: action.guess },
        guessAt: { ...step.quiz.guessAt, [action.playerId]: now },
      };
      state = { ...state, pendingQueue: [{ ...step, quiz }, ...state.pendingQueue.slice(1)] };
      return addLog(state, logEntry(action.playerId, `${state.players[action.playerId].realName} locked in a guess`));
    }

    case 'quizReady': {
      const step = state.pendingQueue[0];
      if (!step || step.type !== 'vsBattle' || !step.quiz || step.quiz.startedAt || step.quiz.answer) return state;
      if (action.playerId !== step.attackerId && action.playerId !== step.defenderId) return state;
      const ready = [...new Set([...(step.quiz.ready ?? []), action.playerId])];
      if (ready.length === (step.quiz.ready ?? []).length) return state;
      const both = ready.includes(step.attackerId) && ready.includes(step.defenderId);
      const quiz: QuizShown = { ...step.quiz, ready, ...(both ? { startedAt: Date.now() + CONFIG.quizCountdownSeconds * 1000 } : {}) };
      state = { ...state, pendingQueue: [{ ...step, quiz }, ...state.pendingQueue.slice(1)] };
      return addLog(state, logEntry(action.playerId, both ? `${state.players[action.playerId].realName} is ready: ${CONFIG.quizCountdownSeconds}, 2, 1…` : `${state.players[action.playerId].realName} is ready`));
    }

    case 'quizTimeUp':
    case 'revealQuizAnswer': {
      const step = state.pendingQueue[0];
      if (!step || step.type !== 'vsBattle' || !step.quiz || step.quiz.answer || !action.answer) return state;
      if (action.type === 'quizTimeUp') {
        // Only once the time is really up (or everyone has guessed)
        const deadline = quizDeadline(step.quiz);
        if (!isActive(state, action.playerId) || !deadline) return state;
        if (Date.now() < deadline && !allGuessed(state, step.quiz)) return state;
      }
      const quiz: QuizShown = { ...step.quiz, answer: action.answer };
      state = { ...state, pendingQueue: [{ ...step, quiz }, ...state.pendingQueue.slice(1)] };
      const guessers = state.turnOrder.filter(id => quiz.guesses?.[id]);
      const right = guessers.filter(id => quiz.guesses![id] === action.answer).map(id => state.players[id].realName);
      state = addLog(state, logEntry(null, `${step.quiz.kind === 'photo' ? 'The Photo Shows' : 'The Quote Is About'} ${action.answer}! ${right.length ? `Right: ${right.join(', ')}` : 'Nobody Guessed Right'} (${right.length} of ${guessers.length})`));
      return state;
    }

    case 'fixMySpace': {
      // After their turn, until the player before them starts their next turn: the token only moves, nothing else happens
      if (fixSpaceProblem(state, action.playerId, action.spaceId)) return state;
      const p = state.players[action.playerId];
      state = setPlayer(state, { ...p, space: action.spaceId });
      return addLog(state, logEntry(action.playerId, `Space Fixed: ${p.space ?? 'Start'} → ${action.spaceId} (Nothing Else Changes)`));
    }

    case 'undoMyTurn':
      return state; // handled at store level

    case 'resolveVsBattle': {
      // The host's "Pay out". Quiz battles: after the reveal, and the guesses decide (quizWinner).
      const step = state.pendingQueue[0];
      if (!step || step.type !== 'vsBattle') return state;
      if (step.quiz) {
        if (!step.quiz.answer) return state; // reveal the answer first
        return finishVsBattle(state, step, quizWinner(step), rng);
      }
      if (action.winnerId !== null && action.winnerId !== step.attackerId && action.winnerId !== step.defenderId) return state;
      return finishVsBattle(state, step, action.winnerId, rng);
    }

    case 'nextRound': {
      if (state.phase !== 'minigame') return state;
      const nextRound = state.round + 1;
      if (nextRound > CONFIG.rounds) {
        // Draw which bonus Stars are given out (secret until now), in the order they are revealed
        const pool: BonusStarId[] = BONUS_STARS.map(b => b.id);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        state = { ...state, phase: 'finished', bonusStarIds: pool.slice(0, BONUS_STARS_DRAWN) };
        return addLog(state, logEntry(null, `Game Over! Time for ${BONUS_STARS_DRAWN} Bonus Stars`));
      }
      state = { ...state, round: nextRound, phase: 'playing', turnIndex: 0, minigameId: null, minigameLetters: [], minigameTeams: undefined, minigameResult: undefined, announcement: undefined };
      // Rules that start this round are announced on every screen
      const starting = RULE_CHANGES.filter(r => r.fromRound === nextRound);
      if (starting.length === 0) return state;
      state = { ...state, announcement: { round: nextRound, ids: starting.map(r => r.id) } };
      return addLog(state, logEntry(null, `New from Round ${nextRound}: ${starting.map(r => r.title).join(' · ')}`));
    }

    case 'skipTurn': {
      if (state.phase !== 'playing') return state;
      if (state.pendingQueue.length > 0) return state;
      state = addLog(state, logEntry(currentPlayerId(state), 'Turn Skipped'));
      return advanceTurn(state);
    }

    case 'undo':
      return state; // handled at store level

    default: {
      const _: never = action;
      return state;
    }
  }
}

// ─── Public dispatch ──────────────────────────────────────────────────────────

/**
 * The only public entry point. Handles idempotency and undo history.
 * rng defaults to Math.random; pass a seeded function in tests.
 */
// ─── Change popups ────────────────────────────────────────────────────────────

/** Items in `a` that are not in `b`, counting duplicates. */
function itemsMissing(a: ItemId[], b: ItemId[]): ItemId[] {
  const rest = [...b];
  return a.filter(i => {
    const k = rest.indexOf(i);
    if (k === -1) return true;
    rest.splice(k, 1);
    return false;
  });
}

/**
 * Compare every player before and after one action and add a PlayerChange for
 * each player whose coins, Stars or items changed. An action that went through
 * several steps (a shop purchase, then the space's event) gives one change per
 * step, so each pops up on its own, in order.
 */
function recordChanges(prev: GameState, next: GameState, action: Action): PlayerChange[] {
  const points = [
    { players: prev.players, logLength: prev.log.length, starSpot: prev.starSpot },
    ...(next.marks ?? []),
    { players: next.players, logLength: next.log.length, starSpot: next.starSpot },
  ];
  let changes = next.changes ?? [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    // The log is newest first: this step's lines sit between the two lengths
    const end = next.log.length - a.logLength;
    const start = next.log.length - b.logLength;
    const stepLog = next.log.slice(Math.max(0, start), Math.max(0, end)).reverse();
    const id = points.length > 2 ? `${action.id}:${i}` : action.id;
    // Newest first, so an earlier step pops up before a later one
    changes = [...stepChanges(a.players, b.players, stepLog, action, id), ...changes];
    // The Star moved in this step: every player gets a popup, after their own change
    if (a.starSpot !== b.starSpot && action.type !== 'startGame') changes = [...starMoved(a.players, b.players, b.starSpot, stepLog, id), ...changes];
  }
  return changes.slice(0, CONFIG.changesKept);
}

/** Changes addressed to nobody: phones skip them (they only show their own), the TV shows them. */
export const TV_ONLY = '';

/** One "The Star moved" change per player, plus one for the TV (always, even if no phone gets one). */
function starMoved(
  prevPlayers: Record<string, Player>,
  nextPlayers: Record<string, Player>,
  to: 1 | 2 | 3 | 4,
  stepLog: GameState['log'],
  actionId: string,
): PlayerChange[] {
  const buyer = Object.values(nextPlayers).find(p => p.stars > (prevPlayers[p.id]?.stars ?? p.stars));
  const reason = buyer ? `${buyer.realName} bought the Star`
    : stepLog.some(e => e.event === eventName('starShuffle')) ? eventName('starShuffle')
    : 'The host moved the Star';
  // Star Shuffle: the lander's "Your event" popup already says where the Star went
  const lander = stepLog.find(e => e.event === eventName('starShuffle'))?.playerId;
  const change = (playerId: string, key: string): PlayerChange => ({
    id: `${actionId}:star:${key}`,
    timestamp: Date.now(),
    playerId,
    coins: 0, stars: 0, itemsGained: [], itemsLost: [],
    reason,
    starMovedTo: to,
  });
  return [
    ...Object.values(nextPlayers).filter(p => p.id !== lander).map(p => change(p.id, p.id)),
    change(TV_ONLY, 'tv'),
  ];
}

function stepChanges(
  prevPlayers: Record<string, Player>,
  nextPlayers: Record<string, Player>,
  newLog: GameState['log'],
  action: Action,
  actionId: string,
): PlayerChange[] {
  const found: PlayerChange[] = [];

  for (const p of Object.values(nextPlayers)) {
    const before = prevPlayers[p.id];
    if (!before) continue; // just joined
    const coins = p.coins - before.coins;
    const stars = p.stars - before.stars;
    const itemsGained = itemsMissing(p.items, before.items);
    const itemsLost = itemsMissing(before.items, p.items);
    // Moved by something other than entering your own space (Warp Card, Haunted Mirror)
    const ownMove = action.type === 'enterSpace' && action.playerId === p.id;
    // Moved by someone else, or moved again after landing (Haunted Mirror on your own Event space)
    const movedAfterLanding = ownMove && action.type === 'enterSpace' && p.space !== action.spaceId;
    const movedTo = (!ownMove || movedAfterLanding) && p.space !== before.space && p.space !== null ? p.space : undefined;
    const reversed = !!p.reversed && !before.reversed;
    const event = newLog.find(e => e.playerId === p.id && e.event)?.event;
    const bonusStar = newLog.find(e => e.bonusStar)?.bonusStar;
    const bowserSpin = newLog.some(e => e.bowser);
    const blocked = newLog.find(e => e.blocked && (e.blocked.attackerId === p.id || e.blocked.targetId === p.id))?.blocked;
    // Bowser: everyone it is about hears about it, even when nothing changed (0 coins to halve, a Revolution that evens out…)
    const bowserHit = newLog.find(e => e.bowserHit && (e.playerId === p.id || (e.playerId === null && !p.left)))?.bowserHit;
    if (!coins && !stars && !itemsGained.length && !itemsLost.length && movedTo === undefined && !reversed && !event && !bowserHit) continue;

    const mine = newLog.filter(e => e.playerId === p.id && e.landed === undefined);
    const general = newLog.filter(e => e.playerId === null);
    const lines = (mine.length ? mine : general.length ? general : newLog).map(e => e.notes?.[p.id] ?? e.description);
    found.push({
      id: `${actionId}:${p.id}`,
      timestamp: Date.now(),
      playerId: p.id,
      coins, stars, itemsGained, itemsLost,
      reason: lines.join(' · '),
      ...(movedTo !== undefined ? { movedTo } : {}),
      ...(reversed ? { reversed } : {}),
      ...(event ? { event } : {}),
      ...(bonusStar && stars > 0 ? { bonusStar } : {}),
      ...(mine.some(e => e.lucky) ? { lucky: true } : {}),
      ...(bowserSpin ? { bowserSpin } : {}),
      ...(blocked ? { blocked } : {}),
      ...(bowserHit ? { bowserHit } : {}),
    });
  }
  return found;
}

export function dispatch(store: GameStore, action: Action, rng = Math.random): GameStore {
  // Undo does not need idempotency — each undo ID is a unique action
  if (action.type === 'undo') {
    if (store.history.length === 0) return store;
    // Undo snapshots don't carry the popups (that keeps the saved game small):
    // keep today's popups, minus the ones from the action being undone.
    const undone = store.current.processedActionIds[store.current.processedActionIds.length - 1];
    const changes = (store.current.changes ?? []).filter(c => !undone || !(c.id === undone || c.id.startsWith(`${undone}:`)));
    return {
      current: { ...store.history[0], changes },
      history: store.history.slice(1),
    };
  }

  // Idempotency: ignore already-processed actions
  if (store.current.processedActionIds.includes(action.id)) {
    return store;
  }

  if (action.type === 'undoMyTurn') {
    // Back to before this player's turn began. The undo itself can be undone by the host.
    if (undoTurnProblem(store, action.playerId)) return store;
    const t = store.current.turnStart!;
    const steps = store.current.processedActionIds.length - t.actionCount;
    const undone = new Set(store.current.processedActionIds.slice(t.actionCount));
    const restored = store.history[steps - 1];
    const changes = (store.current.changes ?? []).filter(c => !undone.has(c.id.split(':')[0]));
    const name = store.current.players[action.playerId]?.realName;
    const current: GameState = {
      ...addLog({ ...restored, turnStart: undefined }, logEntry(action.playerId, `Turn Undone: ${name} goes again`)),
      processedActionIds: [...restored.processedActionIds, action.id],
      changes,
    };
    return { current, history: [withoutChanges(store.current), ...store.history].slice(0, CONFIG.undoLimit) };
  }

  let newState = applyAction(store.current, action, rng);
  // The current player's first action of their turn: remember where it began (undoMyTurn, fixMySpace)
  if (newState !== store.current && (action.type === 'enterSpace' || action.type === 'useItem')) {
    const prev = store.current;
    const t = prev.turnStart;
    const sameTurn = t && t.playerId === action.playerId && t.round === prev.round && t.turnIndex === prev.turnIndex;
    if (!sameTurn && currentPlayerId(prev) === action.playerId) {
      const seq = (prev.turnSeq ?? 0) + 1;
      newState = {
        ...newState,
        turnStart: { playerId: action.playerId, actionCount: prev.processedActionIds.length, round: prev.round, turnIndex: prev.turnIndex },
        turnSeq: seq,
        lastTurnSeq: { ...(prev.lastTurnSeq ?? {}), [action.playerId]: seq },
      };
    }
  }

  // An action the reducer ignored changes nothing, so it adds no undo step.
  if (newState === store.current) return store;

  // Record the action ID and what it changed for each player; step marks are not saved
  const changes = action.type === 'resetGame' ? [] : recordChanges(store.current, newState, action);
  const { marks: _marks, ...saved } = newState;
  const stateWithId: GameState = {
    ...trackMaxCoins(saved),
    processedActionIds: [...newState.processedActionIds, action.id],
    changes,
  };

  return {
    current: stateWithId,
    history: [withoutChanges(store.current), ...store.history].slice(0, CONFIG.undoLimit),
  };
}

function withoutChanges(state: GameState): GameState {
  const { changes: _changes, ...rest } = state;
  return rest;
}
