-- Quiz submissions for the "Guess the quote" and "Zoomed-in photo" VS battles.
-- Safe to re-run. Run with: node scripts/add-quiz.cjs
--
-- Secret from everyone at the party, the host too: row level security is on and
-- there are no policies, so the public (anon) key can neither read nor write.
-- Only the server (service key) reaches this table and the photo bucket.

CREATE TABLE IF NOT EXISTS quiz_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('quote', 'photo')),
  submitter TEXT NOT NULL,   -- the guest who sent it (a battle never shows it to them)
  answer TEXT NOT NULL,      -- the guest it is about
  quote TEXT,                -- quote submissions
  photo_path TEXT,           -- photo submissions: the zoomed-in photo (path in the quiz-photos bucket)
  full_path TEXT,            -- photo submissions: the full photo, shown when the answer is revealed
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE quiz_submissions ADD COLUMN IF NOT EXISTS full_path TEXT;
-- Test submissions (29 Dec): set to a game's gameId, the submission is only drawn
-- in that game, and before any other. Guest submissions leave it empty.
ALTER TABLE quiz_submissions ADD COLUMN IF NOT EXISTS game_id TEXT;

ALTER TABLE quiz_submissions ENABLE ROW LEVEL SECURITY;

-- Private bucket: photos are only served through /api/quiz/photo/<id>.
INSERT INTO storage.buckets (id, name, public)
VALUES ('quiz-photos', 'quiz-photos', false)
ON CONFLICT (id) DO UPDATE SET public = false;
