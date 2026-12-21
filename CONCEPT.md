# Countdown Cove — concept and build reference

Countdown Cove is the companion app for a real-life party board game on **New Year's Eve 31 Dec 2026**. 11 players move tokens on a printed A1 board. The app replaces paper scorekeeping: it tracks each player's **coins, items and Stars**, and applies the result of every space.

The player with the most Stars wins. Coins break ties.

**Must be ready for a full test by 28 December 2026.** Reliability matters more than extra features.

---

## 1. Settings and roster

**Confirmed**

| Setting | Value |
|---|---|
| Players | 11, with Mario-universe character names and real name in brackets (e.g. "Mario (Mia)") |
| Rounds | 8 |
| Starting coins | 15 |
| Die | 1–10, physical. The app does not roll the die |
| Spaces | 60, numbered on the board. Players type the number they landed on. No QR codes on spaces |
| Coins space / Lose coins space | +3 / −3 |
| Star price | 20 coins |
| Minigame payouts | 1st +10 / 2nd +7 / 3rd +5 / others +3 (all formats; see §9) |
| Item limit | 3 per player |
| Lucky space | One random bonus: +5 coins (4 in 10), +10 coins (3 in 10) or a random item (3 in 10) |
| VS space | Deathroll mechanic (see §7) |
| Event space | 5 specific named events drawn at random (see §6) |
| Bowser space | Asleep rounds 1–4 (−5 coins); Bowser wheel from round 5 (see §8) |
| Star after purchase | Moves to a random different spot |
| Who can correct values | Only the host |

**Character roster**

| Character | Player | Colour |
|---|---|---|
| Mario | Mia | Red `#E63946` |
| Luigi | — | Green `#2E9E4F` |
| Peach | — | Pink `#F48FB1` |
| Daisy | — | Orange `#F4A261` |
| Rosalina | — | Light blue `#A8D8EA` |
| Yoshi | — | Light green `#90D26D` |
| Toad | — | White/red `#FAFAFA` |
| Wario | — | Yellow `#F4D03F` |
| Waluigi | — | Purple `#9B59B6` |
| Donkey Kong | — | Brown `#8B6914` |
| Boo | — | Ghost white `#E8E8E8` |

Costume idea: one accessory in the character's colour is enough. Players pick characters at `/` on the night; the host assigns in `game.config.ts` beforehand if costumes are planned.

---

## 2. Evening schedule

| Time | Block |
|---|---|
| 19:30 | Arrival, character pick, phones linked |
| 20:00 | Rounds 1–3 |
| 21:10 | Dinner break |
| 21:45 | Rounds 4–5 |
| 22:30 | Short break |
| 22:45 | Rounds 6–7 |
| 23:30 | Drinks break |
| 23:50 | Midnight special event, countdown at 00:00 |
| 00:10 | Round 8 (final round) |
| 00:35 | Final results and winner |

**OPEN (optional, only if time allows):**
- Last place gets 10 coins at midnight and a second Star appears for round 8.
- Blue and Red spaces count double (+6 / −6) in round 8.

---

## 3. Views

| Route | Device | Access |
|---|---|---|
| `/` | Phone | Pick a character to join. Already-claimed characters are greyed out |
| `/play/[token]` | Phone | The player who joined as that character |
| `/overview` | TV or projector, 16:9 | Read-only |
| `/host` | Laptop or tablet | Host PIN set in an environment variable |

### Player: home (`design/player-home.png`)
- Character name and real name, rank and round
- Stars and coins, very large
- A strip of the path: the current space and the next five stops, including the Star if it is close. At a fork, show both choices instead of guessing
- Three item slots. Tapping an item explains it and offers "Use"
- The last two results
- Main button: "Enter my new space". Disabled with a short reason when it is not this player's turn

### Player: enter a space (`design/player-enter-space.png`)
- A number keypad with large keys. The preview updates while typing: colour, space type and what will happen
- Numbers outside 1–60 cannot be confirmed
- If the space cannot be reached with the die, warn the player but let them continue (tokens get moved by mistake)
- "Confirm" applies the result exactly once, even after a double tap or a reconnect

### Player: follow-up steps (use the same style as enter-a-space)
- **Star:** "You passed the Star. Buy it for 20 coins?" Shown before the space result, only if the player can afford it
- **Shop:** the item list with prices. Items the player cannot afford are visible but disabled
- **VS:** Deathroll flow (see §7)
- **Event:** show the event name and outcome; if Boo's Bargain, offer the choice
- **Bowser:** in rounds 1–4 show the deduction; in round 5+ spin the wheel and show the outcome
- **Gift:** show the item received; if slots are full, offer a swap or decline
- **Result:** what changed and the new totals

### Overview (`design/overview.png`)
- Ranking of all 11 players with Stars, coins and items. Top three get larger cards
- Round, active Star spot and price, whose turn it is and the next two players, and the latest five events
- Readable from about 4 metres. No scrolling at 1920 × 1080
- After the last round, show a final ranking

### Host (`design/host.png`)
- A table of all players with − and + for Stars and coins, an item editor and the current space
- Move the Star, pay the minigame winner(s), start the next round, skip a player and undo
- Pause the game, reset the game (asks for confirmation) and act for a player whose phone is dead
- A log of the latest changes

---

## 4. Turn flow

1. The overview and the player's phone show whose turn it is.
2. The player may use one item, then rolls the die and moves the token on the board.
3. The player enters the space number and confirms.
4. If the active Star lies on the route, the app offers it first.
5. If a Shop lies on the route and the player passes it, the app offers a shop visit.
6. The app applies the space, shows the result and moves to the next player.
7. After the last player in a round, the host runs the minigame, pays the winner(s) and starts the next round.

Coins never go below 0. Turn order stays the same all game; the host can change it.

---

## 5. Board data

`board.json` is the only source for spaces, routes, shops and Star spots. Never retype or edit it by hand.

- `spaces[]`: `id`, `type`, `next` (one or two ids) and, for shops, `shop`
- `type`: `coins`, `loseCoins`, `event`, `lucky`, `gift`, `vs`, `shop`, `bowser`
- `starSpots[]`: each spot lies between `afterSpace` and `beforeSpace`. It is **not** a step on the path

**60-space board, space types (from `board.json`)**

| Type | Spaces |
|---|---|
| Gift | 2, 7, 18, 26, 43, 49, 57 |
| Lucky | 5, 12, 22, 32, 40, 47, 52, 59 |
| Event | 17, 23, 30, 39, 48, 54 |
| VS | 10, 36 |
| Shop | 35 (Shop 2), 51 (Shop 1), 58 (Shop 3) |
| Bowser | 15 |
| All others | coins or loseCoins |

**Star spots** (between spaces, not on a space)

| Spot | After space | Before space |
|---|---|---|
| 1 | 11 | 12 |
| 2 | 26 | 27 |
| 3 | 35 | 36 |
| 4 | 40 | 41 |

**Forks**

| Fork | After space | Choices |
|---|---|---|
| Left inner loop re-entry | 3, 24 and 47 | Space 4 or space 29 |
| Left outer vs. shortcut right | 6 | Space 7 or space 25 |
| Left inner vs. inner right | 8 | Space 9 or space 48 |
| Outer right vs. shortcut deep | 37 | Space 55 or space 38 |
| Board loop | 60 | Loops back to space 46 |

**Finding a passed Star:** list every route of 1–10 steps from the old space to the new one, or up to 20 with Golden Mushroom or Custom Dice. If all routes cross the active Star, offer it. If only some do, ask "Did you pass the Star?". If none do, skip it. This runs in the reducer on the server.

**Shop assignments:**
- Shop 1 (space 51): Mushroom, Super Shield, Custom Dice
- Shop 2 (space 35): Shell, Boo Bell, Warp Card
- Shop 3 (space 58): all items

---

## 6. Items

**Items (7)**

| Item | Price | Effect | Sold at | Gift weight |
|---|---|---|---|---|
| Mushroom | 3 | Move 3 extra spaces this turn | Shops 1 and 3 | 6 |
| Super Shield | 4 | Cancel one Shell, Boo Bell or Warp Card used on you, then it is used up | Shops 1 and 3 | 4 |
| Golden Mushroom | 5 | Move 6 extra spaces this turn | Shop 3 only | 3 |
| Shell | 5 | One player of your choice loses 5 coins | Shops 2 and 3 | 5 |
| Custom Dice | 6 | Choose your roll from 1–10 | Shops 1 and 3 | 3 |
| Warp Card | 6 | Swap board positions with a player of your choice | Shops 2 and 3 | 3 |
| Boo Bell | 8 | Steal up to 8 coins from a player of your choice | Shops 2 and 3 | 2 |

Shop 1 sells movement and defence. Shop 2 sells attacks. Shop 3 (deep on the board) carries both. Gift spaces give a random item, weighted by the gift weight column; weights are relative odds, not percentages.

---

## 7. Events

Landing on any event space (17, 23, 30, 39, 48, 54) draws a random event from the pool. The pool is defined in `game.config.ts` and ships with the 5 named events below.

| Event | What happens |
|---|---|
| Yoshi's Egg | App cracks an egg: +5 coins (5/10), a random item (3/10) or nothing (2/10) |
| Boo's Bargain | Optional: pay 5 coins to steal up to 10 coins from a player you pick |
| Haunted Mirror | Swap board positions with a randomly chosen player |
| Star Shuffle | The active Star moves to a random other spot |
| Shooting Star | Every other player gives you 1 coin (up to 10 coins from 10 other players) |

Host-editable extras (can be added in `game.config.ts` before the game):
- Everyone gives their left-hand neighbour 2 coins
- The player with the fewest Stars gains 5 coins
- The player in last place may move forward up to 3 spaces
- Everyone swaps coins with the player directly ahead of them in the ranking

---

## 8. VS / Deathroll

VS spaces (10 and 36) trigger:

1. The landing player picks an opponent.
2. The app rolls a 1–10 die and calculates the stake: die result × 2 coins, capped at whatever the poorer player can afford.
3. Deathroll: players take turns rolling in the app. The first roll is 1–100; each subsequent roll is 1–(last result). Whoever rolls exactly 1 loses.
4. The loser pays the stake to the winner.

---

## 9. Bowser space (space 15)

In rounds 1–4 Bowser is asleep: the landing player loses 5 coins.

From round 5, every landing spins the Bowser wheel:

| Event | What happens | Chance |
|---|---|---|
| Bowser's Toll | Lose half your coins (rounded down) | 2 in 10 |
| Star Grab | Lose 1 Star; if no Star, lose 20 coins instead | 1 in 10 |
| Bowser Tax | Every player loses 5 coins | 2 in 10 |
| Bowser Revolution | All coins pooled and shared equally (remainders to the bank) | 1 in 10 |
| Bowser's Challenge | Host picks a 1-minute challenge: win +10 coins, lose −10 coins | 2 in 10 |
| Fake Gift | Bowser gives you 1 coin and laughs | 2 in 10 |

---

## 10. Minigames

11 physical games, picked at random by the app each round with no repeats (3 games stay unplayed across 8 rounds).

### Payout structure

| Format | 1st | 2nd | 3rd | Others |
|---|---|---|---|---|
| Solo | +10 | +7 | +5 | +3 |
| Pairs / trios (team rank) | +10 per member | +7 per member | +5 per member | +3 per member |
| Two teams | +7 per winner | — | — | +3 per loser |

Uneven splits: pair games use 4 pairs and 1 team of 3. Puzzle relay: each team gets its own copy. Bottle reach: 3 teams of 3 and 1 pair (pair plays with one holder).

### Game list

| Game | Format | Equipment |
|---|---|---|
| Krillion puffer fish | Solo, on phones | Everyone in the same game room on their phone |
| Guess the quote | Solo quiz | Collect a quote or description per guest beforehand |
| TV clip quiz | Solo quiz | Clip list, TV or laptop |
| Zoomed-in photo | Solo quiz | One zoomed photo per guest |
| Happy New Year scramble | Solo | Paper, pens, timer |
| Blindfold cup crush | Solo | Blindfolds, plastic cups |
| Cup head battle | Solo, last one standing | Plastic cups |
| Candle and plate | Pairs | Candles, lighter, paper plates |
| Bottle reach | Trios | 1 bottle per team, tape for the start line |
| Cup blow | Two teams | Table, plastic cups |
| Puzzle relay | Two teams | Puzzle (each team gets its own copy) |

---

## 11. End of game

After round 8:

1. App reveals three **bonus Stars** one by one (around 00:30):
   - **Minigame Star** — most coins won in minigames
   - **Rich Star** — highest coin balance at any point in the game
   - **Event Star** — most landings on event, VS and Bowser spaces
   - Tied players all receive the bonus Star.
2. Final leaderboard (Stars first, coins as tie-breaker) shown on the overview screen.
3. Winner announced around 00:35.

---

## 12. Visual design

Font: **Poppins** (500, 600, 700, 800), stored in the project so it works offline. Use flat colours without gradients. Use navy surfaces, champagne cards and gold for the main action.

| Token | Colour | Use |
|---|---|---|
| `bg` | `#14305C` | Player and overview background |
| `bg-host` | `#0D2244` | Host background |
| `ink` | `#0A1A36` | Dark panels, text on light or gold |
| `surface` | `#24487F` | Rows, keys, secondary buttons |
| `surface-2` | `#1D4075` | Event feed |
| `gold` | `#E6C675` | Main buttons, Stars, coins, shop |
| `gold-deep` | `#A67C1E` | Stars on champagne |
| `gold-line` | `#C09A45` | Borders of path and cards |
| `coin-rim` | `#9A7220` | Outer ring of the coin icon |
| `champagne` | `#FAF1DC` | Path strip, highlighted cards |
| `text-soft` | `#D5E2F5` | Secondary text on navy |
| `space-blue` | `#2B6BE4` | Coins, Lucky, VS |
| `space-red` | `#E23B45` | Lose coins |
| `space-green` | `#2E9E4F` | Event, Gift |

- Card radius 20–28 px, button radius 18–20 px, touch targets at least 44 px
- Where white text sits on red or green, use `#C92F3A` and `#1F7F3D` for readability
- Space icons: none for Coins and Lose coins, "!" for Event, clover for Lucky, mushroom for Gift, "VS" for VS, bag for Shop, Bowser icon for Bowser
- Use tabular numbers for scores, and respect the reduced-motion setting

---

## 13. Technical reference

**Stack**

- Next.js (App Router), TypeScript
- Supabase (Postgres) for state; Supabase Realtime for live updates across devices
- Deployed on Vercel; players and host access over the internet (no local Wi-Fi requirement)
- Players join by picking a character at `/`; the app issues a session token and redirects to `/play/[token]`
- Host PIN set in `NEXT_PUBLIC_HOST_PIN` environment variable

**Game state shape** (as implemented in `lib/game.types.ts`)

```ts
type Player = {
  id: string;
  character: string;        // "Mario"
  realName: string;         // "Mia"
  color: string;
  stars: number;
  coins: number;
  items: ItemId[];
  space: number | null;     // null = not yet placed
};

type GameState = {
  phase: 'lobby' | 'playing' | 'minigame' | 'finished';
  round: number;            // 1–8
  turnOrder: string[];      // player ids
  turnIndex: number;
  starSpot: 1 | 2 | 3 | 4;
  players: Record<string, Player>;
  pendingQueue: PendingStep[];  // FIFO: star offer, shop(s), space effect, deathroll, etc.
  processedActionIds: string[]; // idempotency guard
  log: LogEntry[];
};

type GameStore = {
  current: GameState;
  history: GameState[];     // undo stack, max undoLimit entries
};
```

**Actions**

`join`, `startGame`, `enterSpace`, `answerPending`, `useItem`, `hostAdjust`, `moveStar`, `payMinigame`, `nextRound`, `skipTurn`, `undo`

Every action carries a unique `id`; the server ignores repeats. Undo restores the state before the last action, for up to 30 steps.

**Config file** (`companion-app/lib/game.config.ts`)

All amounts, item data, event lists, character names, and game settings live here. Never hardcode them in components.

---

## 14. Build phases

| Phase | Done when | Status |
|---|---|---|
| 1. Game logic | Tests cover every space type, all forks, passing each Star spot, coins never below 0, Deathroll state machine, Bowser wheel, repeated actions and undo | ✅ Done — 86/86 tests passing |
| 2. Database and API | Two browsers stay in sync and a server restart keeps the game state | — |
| 3. Player screens | A full turn works on a 390 × 844 phone for every space type | — |
| 4. Host dashboard | The host can correct any mistake without touching the code | — |
| 5. Overview | Matches `design/overview.png` and fits 1920 × 1080 without scrolling | — |
| 6. Party test | A full game finishes without a wrong total | — |

---

## 15. Not included

User accounts, an on-screen board or die, digital minigames, sound, more than one game at a time, QR codes on board spaces.
