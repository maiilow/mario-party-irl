import board from './board.json';
import type { SpaceType } from './game.types';

type Space = { id: number; type: SpaceType; next: number[] };
const SPACES: Space[] = board.spaces as Space[];
const SPACE_MAP = new Map(SPACES.map(s => [s.id, s]));

export const STAR_SPOTS = board.starSpots as { spot: number; afterSpace: number; beforeSpace: number }[];

export function getSpace(id: number): Space | undefined {
  return SPACE_MAP.get(id);
}

/** Follow the first branch from `fromId` for `steps` spaces, returning each space. */
export function getPath(fromId: number, steps: number): Space[] {
  const path: Space[] = [];
  let cur = SPACE_MAP.get(fromId);
  for (let i = 0; i < steps; i++) {
    if (!cur || !cur.next.length) break;
    cur = SPACE_MAP.get(cur.next[0]);
    if (cur) path.push(cur);
  }
  return path;
}

/**
 * Returns whether a star spot falls between `a` and `b` (i.e. afterSpace === a and beforeSpace === b).
 * Used to insert a star marker in the path strip.
 */
export function starBetween(a: number, b: number): number | null {
  const spot = STAR_SPOTS.find(s => s.afterSpace === a && s.beforeSpace === b);
  return spot ? spot.spot : null;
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
  bowser:    'Count Down',
};

export const SPACE_DESC: Record<SpaceType, string> = {
  coins:     `Gain ${3} coins.`,
  loseCoins: `Lose ${3} coins.`,
  event:     'Draw an event card.',
  lucky:     'Spin the lucky wheel — coins or an item.',
  gift:      'Receive a random item.',
  vs:        'Challenge another player in a 1v1.',
  shop:      'Spend coins on items.',
  bowser:    'Trigger the Count Down wheel.',
};
