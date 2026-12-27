import type { ItemId } from './game.types';

export const CONFIG = {
  rounds: 8,
  startCoins: 15,
  starPrice: 20,
  coinsGain: 3,
  shopsClosedLastRound: true, // in the last round (rounds) no shop opens, passed or landed on: items can't be used after it
  landingCoins: 3,     // landing (own roll) on a space in LANDING_COINS_SPACES: +3, after everything else that move brings
  coinsLoss: 3,
  itemLimit: 3,
  undoLimit: 30,
  signInDays: 7,       // a device that typed the party password or host PIN stays signed in this long
  maxRoll: 10,
  mushRoll: 3,         // extra spaces from Mushroom
  goldenRoll: 10,      // Golden Mushroom: a second throw of the die, so up to maxRoll extra spaces
  vsMinStake: 1,       // VS: the challenger picks a stake from this up to the poorer player's coins
  bowserWheelSpinSeconds: 6,   // the TV spins the Bowser wheel this long (from round bowserSleepRounds + 1)…
  bowserWheelResultSeconds: 7, // …then shows where it stopped this long; phones hold the result popup until then
  tvSoundVolume: 0.5,          // loudness of the TV's sounds (0–1); the TV's own volume does the rest
  sameSpaceBattleFromRound: 5, // from this round on, landing (own roll) where someone stands starts a VS battle after the space
  deathrollStart: 100,
  bowserSleepRounds: 4,
  bowserSleepCost: 5,
  bowserChallengePayout: 10,
  bowserChallengeSeconds: 60, // the TV counts down from this once the host starts the timer
  booBargainCoinCost: 5,
  booBargainCoinMax: 10,
  booBargainStarCost: 35,
  yoshiEggCoins: 5,
  shellCost: 8,         // Shell: what the target loses
  booBellMax: 15,       // Boo Bell: the most it steals
  shootingStarCoins: 1, // Shooting Star: what each drawn player pays
  starGrabFallback: 20, // coins lost if no star for Star Grab
  changesKept: 150,     // change popups: how many recent changes the state keeps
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

// §6: every shop has 5 items
//     Shop 1 = Mushroom, Super Shield, Custom Dice, Warp Card, Reverse Mushroom
//     Shop 2 = Mushroom, Golden Mushroom, Shell, Warp Card, Reverse Mushroom
//     Shop 3 = Golden Mushroom, Super Shield, Shell, Custom Dice, Boo Bell
export const ITEMS: Record<ItemId, ItemDef> = {
  mushroom:       { name: 'Mushroom',        price: 3, effect: `Use any time on your turn: move ${CONFIG.mushRoll} extra spaces`,                     shops: [1, 2],       giftWeight: 6 },
  superShield:    { name: 'Super Shield',    price: 4, effect: 'Cancels one Shell, Boo Bell, Warp Card or Reverse Mushroom used on you', shops: [1, 3],      giftWeight: 4 },
  goldenMushroom: { name: 'Golden Mushroom', price: 6, effect: 'Throw the dice 2 times',                     shops: [2, 3],          giftWeight: 3 },
  shell:          { name: 'Shell',           price: 5, effect: `The player you pick loses ${CONFIG.shellCost} coins`,                       shops: [2, 3],       giftWeight: 5 },
  customDice:     { name: 'Custom Dice',     price: 3, effect: 'Choose your roll from 1–10',                        shops: [1, 3],       giftWeight: 3 },
  warpCard:       { name: 'Warp Card',       price: 10, effect: 'Swap board positions with a player',                shops: [1, 2],       giftWeight: 3 },
  reverseMushroom:{ name: 'Reverse Mushroom', price: 8, effect: 'Pick any player (you too): their next move goes backwards', shops: [1, 2], giftWeight: 3 },
  booBell:        { name: 'Boo Bell',        price: 10, effect: `Steal up to ${CONFIG.booBellMax} coins from a player`,                 shops: [3],       giftWeight: 2 },
};

export const ALL_ITEM_IDS: ItemId[] = Object.keys(ITEMS) as ItemId[];

export const EVENTS = [
  {
    id: 'yoshisEgg'    as const,
    name: "Yoshi's Egg",
    description: 'Tap to crack the egg: +5 coins (50%), random item (30%) or nothing (20%)',
    kind: 'choice'     as const,
    weight: 3,         // chance out of 10 that an Event space draws this event
  },
  {
    id: 'boosBargain'  as const,
    name: "Boo's Bargain",
    description: 'Pay 5 coins to steal up to 10 coins, or 35 coins to steal a Star',
    kind: 'choice'     as const,
    weight: 1,
  },
  {
    id: 'hauntedMirror' as const,
    name: 'Haunted Mirror',
    description: 'Swap board positions with a randomly chosen player',
    kind: 'auto'       as const,
    weight: 1,
  },
  {
    id: 'starShuffle'  as const,
    name: 'Star Shuffle',
    description: 'The active Star moves to a random other spot',
    kind: 'auto'       as const,
    weight: 2,
  },
  {
    id: 'shootingStar' as const,
    name: 'Shooting Star',
    description: 'Spin: a random number of random players each give you 1 coin',
    kind: 'choice'       as const,
    weight: 3,
  },
];

export type EventId = typeof EVENTS[number]['id'];

// Yoshi's Egg: 5/10 coins, 3/10 item, 2/10 nothing
export const YOSHI_EGG_OUTCOMES = [
  { type: 'coins'   as const, weight: 5 },
  { type: 'item'    as const, weight: 3 },
  { type: 'nothing' as const, weight: 2 },
] as const;

// Lucky space: +5 (5/10), +10 (3/10), item (2/10)
export const LUCKY_OUTCOMES = [
  { type: 'coins' as const, amount: 5,  weight: 5 },
  { type: 'coins' as const, amount: 10, weight: 3 },
  { type: 'item'  as const, amount: 0,  weight: 2 },
] as const;

// Spaces that pay CONFIG.landingCoins on top of what they do (decided 27 Dec). Blue spaces
// already pay coinsGain; red and Bowser spaces pay nothing extra.
export const LANDING_COINS_SPACES = ['gift', 'lucky', 'event', 'vs', 'shop', 'star'] as const;

export const BOWSER_WHEEL = [
  { id: 'bowsersToll'      as const, name: "Bowser's Toll",     description: 'Lose half your coins (rounded down)', weight: 2 },
  { id: 'starGrab'         as const, name: 'Star Grab',         description: 'Lose 1 Star; if no Star, lose 20 coins', weight: 1 },
  { id: 'bowserTax'        as const, name: 'Bowser Tax',        description: 'Every player loses 5 coins', weight: 2 },
  { id: 'bowserRevolution' as const, name: 'Bowser Revolution', description: 'All coins pooled and split equally (remainders to bank)', weight: 1 },
  { id: 'bowsersChallenge' as const, name: "Bowser's Challenge", description: '1-min challenge: win +10 coins, lose −10 coins', weight: 2 },
  { id: 'fakeGift'         as const, name: 'Fake Gift',         description: 'Gain 1 coin', weight: 2 },
] as const;

export type BowserEventId = typeof BOWSER_WHEEL[number]['id'];

// Rules that start in a later round. When that round starts, the TV, /host and every
// phone announce them, until the host closes it or the first player moves.
export const RULE_CHANGES = [
  { id: 'bowserAwake', fromRound: CONFIG.bowserSleepRounds + 1, icon: '🔥', title: 'Bowser is awake!',
    text: `Land on Bowser's space (15) and the Bowser wheel spins: lose half your coins, lose a Star, Bowser Tax for everyone, Bowser Revolution, Bowser's Challenge or a Fake Gift.` },
  { id: 'sameSpaceBattle', fromRound: CONFIG.sameSpaceBattleFromRound, icon: '⚔️', title: '1 vs 1 on the same space',
    text: 'Land with your own roll on a space where someone already stands and you challenge them to a VS battle.' },
  { id: 'shopsClosed', fromRound: CONFIG.shopsClosedLastRound ? CONFIG.rounds : Infinity, icon: '🔒', title: 'Last round: the shops are closed',
    text: 'Items can’t be used after this round, so no shop opens, passed or landed on. Use the items you have now!' },
] as const;
export type RuleChangeId = typeof RULE_CHANGES[number]['id'];

// Bowser's Challenge (decided 26 Dec): the app draws one at random, never one
// already played this game (once all are played, any can come again). The TV
// shows it with a countdown the host starts; the host taps won or lost.
export const BOWSER_CHALLENGES = [
  { id: 'cupPyramid', name: 'Cup pyramid', howItWorks: 'Stack 10 cups into a pyramid (4-3-2-1)', materials: [{ item: 'Plastic cups', amount: '10' }] },
  { id: 'bottleFlip', name: 'Bottle flip', howItWorks: 'Flip a bottle so it lands standing up, 3 times', materials: [{ item: 'Bottles', amount: '1 (partly filled with water)' }] },
  { id: 'cupWalk',    name: 'Cup walk',    howItWorks: 'Walk once around the room with a cup on your head without dropping it or touching it', materials: [{ item: 'Plastic cups', amount: '1' }] },
  { id: 'chopsticks', name: 'Chopstick challenge', howItWorks: 'Stack 5 coins into a tower using only chopsticks', materials: [{ item: 'Chopsticks', amount: '1 pair' }, { item: 'Coins (real ones)', amount: '5' }] },
] as const satisfies ReadonlyArray<{ id: string; name: string; howItWorks: string; materials: readonly Material[] }>;

export type BowserChallengeId = typeof BOWSER_CHALLENGES[number]['id'];

// ─── Bonus Stars (§11) ───────────────────────────────────────────────────────
// Revealed one by one by the host after the last round. Tied players all get
// the Star. Nobody gets it if the best score is 0.
export const BONUS_STARS = [
  { id: 'minigame' as const, name: 'Minigame Star', description: 'Most coins won in minigames', unit: 'coins won' },
  { id: 'coin'     as const, name: 'Coin Star',     description: 'Highest coin balance at any point in the game', unit: 'coins at most' },
  { id: 'event'    as const, name: 'Event Star',    description: 'Most landings on Event, VS and Bowser spaces', unit: 'landings' },
  { id: 'lucky'    as const, name: 'Lucky Star',    description: 'Most landings on Lucky spaces', unit: 'landings' },
  { id: 'unlucky'  as const, name: 'Unlucky Star',  description: 'Most coins and Stars lost to red spaces or other players', unit: 'coins lost' },
] as const;

export type BonusStarId = typeof BONUS_STARS[number]['id'];

// Unlucky Star (decided 26 Dec): a Star lost (Boo's Bargain) counts as this many coins lost.
// Counted as lost: red spaces, Shell, Boo Bell, Boo's Bargain, Shooting Star payments.
export const UNLUCKY_STAR_VALUE = 20;

// Space types that count for the Event Star.
export const EVENT_STAR_SPACES = ['event', 'vs', 'bowser'] as const;

// ─── Minigames (§10) ─────────────────────────────────────────────────────────

// Ranked: places 1–3 get these amounts, everyone else gets MINIGAME_PAYOUT_OTHER.
// In team games every member of a team gets the team's payout.
export const MINIGAME_PAYOUTS: Record<number, number> = { 1: 10, 2: 7, 3: 5 };
export const MINIGAME_PAYOUT_OTHER = 3;
export const TWO_TEAM_PAYOUTS = { winner: 10, loser: 3 } as const;
export const WINNER_ONLY_PAYOUT = 15;
export const CATCHER_PAYOUTS = {
  catcherBase: 5,   // the catcher starts with this
  perCatch: 1,      // catcher gets this per person caught
  dodgerBase: 15,   // every dodger starts with this
  perCaught: 1,     // every dodger loses this per person caught (1 vs 9)
} as const;

// What a game needs (§10). Amounts are for 10 players; check = not sure yet.
// /materials lists them all, plus the tasks to do before the party.
export interface Material { item: string; amount: string; check?: boolean }

export type MinigamePayoutType = 'ranked' | 'twoTeam' | 'winnerOnly' | 'catcher';

export const MINIGAMES = [
  { id: 'krillion',        name: 'Krillion puffer fish',            format: 'Solo, on phones',            payout: 'ranked',     howItWorks: 'Everyone plays in one room on their phone; ranking from the game', materials: [], tasks: ['Everyone installs the Krillion app (the room is made on the spot)'] },
  { id: 'cupFlip',         name: 'Cup flip',                        format: '2 teams',                    payout: 'twoTeam',    howItWorks: 'Everyone has a cup in front of them to flip; the next teammate starts once the one before is done. The team with all cups flipped first wins', materials: [{ item: 'Plastic cups', amount: '1 per player (10)' }, { item: 'Table', amount: '1' }], tasks: [] },
  { id: 'newYearScramble', name: 'Happy New Year scramble',         format: 'Solo',                       payout: 'ranked',     howItWorks: 'Make as many words as possible from the letters of HAPPY NEW YEAR', materials: [{ item: 'Paper', amount: '1 sheet per player (10)' }, { item: 'Pens', amount: '1 per player (10)' }, { item: 'Timer (a phone)', amount: '1' }], tasks: [] },
  { id: 'cupCrush',        name: 'Blindfold cup crush',             format: 'Solo',                       payout: 'winnerOnly', howItWorks: 'Blindfolded, find and crush a cup on the floor; fastest wins', materials: [{ item: 'Blindfold', amount: '1' }, { item: 'Plastic cups', amount: '1' }], tasks: [] },
  { id: 'cupHead',         name: 'Cup head battle',                 format: 'Solo, last one standing',    payout: 'ranked',     howItWorks: "Everyone balances a cup on their head and tries to knock off the others'", materials: [{ item: 'Plastic cups', amount: '1 per player (10)' }], tasks: [] },
  { id: 'candlePlate',     name: 'Candle and plate',                format: '5 pairs'                   , payout: 'ranked',     howItWorks: 'One holds a candle, the other blows it out with a paper plate held in the mouth', materials: [{ item: 'Candles', amount: '1 per pair (5) + spares' }, { item: 'Lighter', amount: '1' }, { item: 'Paper plates', amount: '1 per pair (5) + spares' }], tasks: [] },
  { id: 'bottleReach',     name: 'Bottle reach',                    format: '5 pairs',                    payout: 'ranked',     howItWorks: 'One player places a bottle as far away as possible while their partner holds them', materials: [{ item: 'Bottles', amount: '1 per pair (5)' }, { item: 'Tape', amount: '1 roll, for the start line' }], tasks: [] },
  { id: 'cupBlow',         name: 'Cup blow',                        format: '2 teams',                    payout: 'twoTeam',    howItWorks: "Blow a cup across the table to the other team's side", materials: [{ item: 'Table', amount: '1' }, { item: 'Plastic cups', amount: '2 (1 + a spare)' }], tasks: [] },
  { id: 'puzzleRelay',     name: 'Puzzle relay',                    format: '2 teams',                    payout: 'twoTeam',    howItWorks: 'Teammates take turns making one move each; fastest team wins', materials: [{ item: 'Jigsaw puzzle', amount: '2 copies of the same puzzle' }], tasks: [] },
  { id: 'diceGame',        name: 'Dice game',                       format: 'Solo',                       payout: 'ranked',     howItWorks: 'Write down the numbers 1–100; you can write until the other person throws a pair', materials: [{ item: 'Dice', amount: '2' }, { item: 'Paper', amount: '1 sheet per player (10)' }, { item: 'Pens', amount: '1 per player (10)' }], tasks: [] },
  { id: 'dontGetCaught',   name: "Don't get caught in the picture", format: '1 vs 9',                     payout: 'catcher',    howItWorks: 'One blindfolded person tries to catch as many people as possible on camera; the others dodge', materials: [{ item: 'Phone with camera', amount: '1' }, { item: 'Blindfold', amount: '1' }], tasks: [] },
  { id: 'stadtLandFluss',  name: 'Stadt Land Fluss',                format: 'Solo',                       payout: 'ranked',     howItWorks: 'The app draws a starting letter for each of 3 rounds; write one word per category starting with it', materials: [{ item: 'Paper', amount: '1 sheet per player (10)' }, { item: 'Pens', amount: '1 per player (10)' }], tasks: [] },
  { id: 'memoryPicture',   name: 'Memory picture challenge',        format: 'Solo',                       payout: 'ranked',     howItWorks: '12 objects are read out and players sketch them; then random numbers are read out and players name the matching drawing', materials: [{ item: 'Paper', amount: '1 sheet per player (10)' }, { item: 'Pens', amount: '1 per player (10)' }], tasks: ['Write the list of 12 objects, numbered 1–12'] },
  { id: 'dodelido',        name: 'Dodelido',                        format: 'Solo',                       payout: 'ranked',     howItWorks: '', materials: [{ item: 'Dodelido card game', amount: '1' }], tasks: [] },
  { id: 'songQuiz',        name: '0.1 second song quiz',            format: 'Solo',                       payout: 'ranked',     howItWorks: 'Played on musicquizly.com: 10 songs, each for 0.1 seconds; guess the title and artist. Most right answers wins; ties go to whoever was fastest', materials: [{ item: 'Speaker or TV with sound', amount: '1' }], tasks: [] },
] as const satisfies ReadonlyArray<{ id: string; name: string; format: string; payout: MinigamePayoutType; howItWorks: string; materials: readonly Material[]; tasks: readonly string[] }>;

export type MinigameId = typeof MINIGAMES[number]['id'];

// Letter games: the host draws a starting letter per round (A–Z, never twice in one game).
export const MINIGAME_LETTERS: Partial<Record<MinigameId, { rounds: number; categories: readonly string[] }>> = {
  stadtLandFluss: { rounds: 3, categories: ['Stadt', 'Land', 'Beruf', 'Marke / Laden', 'Celebrity', 'Ausrede fürs Zuspätkommen'] },
};
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Team games: the app draws random teams from the players still in the game when
// the minigame is drawn (the host can draw again). count: that many teams, sizes
// differ by at most 1. size: teams of that size; OPEN (default): with an odd number
// of players for pairs, one team gets the extra player. catcher: one random catcher
// (the first "team") against everyone else.
export type TeamSpec = { count: number } | { size: number } | { catcher: true };
export const MINIGAME_TEAMS: Partial<Record<MinigameId, TeamSpec>> = {
  cupFlip: { count: 2 },
  cupBlow: { count: 2 },
  puzzleRelay: { count: 2 },
  candlePlate: { size: 2 },
  bottleReach: { size: 2 },
  dontGetCaught: { catcher: true },
};

/** What the screens call team i of this round's minigame. */
export function teamName(gameId: MinigameId | null | undefined, i: number): string {
  const spec = gameId ? MINIGAME_TEAMS[gameId] : undefined;
  if (spec && 'catcher' in spec) return i === 0 ? 'Catcher' : 'Dodgers';
  return `Team ${i + 1}`;
}

export function getMinigame(id: string | null | undefined) {
  return MINIGAMES.find(g => g.id === id) ?? null;
}

// ─── VS 1 vs 1 battles (§8) ──────────────────────────────────────────────────
// The challenged player picks one. 'app' battles are played in the app;
// 'host' battles are run by the host, who taps the winner on /host.
// 'quiz' battles show a guest submission from /submit on the TV (see QUIZ below).
export const VS_BATTLES = [
  { id: 'guessTheQuote', name: 'Guess the quote',  runBy: 'host', quiz: 'quote', howItWorks: 'Guess which guest a quote or description is about', materials: [], tasks: ['Send the guests the /submit link for quotes'] },
  { id: 'zoomedPhoto',   name: 'Zoomed-in photo',  runBy: 'host', quiz: 'photo', howItWorks: 'Guess which guest is in a zoomed-in photo', materials: [], tasks: ['Send the guests the /submit link for zoomed-in photos'] },
  { id: 'deathroll',     name: 'Deathroll',        runBy: 'app',  quiz: null,    howItWorks: 'Take turns rolling. First roll 1–100, then 1–(last result). Roll a 1 and you lose', materials: [], tasks: [] },
] as const;

export type VsBattleId = typeof VS_BATTLES[number]['id'];

export type QuizKind = 'quote' | 'photo';

// ─── Guests (§1) ─────────────────────────────────────────────────────────────
// The real people at the party. Players pick their name from this list when they
// join, and /submit uses it for "who are you" and "who is it about".
export const GUESTS = [
  'Joe', 'Kevin', 'Khoa', 'Kidus', 'Lukas', 'Manu', 'Phuong', 'Sandrine', 'Khanh', 'Quynh',
] as const;

// Each guest's photo, used as their player icon everywhere (join, TV, host, phones,
// bonus Star reveal). Square JPEGs in public/guests/. A guest without a photo
// (null) gets the coloured letter circle in their character's colour.
export const GUEST_PHOTOS: Record<typeof GUESTS[number], string | null> = {
  Joe: '/guests/joe.jpg',
  Kevin: '/guests/kevin.jpg',
  Khoa: '/guests/khoa.jpg',
  Kidus: '/guests/kidus.jpg',
  Lukas: '/guests/lukas.jpg',
  Manu: '/guests/manu.jpg',
  Phuong: '/guests/phuong.jpg',
  Sandrine: '/guests/sandrine.jpg',
  Khanh: '/guests/khanh.jpg',
  Quynh: '/guests/quynh.jpg',
};

export function guestPhoto(name: string): string | null {
  return (GUEST_PHOTOS as Record<string, string | null>)[name] ?? null;
}

// ─── Quiz submissions for the VS battles (§8) ────────────────────────────────
// Guests send quotes and photos at /submit before the party. Anyone can send
// any number, about anyone. Nobody can see them (the host neither) until a
// battle shows one on the TV. A battle only uses submissions that neither of
// its two players sent, and each submission is shown once per game.
export const QUIZ = {
  quoteMaxLength: 300,
  photoMaxSide: 1600,        // the phone shrinks photos to this many pixels before sending
  photoQuality: 0.85,        // JPEG quality of the shrunk photo
  photoBucket: 'quiz-photos', // private Supabase Storage bucket
  noRepeats: true,           // decided 26 Dec: a submission is shown at most once per game
} as const;

// ─── Materials for the whole evening (/materials) ───────────────────────────
export const PARTY_MATERIALS: readonly Material[] = [
  { item: 'Printed board (A1)', amount: '1' },
  { item: 'Player tokens', amount: '1 per player (10)' },
  { item: 'Die 1–10', amount: '1' },
  { item: 'TV or laptop with sound', amount: '1, shows the overview page' },
  { item: 'Phone chargers / power bank', amount: 'a few' },
  { item: 'Accessory in each character’s colour (optional)', amount: '1 per player (10)' },
];

export const PARTY_TASKS: readonly string[] = [
];
