# Mario Party NYE: full game concept (context for Claude Code)

Exported 20 Dec 2026 from the concept doc (source of truth: https://claude.ai/artifact/Lh7papW1kSvKU17bCEnaK4), the host guide (https://claude.ai/artifact/67TGk7bcGj4MAwTpsDp8Sh) and the project notes. If anything here disagrees with the concept doc, the doc wins.

## How to use this file (for Claude in VS Code)

- This is a real-life, tabletop Mario Party-style game for Mia's New Year's Eve party on **31 Dec 2026**: 11 players, 8 rounds from 20:00, a midnight special event, winner around 00:35.
- Mia is building the companion app **herself, step by step, with Claude as a guide**. Explain, review and help when she is stuck, and **ask before writing any code**. Show setup proposals before making changes.
- Board artwork must be original: no Nintendo artwork. The board stays editable in Canva and printable at A1.

## Current status (20 Dec 2026)

| Step | State |
| --- | --- |
| 1. Schedule and game length | Done |
| 2. App scope | Done (items and shop later moved to must-have, see below) |
| 3. Board layout and print file | **Parked by Mia on 19 Dec.** Board v2 (A1 PDF/SVG) exists; final Canva edits and print order still open. Print needed before shops close 24 Dec (planned ~21 Dec) |
| 4. Economy and Star price | Done: Star 20, start 15, minigame +10/+7/+5, others +3 |
| 5. Items and shop | Done: virtual in the app, shop when passing |
| 6. Minigames | Done: Mia's 11 games, random pick by app, no repeats |
| 7. Events, duels, Bowser, secret QR | Done |
| 8. Characters and costumes | Drafted. **Open: how players get their characters** (recommendation: assign in advance, first come first served). Guests need to know by ~22 Dec if they plan costumes |
| 9. Final round, host guide, test | Drafted. 3 bonus Stars decided. Midnight event and round 8 double are optional (only if time). Host guide written. Test run planned 27–29 Dec |

### Changes that supersede older text below

- **Items and shop are now app must-haves** (19 Dec). Shop and items are virtual: scan the Shop QR code, buy in the app, items kept in the app inventory; Item spaces give a random weighted item in the app. Older lines saying "physical item cards" or "items nice-to-have" are out of date.
- Mia declined a paper backup for the app.

### Open items and deadlines

- Board: final Canva edits and print order (deadline ~21 Dec, must be before 24 Dec).
- Character assignment method (needed ~22 Dec for costumes).
- App: working by ~26 Dec for the 27–29 Dec test run.
- Lucky space odds are an assumption by Claude, not yet confirmed by Mia: 6 in 10 gives 5–10 coins, 4 in 10 gives an item.

## Companion app build plan

- **Stack:** Next.js on Vercel, Supabase (Postgres) database. Mia already has Vercel and Supabase accounts and built a similar app before. No GitHub repo yet.
- **Access:** players use secret personal links (no login); hosts sign in with a Game Master or Operator PIN.
- **Must-haves:** player links with coins and Stars; QR scanning (Star, Shop, Event, Duel, Bowser, Item, Lucky spaces and secret codes); shop, items and inventory; minigame admin with random picker (no repeats); full-screen TV leaderboard; admin corrections with history.
- **Approach (chosen 20 Dec):** build fresh, step by step. Mia writes and runs each piece; Claude explains, reviews and helps. A v0.1 draft (`companion-app/party-board-app-v0.1.zip` in the project files) exists only as an answer key: it used `DATABASE_URL` (Supabase transaction pooler) via postgres.js, all game logic server-side in one locked transaction per action, QR codes as `/q/S<space>` for all 38 spaces plus 5 random secret codes, and rules in `lib/config.ts`.
- **Planned build order:**
  1. Setup (Next.js, Supabase, Vercel deploy)
  2. Database tables
  3. Player page
  4. TV leaderboard
  5. Host page
  6. QR scanning and landing on spaces
  7. Shops and items
  8. Minigames
  9. Events, duels, Bowser and secret codes
  10. QR printing and test

---

# Part 1: Concept doc

### Finalization path

Work through these in order; each step settles the inputs for the next. Tick a step once its decisions are logged below.

- [x] **1. Evening schedule and game length**

  Done: 8 classic rounds with a 1–10 die, starting 20:00, midnight special event, final results around 00:35. See Evening schedule under Concept.
- [x] **2. App scope for 17 days**

  Done: built by the organizer with Claude. Must-haves are personal links with coins and Stars, QR scanning, minigame admin and the TV leaderboard. Items and shop purchases are nice-to-have; until built, items are handled as physical cards. No fallback planned. See App scope under Concept.
- [ ] **3. Board layout and print file**

  Rules decided and a full 38-space route drafted (see Route under Concept). Route accepted for now. Board artwork v2 (branching network) made as an A1 PDF and SVG for editing in Canva. Remaining: final edits in Canva, print order by about 21 Dec.
- [x] **4. Coin economy and Star price**

  Done: the Star costs 20 coins, players start with 15, and everyone outside the minigame top 3 gets +3. A 3,000-game simulation on board v2 gives about 9 Stars bought per game, a winner with about 2 Stars, and the first Stars bought in rounds 1–2. Players still tie on Stars in about two thirds of games, so end-of-game bonus Stars (step 9) matter.
- [x] **5. Items and shop**

  Done: 8 items priced 3–8 coins, hand limit 3, Shop 1 sells movement and Shop 2 attacks. Shops and items are in the app; players can shop when passing. See Items and shop under Concept.
- [x] **6. Minigames**

  Done: Mia’s 11 games, picked at random by the app each round (no repeats), with team rules, rewards and prep. See Minigames under Concept.
- [x] **7. Events, duels, Bowser and secret rewards**

  Done: 5 themed Event spaces, Duels with a dice stake and Deathroll, Bowser asleep in rounds 1–4 then a 6-event wheel, and 5 secret QR codes. See Events, duels and Bowser under Concept.
- [ ] **8. Characters and costumes**

  11 characters, how players pick them, token design.
- [ ] **9. Final round, host guide and test**

  End-of-game bonuses, a one-page host guide, backup procedure, and a full test run with board and app.

### Decision log

Newest first. Every decision made while finalizing is added here with its date.

| Date | Area | Decision |
| --- | --- | --- |
| 19 Dec 2026 | App | Stack confirmed: Next.js on Vercel with a Supabase database, using Mia’s existing accounts. Players use secret personal links with no login; hosts sign in with a PIN |
| 19 Dec 2026 | End of game | Three bonus Stars revealed at 00:30: Minigame Star, Rich Star, Event Star; tied players all get one |
| 19 Dec 2026 | Events | Event, Duel, Bowser and secret QR rules adopted as drafted; Bowser strikes on every landing from round 5 |
| 19 Dec 2026 | Minigames | Mia’s 11 games adopted; the app picks one at random each round, no repeats; uneven pairs make one team of 3; each puzzle team gets its own copy |
| 19 Dec 2026 | App | Shop and items are virtual: scan the Shop QR code, buy in the app, items kept in the app inventory. Items and shop move to must-have |
| 19 Dec 2026 | Shop | Players can shop when passing a Shop, not only when landing |
| 19 Dec 2026 | Economy | Star price 20 coins (was 25), starting balance 15 (was 10), other minigame participants +3 (was +2) |
| 19 Dec 2026 | Board | Board parked for now; extra forks and final Canva edits to revisit later |
| 14 Dec 2026 | Board | Board redrawn as a network of paths: 2 forks, 2 merges, 3 lap routes (22, 27 or 28 spaces); spaces renumbered by area |
| 14 Dec 2026 | Board | Warp Pipe and Bowser Cannon jumps replaced by real branch paths (Warp Pipe path, Rainbow Road across the middle) |
| 14 Dec 2026 | Board | Board artwork made by Claude as an editable A1 PDF and SVG for Canva |
| 14 Dec 2026 | Board | Minigame spaces removed; replaced by Lucky, Item, Event and Red spaces |
| 14 Dec 2026 | Board | Passing Start gives nothing, as in the video games |
| 14 Dec 2026 | Stars | An empty Star location acts as a Blue space (+3 coins) |
| 14 Dec 2026 | Stars | The Star can be bought when passing its location, not only when landing |
| 14 Dec 2026 | App | No offline or paper fallback planned |
| 14 Dec 2026 | App | Items and shop in the app are nice-to-have; physical item cards until built |
| 14 Dec 2026 | App | Must-haves: player links with coins and Stars, QR scanning, minigame admin, TV leaderboard |
| 14 Dec 2026 | App | Built by the organizer with Claude's help |
| 14 Dec 2026 | Schedule | First round at 20:00; 8 rounds with breaks; winner announced about 00:35 |
| 14 Dec 2026 | Movement | 1–10 die, so players complete about one lap in 8 rounds |
| 14 Dec 2026 | Schedule | A midnight special event (bonus Star or coins) happens at the countdown |
| 14 Dec 2026 | Schedule | About 3 hours of play, not counting breaks |
| 14 Dec 2026 | Turns | Classic rounds: all 11 players roll and move, then one minigame for everyone |
| 14 Dec 2026 | Baseline | Concept v0.8 adopted as the starting point: 38 spaces, five areas, four Star locations, one moving Star, €50 board budget, Next.js + Supabase PWA |

### Concept

A real-life Mario Party for about 11 friends on New Year's Eve: a printed tabletop board, a phone app for coins and items, physical minigames, and Stars to collect. Most Stars wins; coins break ties. Everyone plays, including the organizer.

#### Core loop (provisional)

1. A player rolls the die and moves.
2. The player resolves the space they land on.
3. Items, shops or special events are resolved if applicable.
4. A minigame may be played by everyone or selected players.
5. Results and coin rewards are entered in the app.
6. The next player takes their turn.

In each round all 11 players roll a 1–10 die and move in turn, then everyone plays one minigame. A round takes about 22 minutes; 8 rounds give about 3 hours of play and move each player roughly 44 spaces, about one lap.

#### Evening schedule

| Time | Block |
| --- | --- |
| 19:30 | Arrival, character pick, phones linked to the app |
| 20:00 | Rounds 1–3 |
| 21:10 | Dinner break |
| 21:45 | Rounds 4–5 |
| 22:30 | Short break |
| 22:45 | Rounds 6–7 |
| 23:30 | Drinks break |
| 23:50 | Midnight special event, countdown at 00:00 |
| 00:10 | Round 8 (final round) |
| 00:35 | Final results and winner |

#### Economy

| Action | Coins |
| --- | --- |
| Starting balance | 15 |
| Blue space | +3 |
| Red space | −3 |
| Minigame 1st / 2nd / 3rd | +10 / +7 / +5 |
| Other minigame participants | +3 |
| Star purchase | 20 |

#### Board

Printed board about 70 × 50 cm (A1 poster), mounted on cardboard or foam board, with a winding route of 38 numbered spaces, clear arrows, and icons readable from around the table.

| Area | Spaces | Features |
| --- | --- | --- |
| Mushroom Kingdom | 1–9 | Start, first shop, Star 1 (space 6), Warp Pipe path |
| Yoshi's Island | 10–16 | Items and events, Star 2 (space 15) |
| Boo's Haunted Mansion | 17–23 | Duel, events, Star 3 (space 21) |
| Bowser's Castle | 24–30 | Bowser space, duel, second shop |
| Rainbow Road | 31–38 | Shortcut across the middle, Lucky space, Star 4 (space 36) |

| Space type | Count |
| --- | --- |
| Blue — gain 3 coins | 10 |
| Red — lose 3 coins | 6 |
| Item — receive an item | 6 |
| Event | 5 |
| Lucky — random bonus coins or item | 2 |
| Duel | 2 |
| Shop | 2 |
| Star | 4 |
| Bowser special | 1 |
| **Total** | **38** |

There are no Minigame spaces: every round already ends with a minigame for everyone.

##### Route network, spaces 1–38

The board is a network of six one-way paths, joined at two forks and two merges, like the video game boards. Everyone passes the top path (Boo's Haunted Mansion and Bowser's Castle) on every lap; below it, players choose between three ways round.

| Path | Spaces | Runs | Lap via this route |
| --- | --- | --- | --- |
| Mushroom path | 1–7 | Left fork, down and along the bottom to the bottom fork | Long route: 1–7, then Island path |
| Warp Pipe path | 8–9 | Bottom fork up to the middle merge | Middle route: 1–7, 8–9, 35–38 |
| Island path | 10–16 | Bottom fork, along the bottom and up the right side | Part of the long route |
| Top path | 17–30 | Right merge, over the top, down to the left fork | Every lap |
| Rainbow Road, west | 31–34 | Left fork across to the middle merge | Short route: 31–38 |
| Rainbow Road, east | 35–38 | Middle merge to the right merge | Middle and short routes |

A lap is 22 spaces on the short route, 27 on the middle route and 28 on the long route. Players start at the bottom-left corner of the Mushroom path, between spaces 3 and 4.

| Fork | After space | Choices |
| --- | --- | --- |
| Left fork | 30 | Down to space 1 (Mushroom path) or right to space 31 (Rainbow Road) |
| Bottom fork | 7 | Up to space 8 (Warp Pipe path) or right to space 10 (Island path) |

| Space | Area | Path | Type |
| --- | --- | --- | --- |
| 1 | Mushroom Kingdom | Mushroom path | Blue |
| 2 | Mushroom Kingdom | Mushroom path | Shop |
| 3 | Mushroom Kingdom | Mushroom path | Item |
| 4 | Mushroom Kingdom | Mushroom path | Blue |
| 5 | Mushroom Kingdom | Mushroom path | Red |
| 6 | Mushroom Kingdom | Mushroom path | Star 1 |
| 7 | Mushroom Kingdom | Mushroom path | Lucky |
| 8 | Mushroom Kingdom | Warp Pipe path | Blue |
| 9 | Mushroom Kingdom | Warp Pipe path | Item |
| 10 | Yoshi's Island | Island path | Blue |
| 11 | Yoshi's Island | Island path | Item |
| 12 | Yoshi's Island | Island path | Event |
| 13 | Yoshi's Island | Island path | Blue |
| 14 | Yoshi's Island | Island path | Red |
| 15 | Yoshi's Island | Island path | Star 2 |
| 16 | Yoshi's Island | Island path | Blue |
| 17 | Boo's Haunted Mansion | Top path | Event |
| 18 | Boo's Haunted Mansion | Top path | Duel |
| 19 | Boo's Haunted Mansion | Top path | Red |
| 20 | Boo's Haunted Mansion | Top path | Blue |
| 21 | Boo's Haunted Mansion | Top path | Star 3 |
| 22 | Boo's Haunted Mansion | Top path | Event |
| 23 | Boo's Haunted Mansion | Top path | Item |
| 24 | Bowser's Castle | Top path | Red |
| 25 | Bowser's Castle | Top path | Item |
| 26 | Bowser's Castle | Top path | Bowser special |
| 27 | Bowser's Castle | Top path | Red |
| 28 | Bowser's Castle | Top path | Duel |
| 29 | Bowser's Castle | Top path | Shop |
| 30 | Bowser's Castle | Top path | Blue |
| 31 | Rainbow Road | Rainbow Road, west | Blue |
| 32 | Rainbow Road | Rainbow Road, west | Item |
| 33 | Rainbow Road | Rainbow Road, west | Red |
| 34 | Rainbow Road | Rainbow Road, west | Event |
| 35 | Rainbow Road | Rainbow Road, east | Blue |
| 36 | Rainbow Road | Rainbow Road, east | Star 4 |
| 37 | Rainbow Road | Rainbow Road, east | Lucky |
| 38 | Rainbow Road | Rainbow Road, east | Event |

#### Moving Star

- One Star is active at a time, at one of the four Star locations.
- A player landing on or passing the active location may stop, buy it for 20 coins, then finish the move.
- After a purchase, the Star moves at random to one of the other three locations; the app announces it and shows the active location.
- Bought Star pieces stay with the player as a visible count; a separate marker shows the active location on the board.

#### Physical pieces and budget

| Component | Estimate |
| --- | --- |
| Printed board | €10–15 |
| Backing and mounting | €3–5 |
| 11 player tokens | €5–8 |
| Large die | €2–4 |
| Star collectibles | €3–5 |
| Mystery blocks and props | €2–3 |
| QR labels and finishing | €2 |
| **Total** | **€27–42** (max €50) |

No elaborate terrain or large handmade buildings.

#### Items and shop (proposed, step 5)

Items live in the app. Players buy them by scanning a Shop’s QR code and choosing in the app, and keep them in their app inventory. A player holds at most 3 and plays at most 1 per turn, before rolling. Prices are low because a player earns only about 3–4 coins a round and a Star costs 20.

| Item | Effect | Price (coins) | Sold at | Item space odds (of 30) |
| --- | --- | --- | --- | --- |
| Mushroom | Move 3 extra spaces | 3 | Shop 1 | 6 |
| Banana | Place on any space within 5 of you; the next player to land on or pass it loses 5 coins | 3 | Shop 1 | 4 |
| Super Shield | Cancel one Shell, Boo Bell, Banana or Warp Card played on you | 4 | Both shops | 4 |
| Golden Mushroom | Move 6 extra spaces | 5 | Both shops | 3 |
| Shell | One player of your choice loses 5 coins | 5 | Shop 2 | 5 |
| Custom Dice | Choose your roll from 1–10 | 6 | Shop 1 | 3 |
| Warp Card | Swap board positions with a player of your choice | 6 | Shop 2 | 3 |
| Boo Bell | Steal up to 8 coins from a player of your choice | 8 | Shop 2 | 2 |

Shop 1 (space 2, Mushroom Kingdom) sells movement and defence. Shop 2 (space 29, Bowser’s Castle) sells attacks. As with the Star, a player can stop at a Shop when passing it, buy, then finish the move. An Item space gives a random item in the app, using the odds column: a Mushroom comes up 6 times in 30, a Boo Bell 2 times in 30. Shops never run out.

#### Minigames

Physical, quick to explain, playable by about 11 people, solo or in teams. Admin flow in the app: select a game, show instructions, equipment and duration, play, enter rankings, award coins, save the result.

Mia’s list: 11 games for 8 rounds, the midnight event and spares. All fit in one living room.

| Game | Format | How it works | Prep and equipment |
| --- | --- | --- | --- |
| Krillion puffer fish | Solo, on phones | Everyone plays in our own room on their phone; ranking from the game | Create the room; everyone has the app |
| Guess the quote | Solo quiz | Guess which guest a quote or description is about | Collect a quote or description per guest beforehand |
| TV clip quiz | Solo quiz | Guess the show or film from a short clip | Clip list, TV or laptop |
| Zoomed-in photo | Solo quiz | Guess which guest is in a zoomed-in photo | One zoomed photo per guest |
| Happy New Year scramble | Solo | Make as many words as possible from the letters of HAPPY NEW YEAR | Paper, pens, timer |
| Blindfold cup crush | Solo | Blindfolded, find and crush a cup on the floor; fastest wins | Blindfolds, plastic cups |
| Cup head battle | Solo, last one standing | Everyone balances a cup on their head and tries to knock off the others’ | Plastic cups |
| Candle and plate | Teams of 2 | One holds a candle, the other blows it out with a paper plate held in the mouth | Candles, lighter, paper plates |
| Bottle reach | Teams of 3 | One player places a bottle as far away as possible while two teammates hold them | 1 bottle per team, tape for the start line |
| Cup blow | 2 teams | Blow a cup across the table to the other team’s side | Table, plastic cups |
| Puzzle relay | 2 teams | Teammates take turns making one move each on a puzzle; fastest team wins | Puzzle |

Rewards: solo games pay +10 / +7 / +5 to the top 3 and +3 to everyone else. In games for pairs and teams of 3, each member of the 1st, 2nd and 3rd team gets +10, +7 or +5, and everyone else +3. Games for 2 teams pay +7 to each winner and +3 to each loser.

Game choice: each round, the app picks one game at random from the 11, never repeating, so 3 games stay unplayed. Uneven teams: pair games use 4 pairs and 1 team of 3. Puzzle relay: each team gets its own copy of the same puzzle.

Bottle reach: 3 teams of 3 and 1 pair; the pair plays with one holder.

#### Events, duels and Bowser

Every special space has a QR code; scanning it makes the app run the outcome, so the host only reads it out.

##### Event spaces

Each Event space has its own event, matching its area.

| Space | Event | What happens |
| --- | --- | --- |
| 12, Yoshi’s Island | Yoshi’s Egg | The app cracks an egg: +5 coins (5 in 10), a random item (3 in 10) or nothing (2 in 10) |
| 17, Boo’s Haunted Mansion | Boo’s Bargain | Optional: pay 5 coins to steal up to 10 coins from a player, or 35 coins to steal a Star |
| 22, Boo’s Haunted Mansion | Haunted Mirror | Swap places on the board with a random player |
| 34, Rainbow Road | Star Shuffle | The active Star moves to a random other location |
| 38, Rainbow Road | Shooting Star | Every other player gives you 1 coin (10 coins) |

##### Duel spaces (18 and 28)

1. The player who lands picks an opponent.
2. The app rolls a 1–10 die: the stake is that many coins × 2, capped at what the poorer player has.
3. They play Deathroll in the app: take turns rolling 1–100, then 1 to the last number rolled. Whoever rolls a 1 loses.
4. The loser pays the stake to the winner.

If the app version isn’t ready: rock, paper, scissors, best of 3.

##### Bowser space (26)

In the video games, Bowser strikes every time someone lands, not just the first time. Proposal: in rounds 1–4 Bowser is asleep and the space costs 5 coins. From round 5, every landing spins the Bowser wheel in the app:

| Bowser event | What happens | Chance |
| --- | --- | --- |
| Bowser’s Toll | The player loses half their coins | 2 in 10 |
| Star Grab | The player loses 1 Star; with no Star, 20 coins | 1 in 10 |
| Bowser Tax | Every player loses 5 coins | 2 in 10 |
| Bowser Revolution | All coins are pooled and shared out equally | 1 in 10 |
| Bowser’s Challenge | The player plays a 1-minute challenge the host picks: win +10, lose −10 | 2 in 10 |
| Fake Gift | Bowser gives 1 coin and laughs | 2 in 10 |

##### Secret QR codes

Hide 5 QR codes around the living room (under a coaster, behind a picture). The first player to scan each gets a reward: 3 give +5 coins, 1 gives a random item and 1 gives a Golden Mushroom. Players may hunt only during breaks.

#### Characters and costumes (proposed, step 8)

Each player is one character, with no special powers, as in the classic games. The character’s colour carries through to the costume, the token and the app.

| Character | Colour | Easy costume idea |
| --- | --- | --- |
| Mario | Red | Red cap, moustache |
| Luigi | Green | Green cap, moustache |
| Peach | Pink | Crown, pink top |
| Daisy | Orange | Crown, orange or yellow top |
| Rosalina | Light blue | Star wand, light blue top |
| Yoshi | Light green | Green hoodie, white belly patch |
| Toad | White and red | Red-spotted white hat |
| Wario | Yellow | Yellow cap, zigzag moustache |
| Waluigi | Purple | Purple cap, thin moustache |
| Donkey Kong | Brown | Red tie |
| Boo | White | White shirt, tongue out |
| Spare: Toadette, Koopa Troopa, Shy Guy | Pink, green, red | Pigtails hat, shell backpack, white mask |

Costumes: one accessory in the character’s colour is enough; full costumes are welcome.

Tokens: printed standees (character picture on card, about 4 cm tall) in a coloured base or on a bottle cap, within the €5–8 budget. The pictures can be added to the print order with the board.

In the app: each player’s character name, colour and picture show on their home screen and on the TV leaderboard.

#### Midnight, final round and test (step 9; midnight and round 8 extras optional, only if time allows)

##### Midnight special event (23:50)

The app announces Midnight Madness before the countdown: the player in last place gets 10 coins, and a second Star appears for round 8, so two Stars are active in the final round.

##### Final round (round 8)

Blue and Red spaces count double (+6 / −6). The TV leaderboard hides the Star count during round 8 to keep the suspense.

##### Bonus Stars (00:30)

After round 8 the app reveals three bonus Stars, one by one:

| Bonus Star | Goes to |
| --- | --- |
| Minigame Star | Most coins won in minigames |
| Rich Star | Highest coin balance at any point in the game |
| Event Star | Most landings on Event, Duel and Bowser spaces |

Tied players all get the bonus Star. Then the final leaderboard and the winner, about 00:35.

##### Host guide (written: Mario Party NYE host guide, https://claude.ai/artifact/67TGk7bcGj4MAwTpsDp8Sh)

1. Setup checklist: board, die, tokens, QR codes stuck on, phones linked, TV leaderboard on.
2. A turn in 5 steps: roll, move, buy the Star or shop if passing, land, scan the space.
3. Space cheat sheet: what each space does.
4. Minigame flow: app picks the game, read rules, play, enter ranking.
5. Fixes: how an admin corrects coins or Stars in the app.

##### Test run

About 27–29 Dec with 2–3 people: play 2 rounds on the printed board with the real app, scan every QR code type once, and run one minigame, one duel and one Bowser spin. No paper backup is planned; if the app fails, admins correct balances afterwards.

#### Companion app

A mobile-first PWA opened from a personal link per player.

##### App scope for 31 Dec

| Feature | Priority |
| --- | --- |
| Personal player links, coins and Stars, admin awards | Must-have |
| QR scanning (Star, Shop, Event, Secret) | Must-have |
| Minigame admin and results, with a random game picker (no repeats) | Must-have |
| Full-screen TV leaderboard | Must-have |
| Items, inventory and shop purchases | Must-have: the Shop is in the app, opened by scanning its QR code |
| Statistics and extras | Nice-to-have |

- **Player view:** home (coins, Stars, character, position), inventory, leaderboard, activity history, QR scanner. Read-only balances.
- **Game Master:** full access, players, admins, settings, economy, items, events, QR codes.
- **Game Operator:** runs minigames, enters results, awards coins, triggers events.
- **QR codes:** Star (one-time claims), Shop, Event, Secret. QR codes identify places or objects, not permissions; the server validates every action.
- **Leaderboard:** Stars first, coins as tie-breaker; full-screen view for a TV or laptop.
- **Stack:** Next.js, Supabase (database and auth), Vercel, browser camera for QR.
- **Requirements:** role-based access, server-side validation, atomic purchases and Star claims, duplicate-QR protection, audit history, admin corrections, backups. Stable internet assumed.

#### End of game

1. Stop board movement.
2. Resolve final events and bonuses.
3. Confirm Star and coin totals.
4. Show the final leaderboard.
5. Announce the winner.

---

# Part 2: Host guide


8 rounds from 20:00, winner around 00:35. Most Stars wins; coins break ties. The app does the maths; the host keeps the game moving.

### Setup before 19:30

- [ ] Board on the table, QR codes stuck on every Star, Shop, Event, Duel, Bowser and Item space
- [ ] 5 secret QR codes hidden around the living room
- [ ] 1–10 die, 11 tokens, Star marker on the starting Star location
- [ ] App: game reset, Star 20 coins, everyone on 15 coins
- [ ] TV showing the leaderboard
- [ ] Minigame kit ready: cups, blindfolds, candles, paper plates, bottles, 2 puzzles, pens and paper
- [ ] Quiz content loaded: quotes, TV clips, zoomed photos

At arrival: everyone opens their personal link, checks their character, and puts their token between spaces 3 and 4.

### A round

Each player in turn:

1. Optional: play 1 item from the app (hand limit 3).
2. Roll the 1–10 die and move. At a fork, the player picks the path.
3. Passing the active Star: may stop, pay 20 coins, take the Star, then finish the move. The Star then jumps to another location (the app shows where).
4. Passing a Shop: may stop, scan its QR code, buy in the app, then finish the move.
5. Land and scan the space’s QR code; the app applies the result.

When all 11 have moved: the app picks a minigame at random (no repeats). Read the rules, play, enter the ranking in the app. Solo games pay +10 / +7 / +5 to the top 3, +3 to everyone else. Pair and trio games pay the same per member by team rank. Two-team games pay +7 per winner, +3 per loser.

Uneven teams: pair games use one team of 3; Bottle reach has 3 teams of 3 and 1 pair with one holder.

### Spaces

| Space | What happens |
| --- | --- |
| Blue | +3 coins |
| Red | −3 coins |
| Item | Random item in the app |
| Lucky | Bonus coins or an item |
| Star (no Star there) | Counts as Blue, +3 |
| Shop | Scan and buy; Shop 1 movement and defence, Shop 2 attacks |
| Event 12 Yoshi’s Egg | +5 coins, an item or nothing |
| Event 17 Boo’s Bargain | Optional: 5 coins to steal up to 10 coins, or 35 coins to steal a Star |
| Event 22 Haunted Mirror | Swap places with a random player |
| Event 34 Star Shuffle | The Star moves to another location |
| Event 38 Shooting Star | Every other player gives you 1 coin |
| Duel 18, 28 | See below |
| Bowser 26 | Rounds 1–4: −5 coins. From round 5: spin the Bowser wheel |

### Duel, Bowser and the ending

**Duel:** the player picks an opponent. The app rolls the stake (die × 2 coins, capped at the poorer player’s coins). They play Deathroll in the app: roll 1–100, then 1 to the last roll; rolling a 1 loses. Loser pays the winner. Backup: rock, paper, scissors, best of 3.

**Bowser wheel (from round 5, every landing):** lose half your coins, lose 1 Star (or 20 coins), everyone loses 5, all coins shared equally, a 1-minute challenge (+10 or −10), or a fake gift of 1 coin.

**Schedule:** rounds 1–3 at 20:00, dinner 21:10, rounds 4–5 at 21:45, break 22:30, rounds 6–7 at 22:45, drinks 23:30, midnight event 23:50, countdown 00:00, round 8 at 00:10. Secret QR codes may be hunted only during breaks.

**Ending (about 00:30):** stop moving, reveal the three bonus Stars one by one (Minigame Star, Rich Star, Event Star; ties all get one), show the final leaderboard, announce the winner.

Optional if time allows: last place gets 10 coins at midnight and a second Star appears for round 8; Blue and Red count double in round 8.

### Fixes

- **Wrong coins or Stars:** an admin corrects the balance in the app; the history shows what happened.
- **QR code won’t scan:** the admin applies the space’s result by hand in the app.
- **App or Wi-Fi down:** write down each player’s space and result on paper, then enter it once the app is back.
- **Dispute:** the host decides, and the game moves on.
- **Running late:** drop a break, or skip the round 8 extras.
