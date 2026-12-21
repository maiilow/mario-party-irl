-- Players
CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  character TEXT NOT NULL,
  colour TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  coins INTEGER NOT NULL DEFAULT 15,
  stars INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Item definitions (static)
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  effect TEXT NOT NULL,
  price INTEGER NOT NULL,
  shop TEXT NOT NULL,
  weight INTEGER NOT NULL
);

-- Player inventory
CREATE TABLE inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Minigame definitions (static)
CREATE TABLE minigames (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  format TEXT NOT NULL,
  description TEXT
);

-- Minigame rounds
CREATE TABLE minigame_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_number INTEGER NOT NULL,
  minigame_id INTEGER NOT NULL REFERENCES minigames(id),
  teams JSONB,
  results JSONB,
  played_at TIMESTAMPTZ DEFAULT NOW()
);

-- Game state (single row)
CREATE TABLE game_state (
  id INTEGER PRIMARY KEY DEFAULT 1,
  current_round INTEGER NOT NULL DEFAULT 1,
  active_star_space INTEGER NOT NULL DEFAULT 6,
  status TEXT NOT NULL DEFAULT 'waiting'
);

INSERT INTO game_state (id) VALUES (1);

-- Board spaces and secret QR codes
CREATE TABLE spaces (
  id TEXT PRIMARY KEY,
  space_number INTEGER,
  type TEXT NOT NULL,
  area TEXT,
  claimed_by UUID REFERENCES players(id),
  claimed_at TIMESTAMPTZ
);

-- Pending attacks (for Super Shield real-time flow)
CREATE TABLE pending_attacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attacker_id UUID NOT NULL REFERENCES players(id),
  defender_id UUID NOT NULL REFERENCES players(id),
  item_id TEXT NOT NULL REFERENCES items(id),
  amount INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolution TEXT
);

-- Seed: item definitions
INSERT INTO items (id, name, effect, price, shop, weight) VALUES
  ('mushroom',        'Mushroom',        'Move 3 extra spaces',                           3, 'shop1', 6),
  ('super_shield',    'Super Shield',    'Cancel one attack item used on you',            4, 'both',  4),
  ('golden_mushroom', 'Golden Mushroom', 'Move 6 extra spaces',                           5, 'both',  3),
  ('shell',           'Shell',           'One player of your choice loses 5 coins',       5, 'shop2', 5),
  ('custom_dice',     'Custom Dice',     'Choose your roll from 1–10',                    6, 'shop1', 3),
  ('warp_card',       'Warp Card',       'Swap board positions with a player',            6, 'shop2', 3),
  ('boo_bell',        'Boo Bell',        'Steal up to 8 coins from a player',             8, 'shop2', 2);

-- Seed: minigame definitions
INSERT INTO minigames (id, name, format, description) VALUES
  (1,  'Krillion puffer fish',   'solo',     'Everyone plays on their phone; ranking from the game'),
  (2,  'Guess the quote',        'solo',     'Guess which guest a quote or description is about'),
  (3,  'TV clip quiz',           'solo',     'Guess the show or film from a short clip'),
  (4,  'Zoomed-in photo',        'solo',     'Guess which guest is in a zoomed-in photo'),
  (5,  'Happy New Year scramble','solo',     'Make as many words as possible from HAPPY NEW YEAR'),
  (6,  'Blindfold cup crush',    'solo',     'Blindfolded, find and crush a cup; fastest wins'),
  (7,  'Cup head battle',        'solo',     'Balance a cup on your head, knock off others'),
  (8,  'Candle and plate',       'pairs',    'One holds a candle, the other blows it out with a plate'),
  (9,  'Bottle reach',           'trios',    'Place a bottle as far as possible while teammates hold you'),
  (10, 'Cup blow',               'two_team', 'Blow a cup across the table to the other team'),
  (11, 'Puzzle relay',           'two_team', 'Teammates take turns making one move each on a puzzle');

-- Seed: board spaces
INSERT INTO spaces (id, space_number, type, area) VALUES
  ('S1',  1,  'blue',   'Mushroom Kingdom'),
  ('S2',  2,  'shop',   'Mushroom Kingdom'),
  ('S3',  3,  'item',   'Mushroom Kingdom'),
  ('S4',  4,  'blue',   'Mushroom Kingdom'),
  ('S5',  5,  'red',    'Mushroom Kingdom'),
  ('S6',  6,  'star',   'Mushroom Kingdom'),
  ('S7',  7,  'lucky',  'Mushroom Kingdom'),
  ('S8',  8,  'blue',   'Mushroom Kingdom'),
  ('S9',  9,  'item',   'Mushroom Kingdom'),
  ('S10', 10, 'blue',   'Yoshi''s Island'),
  ('S11', 11, 'item',   'Yoshi''s Island'),
  ('S12', 12, 'event',  'Yoshi''s Island'),
  ('S13', 13, 'blue',   'Yoshi''s Island'),
  ('S14', 14, 'red',    'Yoshi''s Island'),
  ('S15', 15, 'star',   'Yoshi''s Island'),
  ('S16', 16, 'blue',   'Yoshi''s Island'),
  ('S17', 17, 'event',  'Boo''s Haunted Mansion'),
  ('S18', 18, 'duel',   'Boo''s Haunted Mansion'),
  ('S19', 19, 'red',    'Boo''s Haunted Mansion'),
  ('S20', 20, 'blue',   'Boo''s Haunted Mansion'),
  ('S21', 21, 'star',   'Boo''s Haunted Mansion'),
  ('S22', 22, 'event',  'Boo''s Haunted Mansion'),
  ('S23', 23, 'item',   'Boo''s Haunted Mansion'),
  ('S24', 24, 'red',    'Bowser''s Castle'),
  ('S25', 25, 'item',   'Bowser''s Castle'),
  ('S26', 26, 'bowser', 'Bowser''s Castle'),
  ('S27', 27, 'red',    'Bowser''s Castle'),
  ('S28', 28, 'duel',   'Bowser''s Castle'),
  ('S29', 29, 'shop',   'Bowser''s Castle'),
  ('S30', 30, 'blue',   'Bowser''s Castle'),
  ('S31', 31, 'blue',   'Rainbow Road'),
  ('S32', 32, 'item',   'Rainbow Road'),
  ('S33', 33, 'red',    'Rainbow Road'),
  ('S34', 34, 'event',  'Rainbow Road'),
  ('S35', 35, 'blue',   'Rainbow Road'),
  ('S36', 36, 'star',   'Rainbow Road'),
  ('S37', 37, 'lucky',  'Rainbow Road'),
  ('S38', 38, 'event',  'Rainbow Road'),
  ('SECRET1', NULL, 'secret', NULL),
  ('SECRET2', NULL, 'secret', NULL),
  ('SECRET3', NULL, 'secret', NULL),
  ('SECRET4', NULL, 'secret', NULL),
  ('SECRET5', NULL, 'secret', NULL);
