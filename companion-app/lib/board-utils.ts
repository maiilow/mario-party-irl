import { getSpace as boardSpace, isBoardPosition, type Space } from './board';
import type { SpaceType } from './game.types';

export { positionName, starSpotOf, starNodeId } from './board';

/** A space or Star spot the player can be on, or undefined (also for start and unknown ids). */
export function getSpace(id: number): Space | undefined {
  return isBoardPosition(id) ? boardSpace(id) : undefined;
}

/** Follow the first branch from `fromId` for `steps` steps (Star spots count), returning each one. */
export function getPath(fromId: number, steps: number): Space[] {
  const path: Space[] = [];
  let cur = boardSpace(fromId);
  for (let i = 0; i < steps; i++) {
    if (!cur.next.length) break;
    cur = boardSpace(cur.next[0]);
    path.push(cur);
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
  star:      '#d4a93e',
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
  star:      'Star spot',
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
  star:      'Buy the Star if it is here.',
};
