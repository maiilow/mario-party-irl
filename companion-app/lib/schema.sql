-- Run this in your Supabase SQL editor (Project → SQL editor → New query).
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE.

-- ── Game state ────────────────────────────────────────────────────────────────
-- One row for the entire game. The full GameStore (current state + undo history)
-- lives here as JSONB. The reducer on the server is the only thing that mutates it.
CREATE TABLE IF NOT EXISTS game_state (
  id INTEGER PRIMARY KEY DEFAULT 1,
  store JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed an empty store if the table is empty.
INSERT INTO game_state (id, store)
SELECT 1, '{"current":null,"history":[]}'::JSONB
WHERE NOT EXISTS (SELECT 1 FROM game_state WHERE id = 1);

-- No user accounts → disable RLS so the anon key can read for Realtime.
ALTER TABLE game_state DISABLE ROW LEVEL SECURITY;

-- ── Player sessions ───────────────────────────────────────────────────────────
-- Maps a browser session token to a player ID so players can reconnect.
CREATE TABLE IF NOT EXISTS player_sessions (
  token TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS on, no policies: only the server (service key) reads or writes links (27 Dec).
ALTER TABLE player_sessions ENABLE ROW LEVEL SECURITY;

-- ── Realtime ──────────────────────────────────────────────────────────────────
-- Clients subscribe to game_state changes to stay in sync without polling.
-- Run once; Supabase ignores duplicates.
ALTER PUBLICATION supabase_realtime ADD TABLE game_state;

-- ── Undo history (added 27 Dec) ───────────────────────────────────────────────
-- The undo snapshots live in their own row, so Realtime (which sends the whole
-- game_state row to every screen on every action) only carries the current state.
-- Only the server reads it: RLS on, no policies.
CREATE TABLE IF NOT EXISTS game_history (
  id INTEGER PRIMARY KEY DEFAULT 1,
  history JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE game_history ENABLE ROW LEVEL SECURITY;
-- Move an existing history over (once): game_state keeps only the current state.
INSERT INTO game_history (id, history)
SELECT 1, COALESCE(store->'history', '[]'::JSONB) FROM game_state WHERE id = 1
ON CONFLICT (id) DO NOTHING;
