# Race to Midnight — concept and build reference

Race to Midnight is the companion app for a real-life party board game on **New Year's Eve 31 Dec 2026**. 11 players move tokens on a printed A1 board. The app replaces paper scorekeeping: it tracks each player's **coins, items and Stars**, and applies the result of every space.

The player with the most Stars wins. Coins break ties.

**Must be ready for a full test by 28 December 2026.** Reliability matters more than extra features.

---

## 0. Picking up on a new device

1. `git clone git@github.com:maiilow/mario-party-irl.git && cd mario-party-irl/companion-app`
2. `npm install`
3. Copy `.env.local.example` → `.env.local` and fill in the five values (see below). The Supabase database is already set up — **do not run the migration script again**.
4. `npm run dev` → open `http://localhost:3000`

**`.env.local` values** (all from Supabase → Project Settings → API):

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | "Publishable key" (the anon/public key) |
| `SUPABASE_SERVICE_KEY` | "Secret key" — server only, never commit |
| `HOST_PIN` | Anything short and phone-typeable, e.g. `mario2026` |
| `PARTY_PASSWORD` | The guests' password (not from Supabase): short and phone-typeable. Without it, guest pages need the host PIN |

---

## 1. Settings and roster

**Confirmed**

| Setting | Value |
|---|---|
| Players | 10, with Mario-universe character names and real name in brackets (e.g. "Mario (Mia)") |
| Guests | Joe, Kevin, Khoa, Kidus, Lukas, Manu, Phuong, Sandrine, Khanh, Quynh (`GUESTS` in config). Players pick their name from this list when they join |
| Rounds | 8 |
| Starting coins | 15 |
| Die | 1–10, physical. The app does not roll the die |
| Spaces | 60, numbered on the board. Players type the number they landed on. No QR codes on spaces |
| Coins space / Lose coins space | +3 / −3 |
| Star price | 20 coins |
| Minigame payouts | Set per game (see §10). Most games: 1st +10 / 2nd +7 / 3rd +5 / others +3 |
| Item limit | 3 per player |
| Lucky space | One random bonus: +5 coins (5 in 10), +10 coins (3 in 10) or a random item (2 in 10) |
| VS space | 1 vs 1 battle; the challenged player picks the battle (see §8) |
| Event space | 5 specific named events drawn at random (see §7) |
| Bowser space | Asleep rounds 1–4 (−5 coins); Bowser wheel from round 5 (see §9) |
| Star after purchase | Moves to a random different spot |
| Who can correct values | Only the host, via `/host` |

**Character roster**

| Character | Player | Colour |
|---|---|---|
| Mario | — | Red `#E63946` |
| Luigi | — | Green `#2E9E4F` |
| Yoshi | — | Light green `#90D26D` |
| Toad | — | White/red `#FAFAFA` |
| Toadette | — | Hot pink `#E0457B` |
| Kirby | — | Light pink `#F7A8C8` |
| Koopa | — | Yellow `#F4D03F` |
| Goomba | — | Brown `#8B5A2B` |
| Shy Guy | — | Dark red `#9D0208` |
| Bob-Omb | — | Slate grey `#5C677D` |

Roster changed 29 Dec 2026 to the ten characters above (was Mario, Luigi, Peach, Daisy, Rosalina, Yoshi, Toad, Wario, Waluigi, Donkey Kong, Boo).

Costume idea: one accessory in the character's colour is enough. Players pick characters on the night; the host assigns in `game.config.ts` beforehand if costumes are planned.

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

## 3. Screens and routes

| Route | Device | Access | Status |
|---|---|---|---|
| `/` | Guests' phones: join (lobby), then sends you to your page | Party password | ✅ Built |
| `/display` | TV / projector, 16:9 | Party password | ✅ Built |
| `/rejoin`, `/submit` | Guests' phones | Party password | ✅ Built |
| `/materials` | Host | Host PIN | ✅ Built |
| `/login` | Any | Public | ✅ Built |
| `/play/[token]` | Player's phone | Anyone with the token | ✅ Built |
| `/play/[token]/enter` | Player's phone | Anyone with the token | ✅ Built |
| `/host` | Laptop / tablet | Host PIN | ✅ Built |

Before the game starts (`lobby`), `/` is the join screen: players pick a free character, type their name and land on their own `/play/<token>` page. The phone remembers the link, so reopening `/` shows "Open my page". Once the game has started, `/` sends a phone straight to its own page, or to `/rejoin` if it has no link for this game. The host sets the turn order and starts the game on `/host` (which links to the TV screen).

**Passwords (decided 27 Dec):** one party password for guests (`PARTY_PASSWORD`) and the host PIN (`HOST_PIN`), both env vars. `proxy.ts` sends a device that isn't signed in to `/login?next=…`, which asks for the party password, or for the host PIN on `/host` and `/materials`. The host PIN also opens every guest page. Capitals don't matter for the party password, and the field turns off auto-capitalise. A device stays signed in for `CONFIG.signInDays` (7) through an httpOnly cookie holding a salted hash, never the password; changing either env var signs everyone out. Player pages (`/play/<token>`) need no password, since the link is the secret. The QR code on the TV lobby is `/?key=<party password>`: scanning it signs the phone in and drops the key from the address. The guest APIs (`/api/join`, `/api/rejoin`, `/api/submit`, `/api/quiz/photo`) need the cookie too; `/api/state` and player actions don't. `player_sessions` has RLS on with no policies (27 Dec), so the public key can't read player links.

### `/display` — Lobby (TV screen, before the game)
- Fits one screen (no scrolling). Title on one line with "N of 10 joined" beside it; underneath, small: "Join on your phone: scan the code or open <this site's address>"
- One large card per guest (`GUESTS`, 5 × 2, filling most of the screen): photo, name and character once joined; dimmed with "not joined yet" until then. Nothing to tap
- "Scan to join" QR code beside the cards, pointing at `/` on this site (drawn in the browser with `qrcode.react`); hidden once all 10 have joined

### `/display` — Screen size and full screen (29 Dec)
- The public screen is now a computer screen at 1920 × 1080, not a TV. Every `/display` screen is laid out for a 1280 × 720 view and zoomed to fit the window (1.5× at 1920 × 1080; CSS `zoom`, `app/display/DisplayFrame.tsx`), so photos, text, the QR code and the Bowser wheel all grow together. Code that measures the screen (the flying bonus Star, cards sliding to a new rank) divides by `displayZoom()`
- "⛶ Full screen" button in the bottom-left corner; hidden while full screen (Esc leaves it)

### `/display` — Sound (27 Dec)
- Synthesised in the browser (Web Audio, `lib/sound.ts`): no sound files, nothing borrowed
- Plays for the big moments only: the Star moves (a "got it!" jingle instead when someone buys it), each bonus Star landing on a card (small and short, as five come in a row), the winner's crown (a full fanfare), a minigame is drawn (one small ding; also a ding for each Stadt Land Fluss letter), the round 5 / round 8 announcement, the Bowser wheel (a click per slice edge, slowing with the wheel, then a sting when it stops), a quiz answer revealed, each popup for an event with more than one player (30 Dec: a swoop and a two-note hit, `playBigEvent`). Never for what is already on screen when the page opens (`app/display/SoundCues.tsx`)
- Off until someone taps "🔇 Tap for sound" in the bottom-right corner (browsers need a tap); the TV remembers it, but after a reload the browser may need the tap again ("Tap to turn sound back on"). Once on it shows a faint 🔊 that turns it off. Loudness `CONFIG.tvSoundVolume`, plus the TV's own volume

### `/display` — Overview (TV screen, during the game)
- Ranked scoreboard for all players: Stars ⭐, coins 🪙, item count 🎒
- Each card shows the player's space (30 Dec): "📍 7" (just the number, also on the phones' Scores tab), "Start" before the first move; hidden at the end of the game, like the items
- Top 3 get larger featured cards; ranks 4–11 in a compact two-column grid
- **Events with more than one player (30 Dec):** everything that touches more than the active player pops up in the middle of the screen for 10 s (log lines marked `big`; the other phones pop it up too): Shell, Boo Bell, Warp Card, Reverse Mushroom on someone else, Super Shield block, Haunted Mirror, Boo's Bargain steals, Shooting Star, and every VS battle result or tie (a challenge has no popup: the pink banner at the top of the screen shows it until the battle is picked) (the Deathroll and quiz screens close when the battle ends). Each popup gets its full 10 s from when the screen is visible and has the update, one after another, so none is missed when an update comes late or the screen was a background tab (skipped only if over 2 minutes old). Bowser results and minigame payouts have their own screens (the wheel, the results). **Challenged (30 Dec):** the challenged player's phone switches to the Me tab, buzzes where the phone allows it (`navigator.vibrate`; iPhones don't), and shows "⚔️ You've been challenged!" with the challenger's photo and the stake; "Pick the battle" closes it, and the choice is right there. It replaced the older pink "X challenges you!" card, so the picked player gets one popup, not two
- **Just happened as cards (30 Dec):** each group of lines about one player is its own card, like the phones' Game history: photo and name in gold capitals on top, the lines below, coin changes in green or red on the right. Log lines write "1 Coin" and "2 Coins" (`coinCount`)
- **Layout (30 Dec, for a 2560 × 1440 screen):** while playing, the right sidebar takes a third of the width and the player cards are large (top 3 in a row, the rest in two columns); "Just happened" fills the sidebar's height, in larger text, with the oldest lines fading out at the bottom. Places 4 and below: photo 52, three lines: name and character; Stars, coins and space; and the items line. Every card (the top three too) has the items line: the items with their names, three items as "Items:" and the icons, "No items" in faint grey, so cards match in height; ten players fit. The turn card's next line reads "→ Khanh → Khoa". The top three cards have the photo beside the name and character (Stars, coins and space below, then the items line), so they take less height. The Star card ("Spot N, 20 coins") and "X is rolling, then …" sit side by side above it, so the log gets more height. During the minigame and at the end of the game the compact cards and the narrow sidebar come back, so the banners keep room
- Right sidebar: active Star spot and price, whose turn it is and the next two players, recent log entries (30 Dec: lines in a row about the same player are grouped under their photo and name, like the phones' Game history; shared helper `lib/logGroups.ts`)
- Readable from ~4 m; designed for 1920 × 1080. Updates live via Supabase Realtime.

### `/play/[token]` — Player home
- Two tabs at the bottom: **Me** (everything below) and **Board** (the printed board, zoom 1× or 2×, drag to move). A red dot on Me when it's your turn or a choice is waiting
- Header: avatar, real name, rank ("3rd of 11"), round pill
- Stats card: Stars and coins (coins animate up/down)
- Three item slots (name, effect, icon); empty slots shown as dashed outlines
- "ⓘ All items" next to "Your items" opens a list of every item: icon, price, effect and how to use it (not which shops sell it: players don't need that, decided 27 Dec). Everything comes from `ITEMS` in the config (27 Dec)
- Recent personal log entries with coin deltas
- **30 Dec:** a third tab **Scores** (every player ranked with Stars, coins, items and current space; the current player is highlighted). At the top of the tab (30 Dec), a switch between **👥 Players** (two columns, so ten players fit on one screen: rank, photo, name with the character underneath, Stars, coins, space, items; whose turn it is shows by the gold frame alone) and **📜 Game history**: every line of the TV log, newest first; lines in a row about the same player share one card (photo and name on top, lines in the order they happened), 8 cards at a time with "Show more". A spinning Bowser wheel's result, the bonus Stars and the winner stay hidden until the TV has shown them. History is grouped by turn under the landing line ("📍 Space 10 (VS battle)"), 5 turns at a time with "Show more". "↩ Undo my turn" and "Fix my space" (§4). Other players' news shows as a 3 s toast at the top; big events (attacks, steals) as a 5 s popup. A challenged player gets a full-screen alert and a vibration. During a Deathroll the other phones follow the rolls. The lander sees the Bowser wheel spin on their phone too. Shops show each item's full description
- "Enter my new space" CTA — only shown when it is this player's turn and no pending step is waiting

### `/play/[token]/enter` — Enter space
- Split layout: cream top (space preview) / dark navy bottom (numpad)
- As the player types, the top section live-previews the space colour, type name and description
- Numbers outside 1–60 cannot be confirmed; "Confirm" dispatches `enterSpace`
- No ⭐ key (30 Dec): Star spots are not steps, so they can't be entered
- Tabs at the bottom (27 Dec): **Enter space** (the numpad) and **Board** (the same board view as the player page, `BoardTab.tsx`). Switching to Board and back keeps the typed number. No Me tab: "‹ Back" at the top is the one way out

### `/host` — Host dashboard
- Behind the host PIN (`/login`, then a cookie); host actions are checked by that cookie (scripts may still send `pin` in the body)
- **🧪 Fill with test players** (lobby, 30 Dec, for testing the layout): every guest who hasn't joined joins with a free character (`/api/test-fill`, host only; one logged, undoable `join` each, with a player link)
- **Layout (30 Dec):** the header runs across the whole page; below it the player table takes 60% of the width with tall rows (40 px photos, large numbers, name and "Went home" on one line), and the right column (Star, minigame payout, latest changes) the other 40%, so the payout lanes hold all ten players without scrolling
- Full player table with − / + controls for Stars and coins (dispatches `hostAdjust`)
- Star location selector (buttons 1–4; dispatches `moveStar`)
- Draw minigame — once the round is over, the host taps "Draw minigame" and the app picks a random game not drawn before. It is shown on `/host`, `/` and every phone. Undo puts it back
- Minigame payout — pick the game (the drawn game is preselected), mark each player's place (or winning team, or catcher and number caught) and pay out (dispatches `payMinigame`). After paying out, a popup asks "Start round N?" (or "Finish the game?" after the last round)
- VS battle winner — when a quiz battle is running, tap the winner (dispatches `resolveVsBattle`)
- Undo and "Start next round" buttons
- "Reset game" (after a confirm) wipes everything back to an empty lobby. Everyone joins again with a new link; old links lead to the join screen. Undo brings the old game and its links back

---

## 4. Turn flow

1. The overview and the player's phone show whose turn it is.
2. The player may use one item, then rolls the physical die and moves their token on the board.
3. The player taps "Enter my new space" and types the space number on the numpad.
4. If the active Star lies on the route, the app offers it first (pending step: `starOffer`).
5. If a Shop lies on the route, the app offers a shop visit (pending step: `shop`).
6. The app applies the space effect (pending step: `applySpace`), shows the result and moves to the next player.
7. After the last player in a round, the host runs the minigame, enters the result and taps "Start next round".

Coins never go below 0. Turn order stays the same all game; the host can change it via `hostAdjust`.

**Player corrections (decided 30 Dec):**
- **↩ Undo my turn** (`undoMyTurn`): while nobody else has played since, the player can undo their whole turn (everything it did, including other players' changes) and go again. Logged ("X undid their turn and goes again"); the host can undo the undo.
- **Fix my space** (`fixMySpace`): after that, and until the player before them starts their next turn, the player can only move their token to another space: no effects, no coins. The host fixes coins by hand if needed. Refused during their own turn.
- Every landing adds a history line "X landed on space N (Type)"; the phone groups each turn under it.

**History wording (decided 30 Dec):** every log line reads "Label: Result" in Title Case, with "Coins", "Star", "Space" and "Spot" capitalised: "Landed on Space 5 (Lucky Space)", "Lucky Payout: +5 Coins", "Space: +3 Coins" (the coins for landing on a gift, Lucky, event, VS, shop or Star space), "Blue Space: +3 Coins", "Red Space: −3 Coins", "Gift: Mushroom", "Shop 3: Bought Custom Dice (−3 Coins)", "Star Bought: −20 Coins, Star Moves to Spot 1". A line about two players keeps both names, with the verb in lower case: "Shell: Kidus hit Khanh (−8 Coins)", "Deathroll: Kidus beat Khanh, +3 Coins". The phone popups use the same text. Space names for the landing line: `SPACE_LOG_NAME` in `lib/board-utils.ts`. The host's "Latest changes" puts the player's name in front of each line.

**Minigame (30 Dec):** the host can "🔀 Draw another game" before paying out (`redrawMinigame`; the old one goes back into the pool). A minigame pays out once per round. After payout the TV shows the places and coins for 15 s and the banner lists them; each phone shows the player's place and coins.

---

## 5. Board data

`board.json` is the only source for spaces, routes, shops and Star spots. Never retype or edit it by hand. There is a copy at `companion-app/lib/board.json` (used by the app) and at the repo root.

**The printed board** is `design/board.png` ("Race to Midnight", updated 26 Dec 2026, 6250×4419). It matches `board.json` exactly (all space types, forks, Star spots, 60 → 46 loop). Phones show a 3000 px copy, `companion-app/public/board.jpg`, on the Board tab. If the board picture changes, replace both and re-check it against `board.json`. On the print, Lucky spaces are blue with a clover, and the key calls space 15 "Count Down" (the app says "Bowser").

- `spaces[]`: `id`, `type`, `next` (one or two ids)
- `type`: `coins`, `loseCoins`, `event`, `lucky`, `gift`, `vs`, `shop`, `bowser`
- `starSpots[]`: each spot lies **between** `afterSpace` and `beforeSpace`. **A Star spot is not a step** (changed 30 Dec 2026, as in the real game; it was a step from 26 Dec): moving between `afterSpace` and `beforeSpace` (either way) passes the spot and offers the Star if it is the active one. Nobody can stand on a Star spot. An old position 101–104 (from games before 30 Dec) is read as the spot's `afterSpace`. `board.json` is unchanged

**60-space board, special space types**

| Type | Spaces |
|---|---|
| Gift | 2, 7, 18, 26, 43, 49, 57 |
| Lucky | 5, 12, 22, 32, 40, 47, 52, 59 |
| Event | 17, 23, 30, 39, 48, 54 |
| VS | 10, 36 |
| Shop | 35 (Shop 2), 51 (Shop 1), 58 (Shop 3) |
| Bowser | 15 |
| All others | `coins` or `loseCoins` |

**Star spots** (between two spaces, not a step)

| Spot | After space | Before space |
|---|---|---|
| 1 | 11 | 12 |
| 2 | 26 | 27 |
| 3 | 35 | 36 |
| 4 | 40 | 41 |

**Forks** (spaces with two `next` entries)

| After space | Choices |
|---|---|
| 3, 24, 47 | Space 4 or space 29 |
| 6 | Space 7 or space 25 |
| 8 | Space 9 or space 48 |
| 37 | Space 55 or space 38 |
| 60 | Loops back to space 46 |

**Shop assignments**

| Shop | Space | Items sold |
|---|---|---|
| Shop 1 | 51 | Mushroom, Super Shield, Custom Dice, Warp Card, Reverse Mushroom |
| Shop 2 | 35 | Mushroom, Golden Mushroom, Shell, Warp Card, Reverse Mushroom |
| Shop 3 | 58 | Golden Mushroom, Super Shield, Shell, Custom Dice, Boo Bell |

**Finding a passed Star:** list every route of 1–10 steps from the old space to the new one (more with a Mushroom, Golden Mushroom or Custom Dice; Star spots are not counted). If all routes cross the active Star, offer it automatically. If only some do, ask "Did you pass the Star?". If none do, skip. This runs in the reducer on the server.

---

**Coins for landing (decided 27 Dec):** landing with your own roll on a gift, Lucky, event, VS, shop or Star spot pays +3 coins (`CONFIG.landingCoins`, `LANDING_COINS_SPACES`) on top of what the space does, after everything else that move brings (purchases, the space's result, battles, a same-space battle). It is its own popup ("+3 coins for landing"). Blue spaces keep their +3; red and Bowser spaces pay nothing extra.

**Shops closed in the last round (decided 27 Dec):** in round 8 (`CONFIG.shopsClosedLastRound`) no shop opens, passed or landed on (landing still pays the +3); items already held can still be used. The round-8 announcement says so (`RULE_CHANGES`), and the numpad shows "Closed in the last round".

## 6. Items

| Item | Price | Effect | Sold at | Gift weight |
|---|---|---|---|---|
| Mushroom | 3 | Use any time on your turn: move 3 extra spaces | Shops 1 and 2 | 6 |
| Super Shield | 4 | Cancel one Shell, Boo Bell, Warp Card or Reverse Mushroom used on you, then it is used up | Shops 1 and 3 | 4 |
| Golden Mushroom | 6 | Throw the dice 2 times (up to 20 steps) | Shops 2 and 3 | 3 |
| Shell | 5 | One player of your choice loses 8 coins | Shops 2 and 3 | 5 |
| Custom Dice | 3 | Choose your roll from 1–10 | Shops 1 and 3 | 3 |
| Warp Card | 10 | Swap board positions with a player of your choice | Shops 1 and 2 | 3 |
| Boo Bell | 10 | Steal **up to** 15 coins from a player of your choice | Shop 3 only | 2 |
| Reverse Mushroom | 8 | Pick any player (yourself too): on their next roll they move backwards. At a fork or merge they may turn and go forward down another path, or keep going back. A Super Shield blocks it | Shops 1 and 2 | 3 |

Every shop has 5 items and every item is sold in at least one shop. The Boo Bell is only in Shop 3. Gift spaces give a random item, weighted by the gift weight column.

---

## 7. Events

Landing on any event space (17, 23, 30, 39, 48, 54) draws a random event, with the chances below. The pool and its weights are in `game.config.ts`.

| Event | Chance | What happens |
|---|---|---|
| Yoshi's Egg | 3 in 10 | The player taps the egg on their phone; it wobbles, cracks and opens to show the prize: +5 coins (5/10), a random item (3/10) or nothing (2/10) |
| Boo's Bargain | 1 in 10 | Optional, pick one deal or none: pay 5 coins to steal up to 10 coins from a player you pick, **or** pay 35 coins to steal 1 Star from a player who has one (confirmed 27 Dec). Not from yourself |
| Haunted Mirror | 1 in 10 | Swap board positions with a randomly chosen player |
| Star Shuffle | 2 in 10 | The active Star moves to a random other spot |
| Shooting Star | 3 in 10 | The player taps "Spin!" (slot machine). The app draws how many of the other players pay (1 to all of them, each count equally likely) and which ones. Each pays 1 coin (`shootingStarCoins`) |

---

## 8. VS / 1 vs 1 battles

VS spaces (10 and 36) trigger:

1. The landing player picks an opponent.
2. The landing player chooses the stake: at least 1 coin, at most what the poorer of the two players has.
3. The **challenged player** picks one of the 1 vs 1 battles below.
4. The winner gets the whole stake from the loser.

**Same-space battles (decided 27 Dec):** from round 5 (`CONFIG.sameSpaceBattleFromRound`), a player who lands with their own roll on a space where other players stand starts a VS battle, as on a VS space: they pick which of those players to challenge (picked already if only one) and the stake, and the other picks the battle. It comes after everything the space does (on a VS space with someone there: the VS space battle first, then this one). Being moved there by an item or event doesn't count, nor does a player who went home. Not counted for the Event Star.

| Battle | How it works | Prep |
|---|---|---|
| Guess the quote | Guess which guest a quote or description is about | Collect a quote or description per guest beforehand |
| Zoomed-in photo | Guess which guest is in a zoomed-in photo | One zoomed photo per guest |
| Deathroll | Players take turns rolling in the app. The first roll is 1–100; each later roll is 1–(last result). Whoever rolls exactly 1 loses | — |

The app plays Deathroll itself. In the quiz battles both players pick their guess on their phone (decided 27 Dec).

**Quiz submissions (`/submit`, decided 26 Dec):** before the party every guest can send any number of quotes/descriptions and zoomed-in photos, each with who sent it and who it is about (both picked from the guest list), about anyone, themselves too. Nobody can see them, not even the host (who plays): the `quiz_submissions` table and the private `quiz-photos` bucket are closed to the public key; only the server reads them.
- When the challenged player picks a quiz battle, the server draws a random submission of that kind that **neither of the two players sent**. A battle with none left is greyed out on the phone ("None left that neither of you sent").
- A photo submission has two photos: the zoomed-in one (shown while the players guess) and the full one (shown at the reveal; the server only serves it after the host has revealed the answer). Added 26 Dec; the one photo sent before that has no full photo, so the TV keeps showing the zoomed-in one at its reveal.
- **Ready and everyone guesses (changed 30 Dec):** both duelists tap "Ready" on their phone; then a 3 s countdown (`quizCountdownSeconds`) and the quote or photo appears. **Every active player** can guess, for fun and stats, within 60 s (`quizGuessSeconds`); the answer is revealed automatically when the time is up or everyone has guessed (the host can still reveal early). The reveal shows who guessed whom (✓/✗) on the TV and phones. Only the two duelists play for the stake: if both are right, the **faster** right guess wins (`guessAt`); same time is a tie. Bullets below describe the 27 Dec flow where they differ.
- The TV shows the quote or photo full screen with the two players. Each of the two picks a name from `GUESTS` on their phone and locks it in (`quizGuess`; can't be changed). The TV and `/host` show "✓ locked in" but not the guess.
- The host taps "Reveal the answer" (only then does the server look up who it is about). The host can reveal before both have guessed; no guess counts as wrong. The TV and both phones show "It's Joe!" and both guesses with ✓ or ✗.
- The host then taps "Pay out" (decided 27 Dec: the host keeps control of how long the reveal stays up): the only player who guessed right wins the stake; both right or both wrong is a tie, no coins move (`quizWinner`; the host can't pick another result). The photo or quote closes and the game goes on.
- Each submission is shown at most once per game (`QUIZ.noRepeats`, decided 26 Dec). Undo puts it back.
- The two battles are separate: Guess the quote only draws quotes, Zoomed-in photo only draws photos.

**OPEN:**
- What happens when one of the two players has 0 coins. Default: the battle is still played, for 0 coins.

---

## 9. Bowser space (space 15)

In rounds 1–4 Bowser is asleep: the landing player loses 5 coins.

From round 5, every landing spins the Bowser wheel. **On the TV (added 27 Dec):** "Joe landed on Bowser!" and a wheel with the six outcomes (slices sized by chance) that spins for 6 s and stops on the result the server drew, which then shows for 7 s with what it did to each player, e.g. "Lukas −5 🪙" (`bowserWheelSpinSeconds`, `bowserWheelResultSeconds`; `app/BowserWheel.tsx`). The phones hold back the result popup until the wheel has stopped. **Popups (29 Dec):** whatever Bowser does, every player it is about gets a popup headed "Bowser: <result>", even when nothing changed (Toll on 0 or 1 coin, Tax on 0 coins, a Revolution that leaves your total the same, the challenge being drawn, a lost challenge at 0 coins, asleep Bowser at 0 coins). Tax and Revolution reach every player still in the game (`bowserHit` on the log line and the change). The popup says what Bowser really took: a player with fewer coins than a fixed loss sees "−3 coins (all you had)" or "you had no coins to lose" (asleep Bowser, Star Grab without a Star, Bowser Tax, a lost challenge); Bowser's Toll on 1 coin says it rounds down to 0. For Bowser Tax this is a per-player note on the log line (`notes`); the TV log still reads "everyone −5 coins".

**New rules announced (added 27 Dec):** when a round starts in which a rule from `RULE_CHANGES` begins (round 5: Bowser is awake, and 1 vs 1 on the same space, §8), the TV shows them full screen, every phone shows a card, and `/host` has "Close announcement". It also closes when the first player moves.

| Event | What happens | Chance |
|---|---|---|
| Bowser's Toll | Lose half your coins (rounded down) | 2 in 11 |
| Star Grab | Lose 1 Star; if no Star, lose 20 coins instead | 1 in 11 |
| Bowser Tax | Every player loses 5 coins | 2 in 11 |
| Bowser Revolution | All coins pooled and shared equally (remainders to the bank) | 1 in 11 |
| Bowser's Charity | Give 10 coins (`bowserCharityCoins`) to the last-placed of the other players (by Stars, then coins; a tie is drawn at random). Fewer than 10 coins: give all | 2 in 11 |
| Coin Swap | Swap coins with a random other player | 1 in 11 (OPEN: weight 1 is the default) |
| Fake Gift | Bowser gives you 1 coin and laughs | 2 in 11 |

**Bowser's Challenge was removed on 30 Dec** (replaced by Bowser's Charity and Coin Swap, after the test players' feedback). The lander's phone shows the wheel spinning and the result only once it stops.

---

## 10. Minigames

12 games, picked at random by the app each round with no repeats (4 games stay unplayed across 8 rounds). Cup blow, Memory picture challenge and 0.1 second song quiz were taken out on 30 Dec. The 1 vs 1 battles in §8 are not part of this list.

### Payout types

| Type | Payout |
|---|---|
| Ranked | 1st +10, 2nd +7, 3rd +5, everyone else +3. In team games every member gets their team's payout |
| Two teams | Winning team +10 each, losing team +3 each |
| Top two | 1st and 2nd +10 each, everyone else +3 (30 Dec; was Winner only) |
| Catcher | The catcher gets 0, plus 1 per person caught. Everyone else gets 9, minus 1 per person caught (30 Dec) |

### Game list

What each game needs, with amounts for 10 players, is in `materials` and `tasks` per game in `game.config.ts` (plus `PARTY_MATERIALS` and `PARTY_TASKS`); `/materials` (linked from `/host`) shows the to-do list, a combined shopping list and the list by game. The prep column below is the original summary.


| Game | Format | How it works | Prep and equipment | Payout |
|---|---|---|---|---|
| Krillion puffer fish | Solo, on phones | Everyone plays in one room on their phone; ranking from the game | Everyone has the app; the room is made on the spot | Ranked |
| Cup flip | 2 teams | Everyone has a cup in front of them to flip; the next teammate starts once the one before is done. The team with all cups flipped first wins | Plastic cups (1 per player), table | Two teams |
| Happy New Year scramble | Solo | Make as many words as possible from the letters of HAPPY NEW YEAR | Paper, pens, timer | Ranked |
| Blindfold cup crush | Solo | Blindfolded, find and crush a cup on the floor; two fastest win | Blindfold, 1 plastic cup | Top two |
| Cup head battle | Solo, last one standing | Everyone balances a cup on their head and tries to knock off the others' | Plastic cups | Ranked |
| Candle and plate | 5 pairs | One holds a candle, the other blows it out with a paper plate held in the mouth | Candles, lighter, paper plates | Ranked |
| Bottle reach | 5 pairs | One player places a bottle as far away as possible while their partner holds them | 1 bottle per pair (5), tape for the start line | Ranked |
| Puzzle relay | 2 teams | Teammates take turns making one move each; fastest team wins | 2 copies of the same puzzle | Two teams |
| Dice game | Solo | Write down the numbers 1–100; you can write until the other person throws a pair | 2 dice, paper, pens | Ranked |
| Don't get caught in the picture | 1 vs 9 | One blindfolded person tries to catch as many people as possible on camera; the others dodge | A phone camera, blindfold | Catcher |
| Stadt Land Fluss | Solo | 3 rounds. Categories Stadt, Land, Beruf, Marke / Laden, Celebrity, Ausrede fürs Zuspätkommen. The host taps "Letter for round N" and the app draws the starting letter (A–Z, never twice in one game, logged, undoable); the TV shows the categories and letters | Paper, pens | Ranked |
| Dodelido | Solo | — | Dodelido card game | Ranked |

**Teams (added 27 Dec):** when the host draws a team game, the app draws random teams from the players still in the game (`MINIGAME_TEAMS` in the config; logged, undoable). Cup flip and Puzzle relay: 2 teams, sizes differ by at most 1. Candle and plate and Bottle reach: pairs. Don't get caught in the picture: one random catcher against everyone else (the catcher starts in the Catcher zone of the payout panel; "🔀 New catcher" draws again). **OPEN:** with an odd number of players for pairs, one pair becomes a team of 3 (default). The TV banner shows the teams, each phone shows "You are in team N" with the teammates, and `/host` lists them with "🔀 New teams" (draws again). In the payout panel a dragged player's whole team moves with them.

Confirmed: Happy New Year scramble uses Ranked. Cup flip replaced the TV clip quiz (26 Dec). In Don't get caught in the picture it is 1 vs 9 (10 players), so every dodger loses 1 for each person caught.

---

## 11. End of game

After round 8:

1. App reveals **3 bonus Stars, drawn at random from these five** when the game ends (`BONUS_STARS_DRAWN`; decided 30 Dec, kept secret until the reveal), one by one (around 00:30):
   - **Minigame Star** — most coins won in minigames
   - **Coin Star** — highest coin balance at any point in the game
   - **Event Star** — most landings on event, VS and Bowser spaces
   - **Lucky Star** — most landings on Lucky spaces
   - **Unlucky Star** — most coins and Stars lost to red spaces or other players (Shell, Boo Bell, Boo's Bargain, Shooting Star). Coins spent by choice (shops, Stars, items) and losses to Bowser or VS battles don't count. A lost Star counts as 20 coins (`UNLUCKY_STAR_VALUE`). Decided 26 Dec.
   - Tied players all receive the bonus Star.
2. Final leaderboard (Stars first, coins as tie-breaker) shown on the overview screen.
3. Winner announced around 00:35.

---

## 12. Visual design

Designs are in `design/`: `overview.png`, `player-home.png`, `player-enter-space.png`, `host.png`, `board.png`. Always look at these before building a screen.

Font: **Nunito** (600, 700, 800, 900), loaded from Google Fonts via `next/font`.

| CSS variable / class | Value | Use |
|---|---|---|
| `--color-bg` | `#1b2745` | Page background |
| `--color-surface` | `#223060` | Cards, rows, numpad keys |
| `--color-surface-hi` | `#2d3f7a` | Featured cards, active/elevated elements |
| `--color-gold` | `#d4a93e` | CTA buttons, stars, coins |
| `--color-gold-dark` | `#b8912a` | Pressed gold state |
| Space: coins | `#4a7fd4` | Blue spaces |
| Space: loseCoins | `#e05252` | Red spaces |
| Space: event / gift | `#4ca85c` | Green spaces |
| Space: lucky | `#d4a93e` | Amber spaces |
| Space: vs | `#c94dab` | Magenta spaces |
| Space: shop | `#c47b3a` | Brown spaces |
| Space: bowser | `#9b4de0` | Purple spaces |

Utility classes: `.cc-card` (surface card), `.cc-btn` (gold pill), `.cc-btn-outline` (ghost pill), `.cc-avatar`, `.cc-key` (numpad key), `.cc-pop` (spring animation), `.cc-pulse` (glow pulse for "your turn").

---

## 13. Technical reference

**Repository layout**

```
mario-party-irl/
  board.json               ← authoritative board data (never edit by hand)
  CONCEPT.md               ← this file
  design/                  ← mockup PNGs — look before building a screen
  companion-app/
    app/
      page.tsx             ← overview screen (TV)
      host/page.tsx        ← host dashboard
      play/[token]/
        page.tsx           ← server wrapper (resolves session)
        PlayerView.tsx     ← player home (client)
        enter/
          page.tsx         ← server wrapper
          EnterSpaceView.tsx ← enter-space numpad (client)
    lib/
      board.json           ← copy of root board.json (imported by app)
      board-utils.ts       ← path strip helpers, space colours/labels
      game.config.ts       ← ALL amounts, items, events, characters
      game.types.ts        ← TypeScript types
      reducer.ts           ← pure game logic (server-side)
      db.ts                ← Supabase server client (service key)
      supabase.ts          ← Supabase browser client (anon key)
      useGameState.ts      ← React hooks: useGameState, usePlayer
    app/api/
      action/route.ts      ← POST: dispatch any action
      state/route.ts       ← GET: return current state
      join/route.ts        ← POST: register a player
      submit/route.ts      ← POST: store one quiz submission (form at app/submit)
      quiz/available/      ← GET: how many submissions each quiz battle has left for two players
      quiz/photo/[id]/     ← GET: a quiz photo, only once a battle has shown it
    lib/quiz.ts            ← quiz submissions (server only)
    lib/quiz-schema.sql    ← quiz table + photo bucket (scripts/add-quiz.cjs, already run)
    scripts/
      migrate.cjs          ← run once to set up DB (already done)
```

**Stack**

- Next.js 16 (App Router), TypeScript strict mode
- Supabase Postgres for state; Supabase Realtime for live sync across devices
- Tailwind CSS v4 (utility classes + `@theme` custom tokens)
- Vitest for the reducer test suite (`npm test`)
- Deployment: Vercel

**Game state shape** (`lib/game.types.ts`)

```ts
type Player = {
  id: string;        // character id, lowercase — "mario"
  character: string; // "Mario"
  realName: string;  // "Mia"
  color: string;
  stars: number;
  coins: number;
  items: ItemId[];
  space: number | null;
};

type GameState = {
  phase: 'lobby' | 'playing' | 'minigame' | 'finished';
  round: number;           // 1–8
  turnOrder: string[];     // player ids
  turnIndex: number;
  starSpot: 1 | 2 | 3 | 4;
  players: Record<string, Player>;
  pendingQueue: PendingStep[];  // FIFO — starOffer, shop, applySpace, deathroll, etc.
  processedActionIds: string[]; // idempotency guard (replay-safe)
  log: LogEntry[];
};

type GameStore = {
  current: GameState;
  history: GameState[]; // undo stack, max 30 entries
};
```

**Actions** (sent to `POST /api/action`)

| Action | Auth | Description |
|---|---|---|
| `join` | None | Register a player before the game starts. Only through `POST /api/join {character, realName}`, which takes id, name and colour from `CHARACTERS` and refuses a taken character |
| `startGame` | Host PIN | Set turn order, move to `playing` |
| `enterSpace` | Session token | Player lands on a space |
| `answerPending` | Session token | Respond to a pending step (star, shop, battle choice, deathroll…). Only the player the step is waiting on may answer |
| `useItem` | Session token | Use an item from inventory |
| `hostAdjust` | Host PIN | Correct a player's coins or stars |
| `moveStar` | Host PIN | Move the Star to a different spot |
| `payMinigame` | Host PIN | Pay out a minigame result (game id + places, or catcher + number caught) |
| `resolveVsBattle` | Host PIN | Record the winner of a quiz battle |
| `drawMinigame` | Host PIN | Pick this round's minigame at random from the games not drawn yet |
| `nextRound` | Host PIN | Advance to the next round |
| `skipTurn` | Host PIN | Skip the current player |
| `undo` | Host PIN | Restore the previous state |

Every action carries a unique `id`; the server ignores duplicates.

**Request format** for `POST /api/action`:
```json
{
  "action": { "type": "hostAdjust", "id": "<uuid>", "playerId": "mario", "coinDelta": 3 },
  "pin": "mario2026"
}
```
Player actions use `"token"` instead of `"pin"`.

**Database** (Supabase, already set up — no migration needed on a new device)

| Table | Contents |
|---|---|
| `game_state` | Single row (id=1): full `GameStore` as JSONB |
| `player_sessions` | token → playerId mapping for reconnects |

Realtime is enabled on `game_state`; the browser client subscribes to changes automatically via `useGameState`.

---

## 14. Build phases

| Phase | Done when | Status |
|---|---|---|
| 1. Game logic | 109 tests cover every space type, forks, Star passing, Deathroll, Bowser wheel, repeated actions and undo | ✅ Done |
| 2. Database and API | Two browsers stay in sync; a server restart keeps the game state | ✅ Done |
| 3. Screens | Overview, player home, enter-space numpad and host dashboard built to match designs | ✅ Done |
| 4. Pending step flows | Star offer, shop, VS (opponent, battle choice, deathroll), event, Bowser, gift/swap flows work end-to-end on a phone | ✅ Done (checked through the API and in the browser) |
| 5. Join screen | Players can join from `/` without a curl command | ✅ Done |
| 6. Party test | A full 8-round game completes without a wrong total | — |

### Where we left off (27 Dec 2026, end of the sixth session: see "Sixth session" below)

Phase 5 is done:
- `/` in the lobby is the join screen (pick a character, type a name, get your player link). Taken characters show who has them. A phone that has joined sees "Open my page".
- `/api/join` looks the character up in `CHARACTERS` (so Shy Guy is `shyguy`), trims the name (max `CONFIG.maxNameLength`), and refuses a taken character or a game that has started. `join` can no longer be sent to `/api/action`.
- `/host` in the lobby lists the players in turn order (join order, move with ↑ ↓) and has "Start the game".
- Fixed: an action the reducer ignores no longer adds an undo step.

After Phase 5 (26 Dec):
- `/host` has "Reset game" (`resetGame` action, undoable). Each game has a `gameId`; sessions are stored as `<gameId>:<playerId>`, so links only work in their own game.
- Change popups: `dispatch` compares every player before and after each action and stores a `PlayerChange` (coins, Stars, items gained/lost, reason from the log) in `state.changes`. The phone pops up each new change for that player once ("You won 7 coins!"), green for gains, red for losses, "Lucky space!" badge for Lucky results. Undo removes them. An Event space result always pops up for the lander, titled "Your event: <name>", even when nothing was won or lost (Star Shuffle, an empty Yoshi's Egg, Haunted Mirror with the new space). When one action goes through several steps (a shop purchase, then the space's event), each step pops up on its own, in order: `processQueue` marks each step (`state.marks`, never saved) and `recordChanges` makes one change per step. When the Star moves (bought, Star Shuffle, or the host), the TV always gets its own notice (a change addressed to nobody, `TV_ONLY`, which phones skip; added 27 Dec because a Star Shuffle with one player made none), and every phone pops up "The Star has moved! Now at Star spot N" with why (the Star Shuffle lander already has their event popup), and the TV shows the same for 8 seconds. The Star starts on a random spot when the host starts the game (logged), and every move goes to a random one of the other three spots.
- Fixed: "Just happened", "Latest changes" and "Your last turns" showed the oldest log entries instead of the newest.
- Star spots count as steps (§5); numpad has a ⭐ key. Phones on `http://<LAN IP>` lack `crypto.randomUUID`, so browser code uses `newActionId()`.
- Player page: flat "It's your turn" notice; "Enter my new space" sits between "Your items" and "Your last turns". The Me tab no longer shows the position and path strip; the Board tab has the map, your position and the Star.
- **End of game** (phase `finished`): after the last round's minigame the host's button reads "Finish game" (log "Game over"). The host sidebar then has a Bonus Stars panel.
  - **Five bonus Stars** (`BONUS_STARS` in config, decided 26 Dec): Minigame Star (most minigame coins), Coin Star (highest balance at any point), Event Star (most landings on Event, VS and Bowser spaces: 17, 23, 30, 39, 48, 54, 10, 36, 15; only your own landing after a roll counts), Lucky Star (most Lucky landings), Unlucky Star (most lost to red spaces, Shell, Boo Bell, Boo's Bargain and Shooting Star payments; a lost Star counts as 20 coins, `UNLUCKY_STAR_VALUE`; Bowser and VS losses don't count). Ties all win; nobody wins if the best score is 0. Counted in `state.stats` from the start of the game.
  - **Reveal** (`revealBonusStar`, one at a time, undoable): while the bonus Stars are revealed the TV hides everyone's Stars, coins and items and shows the cards in turn order, each with badges for the bonus Stars that player has won. The banner names the Star ("Who gets it…?"); a big ⭐ hops over up to two of the other top candidates' cards, then flies to the winner (one Star per tied winner) and lands with "+1 ⭐"; the card glows gold (fades in, then pulses). Until it lands, the badge and the log line stay hidden (`app/BonusFly.tsx`, timing in `lib/bonusRace.ts`). The host's next "Reveal" unlocks as soon as the Star lands ("Star on its way…" until then).
  - **Winner** (`revealWinner`, after all five, undoable): the host taps "👑 Reveal the winner". The banner says "And the winner is…"; each card's Stars, coins and items come back one card at a time, last place first (1.1 s each); the cards fade out; the final ranking rises in, last place first; then the winner's card grows (from its top edge, with gaps around it), gets a pulsing gold frame and a 👑 tilted on the left of their icon; the banner shows the winner. About 18 s with 11 players (`finalRevealMs`).
  - **Phones** hold back the "Bonus Star!" popup until the Star lands on the TV, hide their rank during the reveal, and show "You won the game!" or the final place once the crown has dropped.
  - Each TV reveal plays once, from when the TV page is on screen; it is identified by its time, so an undo and redo plays again. Reloading the TV mid-reveal plays it from the start; after it is over it is not replayed.
  - The old full-screen race is still in the code: set `BONUS_REVEAL_STYLE = 'race'` in `lib/bonusRace.ts` (`app/BonusRace.tsx`).
- **Yoshi's Egg** is a step the player answers (like the Shooting Star spin): the phone shows a bobbing spotted egg, "Tap to reveal what's inside", it wobbles and cracks for 1.5 s (was 3 s; shortened 27 Dec), then the server draws the prize and the "Your event" popup shows the egg breaking open with the prize (🪙, the item's icon, or 💨).
- **Board fix:** space 54 leads to 20 (was 55 in `board.json`, confirmed by the user against the printed board). **27 Dec:** space 28 leads to 32 (was 29, confirmed by the user), so 26 → 32 is 4 steps.
- **Item icons:** host dashboard and TV show each player's item icons ("Items:" on the TV) instead of a count; nothing when they have none. Golden Mushroom has its own icon (gold mushroom with a crown).
- **Screens never go stale:** every screen fetches the state again when Realtime (re)connects, when the page comes back on screen, and every 15 s (`lib/useGameState.ts`); `/api/state` returns only the current state. Undo snapshots no longer carry the popup list (keeps the saved row small).
- Numpad page: cream preview is a third of the screen; keys and Confirm centred below.
- Move limit: `moveProblem` in the reducer refuses a move longer than 10 steps (Star spots count), plus 3 after a Mushroom or 10 after a Golden Mushroom (2 throws) used this turn (`state.bonusSteps`, cleared when the player moves or the turn ends). `/api/action` returns the reason. On the numpad, a too-far space shows "Too far", and if the player holds a Mushroom that covers it, "Use Mushroom (+3) and confirm". Star and shop detection now only consider routes within that limit.
- Items from the phone: each item card has "Use" on your turn (before entering your space). Shell, Boo Bell and Warp Card ask for a player. `itemProblem` refuses wrong uses before the item is used up. Super Shield is passive: it cancels the next Shell, Boo Bell or Warp Card aimed at its holder, and both items are used up. Both players then get a "Blocked!" popup (27 Dec): the attacker "Bob's Super Shield blocked your Shell", the defender "Your Super Shield blocked Mia's Shell" (`blocked` on the log entry and the change). A player moved by someone else (Warp Card, Haunted Mirror) gets a popup with their new space.

Earlier, beyond the original plan: the landing player picks the VS opponent and stake (§8); the host draws a random, never-repeated minigame per round (§10) and pays it out by dragging names into places.

Third session (26 Dec), all committed and pushed:
- **Quiz submissions (§8):** `/submit` form (who you are, quote or photo, who it is about; a photo submission has a zoomed-in photo and a full photo for the reveal). The server draws one that neither player sent, never twice per game; quote and photo battles only draw their own kind. TV shows it full screen; host taps "Reveal the answer" (the TV then shows the full photo), then the winner. Nobody, the host included, can read submissions (RLS on, private bucket). Real guest submissions start arriving now.
- **Join** picks the name from `GUESTS` (10 guests: Joe, Kevin, Khoa, Kidus, Lukas, Manu, Phuong, Sandrine, Khanh, Quynh); one player per guest. 10 players.
- **Materials (`/materials`, linked from /host):** to-do list, combined shopping list, list by game, all from `materials`/`tasks` in the config. All amounts decided.
- **Minigames:** TV clip quiz removed; Cup flip (2 teams) and 0.1 second song quiz (musicquizly.com) added; Bottle reach and Candle and plate are 5 pairs; Don't get caught is 1 vs 9; Stadt Land Fluss has 6 categories and 3 rounds, the host draws each round's letter (A–Z, no repeats) and the TV shows it.
- **Bowser's Challenge (§9):** 4 challenges drawn without repeats; TV shows a 60 s countdown the host starts; the host taps Won/Lost (players can no longer judge themselves).
- **TV refresh:** live pushes measured at 0.3–0.7 s even with a 550 KB row; the TV also re-checks every 4 s.
- The build (`npm run build`) passes again: the two player pages export `instant = false`.

Fourth session (26 Dec), all committed and pushed (last commit `8aaa6ac`):
- **Guest photos and a two-step join (To do 3):** step 1 "who are you?" with photos, step 2 the character. All 10 photos are in `public/guests/` (`GUEST_PHOTOS`); every screen shows the photo with a slim 2 px ring in the character's colour (`app/PlayerAvatar.tsx`).
- **Rejoin:** tap your photo on `/` (lobby) or `/rejoin` (during the game).
- **Remove:** lobby "Remove" deletes the player; mid-game "Went home" freezes them (To do 6).
- Not yet clicked through in a browser by me: the two-step join, `/rejoin`, Remove and Went home (checked through the API and tests only; 193 tests pass). `npm run build` not run locally this session (Vercel builds on push); check the deploy succeeded.
- Confirmed by the user (27 Dec): a player who goes home is out at once (not from the next round), and stays in the final ranking with frozen totals (no bonus Stars).

Fifth session (27 Dec), all committed and pushed. Rules and flows (details in §5–§11): quiz battles where both players lock in a guess on their phone, the host reveals, then taps "Pay out" (both right or both wrong is a tie); same-space battles from round 5; random teams and catcher for team minigames; +3 for landing on gift, Lucky, event, VS, shop and Star spaces (last in the move); shops closed in round 8; round-5 and round-8 announcements; Bowser wheel on the TV; board fix 28 → 32. Speed: functions in Dublin, undo history in `game_history`, pages read only the game id, phones keep the state between pages, screens use the server's clock (`lib/serverClock.ts`). TV: smaller minigame banner, shorter top 3 cards (same height), places 4+ in 3 columns on two lines with the character, dark cards instead of cream, end-of-game screen without the sidebar, compact reveal cards, no items at the end, no banner after the crown, no wait between bonus Star reveals on `/host`. The user tested most of it on phones and the TV during the session. Still open: passwords on every page (To do 8, and `player_sessions` is readable with the public key), Phase 6 full test with 10 players.

Sixth session (27 Dec, evening), all committed and pushed. **Start here tomorrow.**
- **TV at its own URL:** https://mario-party-irl.vercel.app/display. `/` is phones only (join in the lobby; during the game it sends the phone to its own page or to `/rejoin`). Before the game the TV shows a lobby screen: who has joined (5 × 2 small cards) and a "Scan to join" QR code (§3). `/host` links to it ("TV screen").
- **Passwords live** (§3): party password for guests (env `PARTY_PASSWORD`, set on Vercel by the user; capitals don't matter), host PIN for `/host` and `/materials`, 7 days per device. The QR code carries the party password. `player_sessions` has RLS on. Fixed: unlocking `/host` used to send an undo.
- **TV sounds** (synthesised, `lib/sound.ts`, off until "Tap for sound"): Star moved, Star bought, minigame draw (small ding), Stadt Land Fluss letters, round 5/8 announcements, Bowser wheel clicks + sting, quiz reveal, each bonus Star landing (small), winner fanfare. The user approved all the sounds as they are (27 Dec).
- **Star moves always reach the TV:** every Star move adds a notice for the TV (`TV_ONLY`); before, a Star Shuffle with one player made none.
- **Player phone:** "ⓘ All items" list next to "Your items" (no shop info, by request); the numpad page has Enter space / Board tabs (no Me tab; "‹ Back" leaves); Yoshi's Egg cracks for 1.5 s; "Blocked!" popup for both players when a Super Shield blocks an attack (tested by the user on phones).
- **TV:** players who went home are greyed out; "Then …" never repeats the player rolling.
- **Rules confirmed:** went-home (out at once; ranked, frozen, no bonus Stars); Boo's Bargain keeps the 35-coin Star deal (it was already built; now documented and tested).
- 232 tests pass; `npm run build` passes.
- **Test game:** round 6, after the Bottle reach payout (players include Kidus/Mario and Manu/Wario). Test data; reset freely (back up first).
- **Next (28 Dec):** the user's second full test run. Ask what they found and fix it.

Seventh session (29 Dec), all committed and pushed.
- **New character roster** (by request): Mario, Luigi, Yoshi, Toad, Toadette, Kirby, Koopa, Goomba, Shy Guy, Bob-Omb (§1). Players who joined before keep their old character until a reset.
- **Bowser popups:** every player a Bowser result is about gets a popup headed "Bowser: <result>", even when nothing changed, and it says what was really lost ("−3 coins (all you had)", "you had no coins to lose") (§9). The user tested it on phones.
- **Public screen is now a computer screen (1920 × 1080), not a TV** (§3, "Screen size and full screen"): every `/display` screen is zoomed to fit the window (1.5× at 1920 × 1080, `app/display/DisplayFrame.tsx`); "⛶ Full screen" button bottom-left; lobby cards much larger, on the left, with a gap before the QR code. Checked by screenshots (headless Chrome at 1920 × 1080): lobby, overview, an overlay, end-of-game screen. **Not yet seen moving:** the flying bonus Star and cards sliding to a new rank (both corrected for the zoom with `displayZoom()`); ask the user whether they looked right.
- **Test quiz submissions:** `quiz_submissions.game_id` (nullable). A row with a `game_id` is only drawn in that game, and a game that has test rows only ever draws those (used up: the quiz battles have none left), so a test game never shows a real guest's submission (`eligible` in `lib/quiz.ts`). Guest submissions leave it empty. Two test rows (sender "Test": a quote about Kidus, a zoomed-in photo of Khoa cropped from his guest photo) are tied to the 29 Dec test game `a3928b8f…`; both were deleted at the end of the session (rows and photo files), at the user's request. No test rows are left; the current test game now draws real guest submissions again, so don't play quiz battles in it without adding new test rows. **30 Dec:** one new test row (sender "Test", a zoomed-in photo of Kevin cropped from his guest photo around the glasses, the full guest photo for the reveal; files `test-…-zoomed.jpg` / `test-…-full.jpg`) is tied to the test game `8f32da83…` (Quynh and Manu). So that game draws only this photo: one Zoomed-in photo battle, and no Guess the quote battles. **Reusing them:** in the host lobby, "🧪 Use test quiz photos in this game" (`/api/test-quiz`, host only, lobby only, `tieTestSubmissions` in `lib/quiz.ts`) ties every test row (sender "Test", `game_id` set) to the new game. Guest rows are never touched. Never press it at the party: that game would draw only the test rows. Schema changes: `node scripts/add-quiz.cjs` needs `pg`, which is not in the project's dependencies (install it somewhere temporary and use NODE_PATH); after adding a column, run `NOTIFY pgrst, 'reload schema'` or the REST API won't see it.
- Quiz submissions so far: 51 real ones, from Joe, Khanh, Khoa, Manu, Phuong, Sandrine and Quynh; none yet from Kevin, Kidus or Lukas (counted by sender only).
- 233 tests pass. One old lint error in `app/display/LobbyDisplay.tsx` (setState in an effect, for the QR code's party key).
- **Test game:** 6 players (Kidus, Khanh, Khoa, Manu, Quynh, Phuong), round 5; the user was testing the quiz battles with the test submissions. Test data: reset freely (back up first).
- **Next:** the user's evening test round on 29 Dec; ask what they found and fix it. Phase 6 is not marked done yet: ask the user. The party is on 31 Dec.

Eighth session, later part (30 Dec evening), all committed, pushed and live. **Start here next session.**
- **TV:** "Just happened" as cards like the phones, a third of the width; Star card and "X is rolling → A → B" side by side; top three with the photo beside the name; every card has an items line (names, "Items:" + icons for three, "No items"); places 4+ in two columns, photo 52; ten players fit at 2560 × 1440 (checked by screenshot). Popups (10 s, sound `playBigEvent`, queued so none is missed) for every event touching more than the active player; a challenge has no popup, the pink banner shows it.
- **Phones:** Scores tab with Players (two columns, character under the name, gold frame for whose turn, no "Their turn" text) / Game history switch; the challenged player gets one popup ("⚔️ You've been challenged!", challenger's photo, stake) and a buzz on Android.
- **Host:** 60 / 40 players / minigame; lobby buttons "🧪 Fill with test players" and "🧪 Use test quiz photos in this game".
- **Log wording:** "Label: Result" in Title Case, "Space: +3 Coins", "1 Coin". 12 minigames (Cup blow, Memory picture, Song quiz removed).
- **Test quiz photo:** one row (sender "Test", Kevin, cropped from his guest photo). It is tied to game `e2928e5e…`, **not** to the current test game `a1927022…` (Joe and Kevin, round 4): a quiz battle there would draw a real guest photo. Press "Use test quiz photos" in the lobby of the next test game first.
- **Character pictures (30 Dec, late):** in `public/characters/` (made from `assets/characters-src/` by `scripts/character-images.mjs`), `image` in `CHARACTERS`. Shown in the join grid and as a corner badge on guest photos of 40 px and up (`app/PlayerAvatar.tsx`).
- **Log wording (30 Dec, late):** Shooting Star and VS results say who pays whom ("Kevin and Lukas Each Pay Joe 1 Coin", "Kevin Beat Joe and Wins 5 Coins"); the players involved read their own version through `notes` ("You Pay Joe 1 Coin", "You Lost to Kevin"). Lines others read say "(All They Had)"; only a player's own note says "(All You Had)".
- 245 tests pass. **Waiting on the user:** any retest findings. The party is on 31 Dec.

Eighth session (30 Dec), all committed and pushed. Earlier part: The user's 29 Dec evening test with test players gave a list of feedback; all of it was built except character pictures:
- **Rules:** Star spots are not steps, no ⭐ key (§5); Bowser's Challenge replaced by Bowser's Charity (10 coins to last of the others) and Coin Swap (§9); Cup crush pays the top two +10, rest +3; Don't get caught 0 / 9 (§10); 3 of the 5 bonus Stars drawn at random at the end, secret until then (§11); quiz battles with Ready + 3 s countdown, everyone guesses for 60 s, faster right answer wins, reveal of who guessed whom (§8).
- **Players:** Undo my turn and Fix my space (§4); Scores tab; history grouped by turn with landing lines and Show more; real names in the log; toasts for other players' news, popups for big events; challenge alert with vibration; Deathroll spectators; Bowser wheel on the lander's phone; full item descriptions in shops (§3).
- **TV:** current player's card highlighted ("🎲 rolling"); quiz overlay (ready, countdown, who guessed, reveal); Deathroll overlay; challenge banner; big-event overlay (10 s, changed 30 Dec); minigame results (15 s). **Host:** Draw another game; quiz status per player.
- **Waiting on the user:** character pictures (the user will supply photos). "No popup for their event" was seen once in the test; the user will report if it happens again.
- 244 tests pass. The test game is back to the finished 29 Dec game (round 8); it predates the random bonus Stars, so it shows all five. Never play quiz battles in it: no test submissions are left, so it would draw a real one.
- **Next:** ask the user what the retest found. The party is on 31 Dec.

**Deployed (26 Dec):** https://mario-party-irl.vercel.app (Vercel, root directory `companion-app`, the env vars from `.env.local`, including `PARTY_PASSWORD`; no Supabase integration). Guests send submissions at https://mario-party-irl.vercel.app/submit. Pushing to `main` redeploys.

**Next:** the user runs a second full test on 28 Dec (they did one on 27 Dec and everything they noticed was fixed). Fix what they report. The party is on 31 Dec.

**Testing:** the Supabase database only holds test data and may be reset or overwritten freely. Player tokens are in the `player_sessions` table.

### To do (next)

1. ~~Submission form for the quiz VS battles~~ ✅ built 26 Dec (§8). Deployed: https://mario-party-irl.vercel.app/submit
2. ~~Materials list~~ ✅ built 26 Dec: `/materials`. All amounts and Bowser's Challenges decided.
3. ~~Profile pictures and a two-step join~~ ✅ built 26 Dec: `/` is now step 1 "who are you?" (guest photos, joined guests greyed with their character), step 2 the character grid ("Not me" goes back). Photos are 320 px squares in `public/guests/`, listed in `GUEST_PHOTOS` in `game.config.ts`; `app/PlayerAvatar.tsx` draws the photo with a ring in the character's colour on every screen (TV, host, phones, bonus Star reveal, crown). All 10 guests have a photo (a guest set to `null` would get the letter circle).
4. Phase 6: full party test (due 28 Dec).
5. ~~Boo's Bargain Star deal~~ ✅ confirmed 27 Dec: keeps "pay 35 coins to steal a Star" (`booBargainStarCost`) next to the coin deal (§7). It was already built; now documented and tested.
6. ~~Known gaps~~ ✅ built 26 Dec. **Rejoin:** a guest who lost their link taps their own photo (on `/` in the lobby, on `/rejoin` during the game), confirms "Are you X?" and gets a fresh link (`/api/rejoin`, any phase; older links keep working). Anyone can tap anyone's photo: the user chose speed over a lock. **Remove:** in the lobby `/host` has "Remove" per player (`removePlayer`, host only, lobby only, undoable); the server deletes that player's links so they can't open the page of whoever takes the character next. **Went home (mid-game, decided 26 Dec):** the host taps "Went home" under a player on `/host` (refused while a step is waiting; undoable). The player gets `left: true` and leaves `turnOrder`: Stars, coins and items stay frozen; no more turns (if it was their turn, the next player is up, or the minigame if they were last); no minigame coins, no Bowser Tax/Revolution, no bonus Stars; nobody can pick them (VS, items, Boo's Bargain, random picks). They stay in the final ranking and get a card in the reveal, marked "🏠 went home" on the TV, host and their phone. On the TV their card is greyed out (black-and-white, dimmed), unless they won.
8. ~~Passwords on every page~~ ✅ built 27 Dec (§3, "Passwords"): party password plus host PIN, a week per device, QR code signs in. Also fixed: unlocking `/host` used to send an `undo` to test the PIN, which undid the last action whenever there was history.
7. ~~Realtime sends the whole saved row~~ ✅ done 27 Dec: the undo history has its own table `game_history` (RLS on, server only; `lib/schema.sql`), so `game_state` holds only the current state and Realtime sends about 35 KB instead of 416 KB per action. Also 27 Dec: Vercel functions run in Dublin (`vercel.json`, next to the database in eu-west-1; they ran in Washington before), player pages read only the game id, and the phone keeps the last state between the player page and the numpad. Was: Realtime sent the whole saved row (current state plus 30 undo snapshots) to every screen on every action. Measured 26 Dec: under 1 s even at 550 KB. Only worth splitting the undo history into its own row if phones feel slow.

**State of the test game (26 Dec, end of fourth session):** empty lobby, 0 players. Reset it whenever. `quiz_submissions` was empty at the end of the session (all test entries deleted); anything in it now was sent by guests. The game state is test data and may be reset freely, but **quiz submissions are real once guests send them: never delete them, and don't read them out (the host plays).**

---

## 15. Not included

User accounts, an on-screen board or die, digital minigames (except Krillion), sound, more than one game at a time, QR codes on board spaces.
