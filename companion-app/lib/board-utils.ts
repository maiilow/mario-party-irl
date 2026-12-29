import { getSpace as boardSpace, isBoardPosition, previousSpaces, stepsBetween, type Space } from './board';
import type { SpaceType } from './game.types';
import { BOWSER_WHEEL, CONFIG, LANDING_COINS_SPACES } from './game.config';

export { positionName, previousSpaces, stepsBetween } from './board';

/** A space the player can be on, or undefined (also for start and unknown ids). */
export function getSpace(id: number): Space | undefined {
  return isBoardPosition(id) ? boardSpace(id) : undefined;
}

/**
 * Follow the board from `fromId` for `steps` steps, returning each one.
 * At a fork, take the way with fewer steps to `towardsId` (the active Star spot);
 * if both are equal, the first way in board.json.
 */
export function getPath(fromId: number, steps: number, towardsId?: number): Space[] {
  const path: Space[] = [];
  let cur = boardSpace(fromId);
  for (let i = 0; i < steps; i++) {
    if (!cur.next.length) break;
    let nextId = cur.next[0];
    if (cur.next.length > 1 && towardsId !== undefined && cur.id !== towardsId) {
      nextId = cur.next.reduce((best, n) =>
        stepsBetween(n, towardsId) < stepsBetween(best, towardsId) ? n : best);
    }
    cur = boardSpace(nextId);
    path.push(cur);
  }
  return path;
}

/** Going backwards (Reverse Mushroom): the spaces behind `fromId`, taking the first way back at a merge. */
export function getPathBack(fromId: number, steps: number): Space[] {
  const path: Space[] = [];
  let id = fromId;
  for (let i = 0; i < steps; i++) {
    const back = previousSpaces(id);
    if (!back.length) break;
    id = back[0];
    path.push(boardSpace(id));
  }
  return path;
}

export const SPACE_COLOR: Record<SpaceType, string> = {
  coins:     '#4a7fd4',
  loseCoins: '#e05252',
  event:     '#4ca85c',
  lucky:     '#d4a93e',
  gift:      '#4ca85c',
  vs:        '#c94dab',
  shop:      '#c47b3a',
  bowser:    '#9b4de0',
};

export const SPACE_LABEL: Record<SpaceType, string> = {
  coins:     'Coins',
  loseCoins: 'Lose Coins',
  event:     'Event',
  lucky:     'Lucky',
  gift:      'Gift',
  vs:        'VS Battle',
  shop:      'Shop',
  bowser:    'Bowser',
};

/** How a space reads in the history: "Landed on Space 5 (Lucky Space)". */
export const SPACE_LOG_NAME: Record<SpaceType, string> = {
  coins:     'Blue Space',
  loseCoins: 'Red Space',
  event:     'Event Space',
  lucky:     'Lucky Space',
  gift:      'Gift Space',
  vs:        'VS Space',
  shop:      'Shop',
  bowser:    'Bowser Space',
};

export const SPACE_DESC: Record<SpaceType, string> = {
  coins:     `Gain ${CONFIG.coinsGain} coins.`,
  loseCoins: `Lose ${CONFIG.coinsLoss} coins.`,
  event:     'Draw an event card.',
  lucky:     'Spin the lucky wheel — coins or an item.',
  gift:      'Receive a random item.',
  vs:        'Challenge another player in a 1v1.',
  shop:      'Spend coins on items.',
  bowser:    `Rounds 1–${CONFIG.bowserSleepRounds}: Bowser sleeps, −${CONFIG.bowserSleepCost} coins. From round ${CONFIG.bowserSleepRounds + 1}: spin the Bowser wheel.`,
};

/** What a space does in this round (Bowser sleeps until round bowserSleepRounds, then the wheel spins). */
export function spaceDesc(type: SpaceType, round: number): string {
  if (type === 'shop' && CONFIG.shopsClosedLastRound && round >= CONFIG.rounds) return `Closed in the last round. +${CONFIG.landingCoins} coins.`;
  if ((LANDING_COINS_SPACES as readonly string[]).includes(type)) return `${SPACE_DESC[type]} Then +${CONFIG.landingCoins} coins.`;
  if (type !== 'bowser') return SPACE_DESC[type];
  return round <= CONFIG.bowserSleepRounds
    ? `Bowser is asleep: lose ${CONFIG.bowserSleepCost} coins.`
    : `Bowser is awake: the Bowser wheel spins. ${BOWSER_WHEEL.map(e => e.name).join(', ')}.`;
}
