import type { BonusStarId, BowserEventId, MinigameId, QuizKind, RuleChangeId, VsBattleId } from './game.config';

export type ItemId =
  | 'mushroom'
  | 'superShield'
  | 'goldenMushroom'
  | 'shell'
  | 'customDice'
  | 'warpCard'
  | 'booBell'
  | 'reverseMushroom';

export type SpaceType =
  | 'coins'
  | 'loseCoins'
  | 'event'
  | 'lucky'
  | 'gift'
  | 'vs'
  | 'shop'
  | 'bowser';

export interface Player {
  id: string;
  character: string;
  realName: string;
  color: string;
  stars: number;
  coins: number;
  space: number | null;
  items: ItemId[];
  reversed?: boolean; // hit by a Reverse Mushroom: the next move goes backwards
  left?: boolean;     // went home mid-game: score frozen, out of the turn order, can't be picked or paid
}

// Steps that pause the reducer and wait for player/host input.
// applySpace is the deferred landing-space effect; it is automatic but
// must come after star and shop offers are resolved.
export type PendingStep =
  | { type: 'starOffer'; starSpot: 1 | 2 | 3 | 4 }
  | { type: 'shop'; shopId: 1 | 2 | 3 }
  | { type: 'applySpace'; spaceId: number }
  // among: a same-space battle, only these players (who stand on the lander's space) may be challenged
  | { type: 'chooseVsOpponent'; among?: string[] }
  // The challenged player (defender) picks which 1 vs 1 battle to play.
  | { type: 'chooseVsBattle'; attackerId: string; defenderId: string; stake: number }
  // A battle run by the host (quiz); resolved by the host action resolveVsBattle.
  | { type: 'vsBattle'; battleId: VsBattleId; attackerId: string; defenderId: string; stake: number; quiz?: QuizShown }
  | { type: 'deathroll'; attackerId: string; defenderId: string; stake: number; currentRollerId: string; currentMax: number; lastRoll?: number }
  | { type: 'giftSwap'; newItem: ItemId }
  | { type: 'booBargain' }
  | { type: 'shootingStar' } // the player spins to draw who pays
  | { type: 'yoshisEgg' };   // the player taps to crack the egg

export type PendingAnswer =
  | { type: 'starOffer'; buy: boolean }
  | { type: 'shop'; itemId: ItemId | null }
  | { type: 'chooseVsOpponent'; opponentId: string; stake: number }
  // submission: filled in by the server (/api/action) for quiz battles, never by the phone
  | { type: 'chooseVsBattle'; battleId: VsBattleId; submission?: QuizPick }
  | { type: 'deathroll' } // the server rolls
  | { type: 'giftSwap'; swapOut: ItemId | null }
  | { type: 'booBargain'; choice: 'stealCoins' | 'stealStar' | 'skip'; targetId?: string }
  | { type: 'shootingStar' } // the server draws
  | { type: 'yoshisEgg' };   // the server draws what's inside

// A guest submission from /submit, as the game sees it. The answer (who it is
// about) stays in the database until the host reveals it; the submitter never
// enters the game state.
export interface QuizPick {
  id: string;
  kind: QuizKind;
  quote?: string;     // quote battles; photos are served by /api/quiz/photo/<id>
  hasFull?: boolean;  // photo battles: a full photo is shown at the reveal (?full=1)
}

export interface QuizShown extends QuizPick {
  answer?: string;    // the guest it is about, once revealed
  guesses?: Record<string, string>; // playerId → the guest they guessed (locked once picked); every player may guess
  guessAt?: Record<string, number>; // playerId → when they locked it in (both duelists right: the faster wins)
  ready?: string[];   // the duelists who tapped Ready
  startedAt?: number; // both are ready: the quote or photo shows from this time (after a countdown)
}

export interface LogEntry {
  id: string;
  timestamp: number;
  playerId: string | null;
  description: string;
  coinDelta?: number;
  starDelta?: number;
  // Set on Lucky space results so the player's phone can show a popup.
  lucky?: { coins?: number; item?: ItemId; bagFull?: boolean };
  big?: boolean;          // an attack or a steal (Shell, Boo Bell, Warp Card…): every phone and the TV pop it up
  landed?: number;        // the player landed on this space (own roll): the history groups each turn under it
  // Set on the result of an Event space, so the phone can title the popup "Your event: …".
  event?: string;
  bonusStar?: string;     // set on a bonus Star reveal (its Star name)
  bowser?: boolean;       // the result of a Bowser wheel spin (the TV spins the wheel first)
  // A Bowser result (its name): everyone it is about gets a popup, even if nothing changed
  // (playerId null = every player still in the game, e.g. Bowser Tax)
  bowserHit?: string;
  // What this line means for one player, when it differs from the description (e.g. Bowser Tax on 0 coins)
  notes?: Record<string, string>;
  winner?: boolean;       // the winner reveal
  // A Super Shield blocked an attack (Shell, Boo Bell, Warp Card, Reverse Mushroom): both players get a popup
  blocked?: ShieldBlock;
}

export interface ShieldBlock { itemId: ItemId; attackerId: string; attackerName: string; targetId: string; targetName: string }

// What one action did to one player's coins, Stars and items. Recorded by
// dispatch for every action, so each phone can pop up what changed for them.
export interface PlayerChange {
  id: string;
  timestamp: number;
  playerId: string;
  coins: number;          // + gained, − lost
  stars: number;
  itemsGained: ItemId[];
  itemsLost: ItemId[];
  reason: string;         // from this action's log lines
  lucky?: boolean;        // a Lucky space result
  movedTo?: number;       // someone else moved this player (Warp Card, Haunted Mirror)
  reversed?: boolean;     // hit by a Reverse Mushroom: next move goes backwards
  event?: string;         // the result of this player's Event space (its name)
  bonusStar?: string;     // won this bonus Star at the end of the game
  bowserSpin?: boolean;   // from a Bowser wheel spin: the phone waits until the TV wheel has stopped
  bowserHit?: string;     // a Bowser result that is about this player (its name): always pops up
  starMovedTo?: 1 | 2 | 3 | 4; // the Star moved (shown to every player)
  blocked?: ShieldBlock;  // a Super Shield blocked an attack this player made or received
}

export type GamePhase = 'lobby' | 'playing' | 'minigame' | 'finished';

// Counted during the game for the bonus Stars (§11).
export interface StepMark {
  players: Record<string, Player>;
  logLength: number;
  starSpot: 1 | 2 | 3 | 4;
}

export interface PlayerStats {
  minigameCoins: number;  // coins won in minigame payouts
  maxCoins: number;       // highest coin balance so far
  eventLandings: number;  // landings on Event, VS and Bowser spaces
  luckyLandings?: number; // landings on Lucky spaces
  coinsLost?: number;     // to red spaces or other players (Unlucky Star)
  starsLost?: number;     // to other players (Unlucky Star)
}

export interface MinigameResult {
  gameId: MinigameId;
  at: number;
  rows: Array<{ playerId: string; coins: number; place: string }>; // best first
}

export interface BonusAward {
  id: BonusStarId;
  winners: string[];      // player ids (all tied players); empty if nobody scored
  score: number;
  at?: number;            // when it was revealed (the TV races, phones wait)
}

export interface GameState {
  phase: GamePhase;
  round: number;
  turnOrder: string[];
  turnIndex: number;
  starSpot: 1 | 2 | 3 | 4;
  players: Record<string, Player>;
  pendingQueue: PendingStep[];
  minigameId?: MinigameId | null;   // this round's drawn minigame (cleared on nextRound)
  playedMinigames?: MinigameId[];   // every game drawn so far; never drawn again
  minigameLetters?: string[];         // letter games (Stadt Land Fluss): letters drawn so far this minigame
  // Team games (MINIGAME_TEAMS): the drawn teams, as player ids. Cleared on nextRound.
  minigameTeams?: string[][];
  log: LogEntry[];
  processedActionIds: string[];
  // Changes on every reset. Player links belong to one game. Missing in games made before resets existed.
  gameId?: string;
  // Extra steps allowed this turn from a Mushroom / Golden Mushroom. Cleared when the turn moves on.
  bonusSteps?: number;
  // From CONFIG.sameSpaceBattleFromRound: the space the current player landed on with their own roll,
  // checked for other players once everything from the space is done. Cleared when the turn moves on.
  sameSpaceCheck?: number;
  // The current player landed on a LANDING_COINS_SPACES space: +landingCoins once the move is all done.
  landingCoins?: boolean;
  // The last Bowser wheel spin (from round bowserSleepRounds + 1): the TV spins to eventId.
  bowserSpin?: { playerId: string; eventId: BowserEventId; at: number };
  // Rules starting this round (RULE_CHANGES), announced until the host closes it or the first move.
  announcement?: { round: number; ids: RuleChangeId[] };
  // Bonus Stars: counters per player, and the Stars revealed so far after the last round.
  stats?: Record<string, PlayerStats>;
  bonusAwards?: BonusAward[];
  bonusStarIds?: BonusStarId[]; // the bonus Stars drawn for this game (BONUS_STARS_DRAWN), set when the game ends
  // The round's minigame payout, for the TV's results card (cleared on nextRound)
  minigameResult?: MinigameResult;
  winnerRevealedAt?: number; // the host revealed the winner (after all bonus Stars)
  // The current turn's player and how many actions the game had when it started (undoMyTurn).
  // Cleared by undoMyTurn. seq counts turns started this game (fixMySpace's window).
  turnStart?: { playerId: string; actionCount: number; round: number; turnIndex: number };
  turnSeq?: number;
  lastTurnSeq?: Record<string, number>; // playerId → turnSeq of their latest turn
  // Quiz submissions shown in VS battles this game (never shown again this game).
  usedSubmissions?: string[];
  // Newest first, capped at CONFIG.changesKept. Missing in older saved games.
  changes?: PlayerChange[];
  // Only while one action runs, never saved: where it moved on to its next step
  // (e.g. from a shop purchase to the space's effect). Each part gets its own popup.
  marks?: StepMark[];
}

export interface GameStore {
  current: GameState;
  history: GameState[];
}

export type Action =
  | { type: 'join'; id: string; playerId: string; character: string; realName: string; color: string }
  | { type: 'startGame'; id: string; turnOrder: string[] }
  | { type: 'enterSpace'; id: string; playerId: string; spaceId: number }
  | { type: 'answerPending'; id: string; playerId: string; answer: PendingAnswer }
  | { type: 'useItem'; id: string; playerId: string; itemId: ItemId; targetId?: string }
  | { type: 'hostAdjust'; id: string; playerId: string; coinDelta?: number; starDelta?: number }
  | { type: 'moveStar'; id: string; newSpot: 1 | 2 | 3 | 4 }
  // rankings: ranked → place per player (team members share a place);
  // twoTeam → 1 for winners, 2 for losers; topTwo → 1 for the two winners.
  // catcher → catcherId + caught instead of rankings.
  | { type: 'payMinigame'; id: string; gameId: MinigameId; rankings: Array<{ playerId: string; rank: number }>; catcherId?: string; caught?: number }
  // The host's "Pay out". null: a tie, no coins move. Quiz battles ignore winnerId: the guesses decide (quizWinner).
  | { type: 'resolveVsBattle'; id: string; winnerId?: string | null }
  // Any player locks in who the quote or photo is about (one of GUESTS), before the reveal
  | { type: 'quizGuess'; id: string; playerId: string; guess: string }
  // A duelist is ready: once both are, a countdown starts and the quote or photo shows
  | { type: 'quizReady'; id: string; playerId: string }
  // A phone saw the guessing time run out: the server turns it into the reveal (if the time is really up)
  | { type: 'quizTimeUp'; id: string; playerId: string; answer?: string }
  // Within their own turn: put the game back to before it (the player typed a wrong space…)
  | { type: 'undoMyTurn'; id: string; playerId: string }
  // After their turn, until the player before them starts their next turn: move their token only
  | { type: 'fixMySpace'; id: string; playerId: string; spaceId: number }
  // answer: filled in by the server from the database, never by the host's screen
  | { type: 'revealQuizAnswer'; id: string; answer?: string }
  | { type: 'drawMinigame'; id: string }
  | { type: 'redrawMinigame'; id: string } // the host draws another game; the drawn one goes back in the pool
  | { type: 'drawTeams'; id: string } // the host draws the teams again
  | { type: 'dismissAnnouncement'; id: string } // the host closes the new-rules announcement
  | { type: 'drawLetter'; id: string }
  | { type: 'nextRound'; id: string }
  | { type: 'skipTurn'; id: string }
  | { type: 'resetGame'; id: string; gameId: string }
  | { type: 'removePlayer'; id: string; playerId: string }
  | { type: 'revealBonusStar'; id: string }
  | { type: 'revealWinner'; id: string }
  | { type: 'undo'; id: string };
