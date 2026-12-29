// How items look on screen: an icon each, and the effect text with "up to" in bold
// (so "Steal up to 15 coins" isn't read as "steal 15 coins").
import type { ItemId } from './game.types';
import { ITEMS } from './game.config';

// Drawn icons, sized like an emoji (1em) so they scale with the text around them.
const iconStyle = { width: '1em', height: '1em', display: 'inline-block', verticalAlign: '-0.125em' } as const;

/** A turtle shell (side view): green dome with plates and a cream rim. */
function TurtleShell() {
  return (
    <svg viewBox="0 0 24 24" style={iconStyle} aria-label="Turtle shell" role="img">
      <path d="M2.5 16.5 C2.5 8 6.5 4 12 4 C17.5 4 21.5 8 21.5 16.5 Z" fill="#3f9a50" />
      <path d="M9 6.2 L15 6.2 L16.6 10.6 L12 13.6 L7.4 10.6 Z" fill="#5cbc6b" stroke="#2a6e37" strokeWidth="1" strokeLinejoin="round" />
      <path d="M7.4 10.6 L3.6 13 M16.6 10.6 L20.4 13 M12 13.6 L12 16.5 M9 6.2 L7 5.6 M15 6.2 L17 5.6"
        stroke="#2a6e37" strokeWidth="1" strokeLinecap="round" />
      <rect x="1.5" y="16" width="21" height="3.6" rx="1.8" fill="#f3e9c6" stroke="#cdbf8f" strokeWidth="0.6" />
    </svg>
  );
}

/** Two curved arrows swapping places. */
function SwapArrows() {
  const half = (
    <>
      <path d="M12 13 C17.5 13 18.5 4.8 12 4.6 C9.3 4.5 7.2 6 6 8" fill="none" stroke="#2f95ee" strokeWidth="2.6" />
      <path d="M8.3 9.2 L3.7 6.8 L4.65 10.9 Z" fill="#2f95ee" stroke="#2f95ee" strokeWidth="1" strokeLinejoin="round" />
    </>
  );
  return (
    <svg viewBox="0 0 24 24" style={iconStyle} aria-label="Swap" role="img">
      {half}
      <g transform="rotate(180 12 12)">{half}</g>
    </svg>
  );
}

/** A green mushroom (the Reverse Mushroom). */
function GreenMushroom() {
  return (
    <svg viewBox="0 0 24 24" style={iconStyle} aria-label="Green mushroom" role="img">
      <rect x="7.5" y="12.5" width="9" height="9" rx="3" fill="#f3e9c6" stroke="#cdbf8f" strokeWidth="0.6" />
      <path d="M2.5 12.2 C2.5 6.2 6.8 2.8 12 2.8 C17.2 2.8 21.5 6.2 21.5 12.2 Q21.5 14 19.7 14 L4.3 14 Q2.5 14 2.5 12.2 Z" fill="#3f9a50" />
      <circle cx="12" cy="7" r="2.4" fill="#ffffff" />
      <circle cx="6.3" cy="10.3" r="1.7" fill="#ffffff" />
      <circle cx="17.7" cy="10.3" r="1.7" fill="#ffffff" />
    </svg>
  );
}

/** A golden mushroom with a little crown (the Golden Mushroom). */
function GoldenMushroom() {
  return (
    <svg viewBox="0 0 24 24" style={iconStyle} aria-label="Golden mushroom" role="img">
      <rect x="8" y="14.5" width="8" height="8" rx="2.8" fill="#f3e9c6" stroke="#cdbf8f" strokeWidth="0.6" />
      <path d="M3 14 C3 9.2 7 6.6 12 6.6 C17 6.6 21 9.2 21 14 Q21 15.8 19.3 15.8 L4.7 15.8 Q3 15.8 3 14 Z"
        fill="#f2c230" stroke="#c48a12" strokeWidth="0.8" />
      <circle cx="12" cy="10.4" r="1.9" fill="#fff6d0" />
      <circle cx="6.6" cy="12.6" r="1.4" fill="#fff6d0" />
      <circle cx="17.4" cy="12.6" r="1.4" fill="#fff6d0" />
      <path d="M8.2 6.4 L7.6 1.8 L10 3.9 L12 1 L14 3.9 L16.4 1.8 L15.8 6.4 Z"
        fill="#ffd84a" stroke="#c48a12" strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="12" cy="4.8" r="0.8" fill="#e5484d" />
    </svg>
  );
}

export const ITEM_ICON: Record<ItemId, React.ReactNode> = {
  mushroom:       '🍄',
  superShield:    '🛡️',
  goldenMushroom: <GoldenMushroom />,
  shell:          <TurtleShell />,
  customDice:     '🎲',
  warpCard:       <SwapArrows />,
  booBell:        '🔔',
  reverseMushroom: <GreenMushroom />,
};

export function ItemEffect({ itemId }: { itemId: ItemId }) {
  const parts = ITEMS[itemId].effect.split(/(up to)/);
  return <>{parts.map((p, i) => (p === 'up to' ? <strong key={i} className="font-black">{p}</strong> : p))}</>;
}

// How to use an item, beyond its effect (the item sheet, the shop, All items).
export const ITEM_HOW: Partial<Record<ItemId, string>> = {
  mushroom: 'Use it any time on your turn, also after rolling. Then move and enter your new space.',
  goldenMushroom: 'Throw the dice twice and add both numbers. Move that far, then enter your new space. Use it any time on your turn.',
  customDice: 'Don’t roll: pick a number from 1 to 10, move that far, then enter your new space.',
  reverseMushroom: 'Pick a player, or yourself. On their next roll they move backwards. At a fork they may turn and go forward down another path instead.',
};
