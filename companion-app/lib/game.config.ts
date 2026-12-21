import type { ItemId } from './game.types';

export const CONFIG = {
  rounds: 8,
  startCoins: 15,
  starPrice: 20,
  coinsGain: 3,
  coinsLoss: 3,
  itemLimit: 3,
  undoLimit: 30,
  maxRoll: 10,
  mushRoll: 3,         // extra spaces from Mushroom
  goldenRoll: 6,       // extra spaces from Golden Mushroom
  vsStakeMultiplier: 2,
  deathrollStart: 100,
  bowserSleepRounds: 4,
  bowserSleepCost: 5,
  bowserChallengePayout: 10,
  booBargainCoinCost: 5,
  booBargainCoinMax: 10,
  booBargainStarCost: 35,
  yoshiEggCoins: 5,
  shellCost: 5,
  booBellMax: 8,
  starGrabFallback: 20, // coins lost if no star for Star Grab
} as const;

export const CHARACTERS = [
  { id: 'mario',       name: 'Mario',        color: '#E63946' },
  { id: 'luigi',       name: 'Luigi',         color: '#2E9E4F' },
  { id: 'peach',       name: 'Peach',         color: '#F48FB1' },
  { id: 'daisy',       name: 'Daisy',         color: '#F4A261' },
  { id: 'rosalina',    name: 'Rosalina',      color: '#A8D8EA' },
  { id: 'yoshi',       name: 'Yoshi',         color: '#90D26D' },
  { id: 'toad',        name: 'Toad',          color: '#FAFAFA' },
  { id: 'wario',       name: 'Wario',         color: '#F4D03F' },
  { id: 'waluigi',     name: 'Waluigi',       color: '#9B59B6' },
  { id: 'donkeykong',  name: 'Donkey Kong',   color: '#8B6914' },
  { id: 'boo',         name: 'Boo',           color: '#E8E8E8' },
] as const;

export type CharacterId = typeof CHARACTERS[number]['id'];

interface ItemDef {
  name: string;
  price: number;
  effect: string;
  shops: readonly number[];
  giftWeight: number;
}

// §4: Shop 1 = Mushroom, Super Shield, Custom Dice
//     Shop 2 = Shell, Boo Bell, Warp Card
//     Shop 3 = all items
export const ITEMS: Record<ItemId, ItemDef> = {
  mushroom:       { name: 'Mushroom',        price: 3, effect: 'Move 3 extra spaces this turn',                     shops: [1, 3],       giftWeight: 6 },
  superShield:    { name: 'Super Shield',    price: 4, effect: 'Cancel one Shell, Boo Bell or Warp Card used on you', shops: [1, 3],      giftWeight: 4 },
  goldenMushroom: { name: 'Golden Mushroom', price: 5, effect: 'Move 6 extra spaces this turn',                     shops: [3],          giftWeight: 3 },
  shell:          { name: 'Shell',           price: 5, effect: 'Target player loses 5 coins',                       shops: [2, 3],       giftWeight: 5 },
  customDice:     { name: 'Custom Dice',     price: 6, effect: 'Choose your roll from 1–10',                        shops: [1, 3],       giftWeight: 3 },
  warpCard:       { name: 'Warp Card',       price: 6, effect: 'Swap board positions with a player',                shops: [2, 3],       giftWeight: 3 },
  booBell:        { name: 'Boo Bell',        price: 8, effect: 'Steal up to 8 coins from a player',                 shops: [2, 3],       giftWeight: 2 },
};

export const ALL_ITEM_IDS: ItemId[] = Object.keys(ITEMS) as ItemId[];

export const EVENTS = [
  {
    id: 'yoshisEgg'    as const,
    name: "Yoshi's Egg",
    description: 'Crack the egg: +5 coins (50%), random item (30%) or nothing (20%)',
    kind: 'auto'       as const,
  },
  {
    id: 'boosBargain'  as const,
    name: "Boo's Bargain",
    description: 'Pay 5 coins to steal up to 10 coins, or 35 coins to steal a Star',
    kind: 'choice'     as const,
  },
  {
    id: 'hauntedMirror' as const,
    name: 'Haunted Mirror',
    description: 'Swap board positions with a randomly chosen player',
    kind: 'auto'       as const,
  },
  {
    id: 'starShuffle'  as const,
    name: 'Star Shuffle',
    description: 'The active Star moves to a random other spot',
    kind: 'auto'       as const,
  },
  {
    id: 'shootingStar' as const,
    name: 'Shooting Star',
    description: 'Every other player gives you 1 coin',
    kind: 'auto'       as const,
  },
];

export type EventId = typeof EVENTS[number]['id'];

// Yoshi's Egg: 5/10 coins, 3/10 item, 2/10 nothing
export const YOSHI_EGG_OUTCOMES = [
  { type: 'coins'   as const, weight: 5 },
  { type: 'item'    as const, weight: 3 },
  { type: 'nothing' as const, weight: 2 },
] as const;

// Lucky space: +5 (4/10), +10 (3/10), item (3/10)
export const LUCKY_OUTCOMES = [
  { type: 'coins' as const, amount: 5,  weight: 4 },
  { type: 'coins' as const, amount: 10, weight: 3 },
  { type: 'item'  as const, amount: 0,  weight: 3 },
] as const;

export const BOWSER_WHEEL = [
  { id: 'bowsersToll'      as const, name: "Bowser's Toll",     description: 'Lose half your coins (rounded down)', weight: 2 },
  { id: 'starGrab'         as const, name: 'Star Grab',         description: 'Lose 1 Star; if no Star, lose 20 coins', weight: 1 },
  { id: 'bowserTax'        as const, name: 'Bowser Tax',        description: 'Every player loses 5 coins', weight: 2 },
  { id: 'bowserRevolution' as const, name: 'Bowser Revolution', description: 'All coins pooled and split equally (remainders to bank)', weight: 1 },
  { id: 'bowsersChallenge' as const, name: "Bowser's Challenge", description: '1-min challenge: win +10 coins, lose −10 coins', weight: 2 },
  { id: 'fakeGift'         as const, name: 'Fake Gift',         description: 'Gain 1 coin', weight: 2 },
] as const;

export type BowserEventId = typeof BOWSER_WHEEL[number]['id'];

export const MINIGAME_PAYOUTS: Record<number, number> = { 1: 10, 2: 7, 3: 5 };
export const MINIGAME_PAYOUT_OTHER = 3;
export const TWO_TEAM_PAYOUTS = { winner: 7, loser: 3 } as const;
