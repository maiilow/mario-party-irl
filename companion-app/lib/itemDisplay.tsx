// How items look on screen: an icon each, and the effect text with "up to" in bold
// (so "Steal up to 15 coins" isn't read as "steal 15 coins").
import type { ItemId } from './game.types';
import { ITEMS } from './game.config';

export const ITEM_ICON: Record<ItemId, string> = {
  mushroom:       '🍄',
  superShield:    '🛡️',
  goldenMushroom: '✨',
  shell:          '🐚',
  customDice:     '🎲',
  warpCard:       '🃏',
  booBell:        '👻',
};

export function ItemEffect({ itemId }: { itemId: ItemId }) {
  const parts = ITEMS[itemId].effect.split(/(up to)/);
  return <>{parts.map((p, i) => (p === 'up to' ? <strong key={i} className="font-black">{p}</strong> : p))}</>;
}
