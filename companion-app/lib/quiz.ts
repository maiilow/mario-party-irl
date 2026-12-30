// Server-only helpers for the quiz submissions (§8). Uses the service key; the
// table and photo bucket are closed to the public key, so nobody at the party
// can look the submissions up. Never import this from a component.
import { createClient } from '@supabase/supabase-js';
import { GUESTS, QUIZ, VS_BATTLES, type QuizKind } from './game.config';
import type { GameState, QuizPick } from './game.types';

function serverClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!);
}

export function isGuest(name: unknown): name is string {
  return typeof name === 'string' && (GUESTS as readonly string[]).includes(name);
}

export async function addQuote(submitter: string, answer: string, quote: string): Promise<void> {
  const { error } = await serverClient().from('quiz_submissions').insert({ kind: 'quote', submitter, answer, quote });
  if (error) throw new Error(error.message);
}

/** A photo submission: the zoomed-in photo players guess from, and the full photo for the reveal. */
export async function addPhoto(submitter: string, answer: string, zoomed: Blob, full: Blob): Promise<void> {
  const db = serverClient();
  const base = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const paths = [`${base}-zoomed.jpg`, `${base}-full.jpg`];
  for (const [i, blob] of [zoomed, full].entries()) {
    const up = await db.storage.from(QUIZ.photoBucket).upload(paths[i], blob, { contentType: 'image/jpeg' });
    if (up.error) {
      await db.storage.from(QUIZ.photoBucket).remove(paths.slice(0, i));
      throw new Error(up.error.message);
    }
  }
  const { error } = await db.from('quiz_submissions').insert({ kind: 'photo', submitter, answer, photo_path: paths[0], full_path: paths[1] });
  if (error) {
    await db.storage.from(QUIZ.photoBucket).remove(paths);
    throw new Error(error.message);
  }
}

/**
 * Submissions of this kind that a battle between these guests may show.
 * A test submission (game_id set) belongs to that one game only. A game that has
 * test submissions only ever draws those (none left: the battle has none), so a
 * test game never shows a real guest's submission.
 */
async function eligible(state: GameState, kind: QuizKind, guests: string[]) {
  const { data, error } = await serverClient()
    .from('quiz_submissions')
    .select('id, submitter, quote, full_path, game_id')
    .eq('kind', kind);
  if (error) throw new Error(error.message);
  const used = QUIZ.noRepeats ? new Set(state.usedSubmissions ?? []) : new Set<string>();
  const rows = data ?? [];
  const testGame = rows.some(r => r.game_id && r.game_id === state.gameId);
  return rows.filter(r => !guests.includes(r.submitter) && !used.has(r.id)
    && (testGame ? r.game_id === state.gameId : !r.game_id));
}

function duelGuests(state: GameState, attackerId: string, defenderId: string): string[] {
  return [state.players[attackerId]?.realName, state.players[defenderId]?.realName].filter(Boolean);
}

/** How many submissions each quiz battle has left for these two players. */
export async function quizCounts(state: GameState, attackerId: string, defenderId: string): Promise<Record<string, number>> {
  const guests = duelGuests(state, attackerId, defenderId);
  const counts: Record<string, number> = {};
  for (const b of VS_BATTLES) {
    if (b.quiz) counts[b.id] = (await eligible(state, b.quiz, guests)).length;
  }
  return counts;
}

/** A random submission neither player sent, or null if there is none left. */
export async function pickSubmission(state: GameState, kind: QuizKind, attackerId: string, defenderId: string): Promise<QuizPick | null> {
  const pool = await eligible(state, kind, duelGuests(state, attackerId, defenderId));
  if (pool.length === 0) return null;
  const row = pool[Math.floor(Math.random() * pool.length)];
  return kind === 'quote' ? { id: row.id, kind, quote: row.quote ?? '' } : { id: row.id, kind, ...(row.full_path ? { hasFull: true } : {}) };
}

/** Who the submission is about (only asked for when the host reveals it). */
export async function quizAnswer(id: string): Promise<string | null> {
  const { data } = await serverClient().from('quiz_submissions').select('answer').eq('id', id).single();
  return data?.answer ?? null;
}

/** The zoomed-in photo, or with full the full photo for the reveal. */
export async function quizPhoto(id: string, full = false): Promise<Blob | null> {
  const db = serverClient();
  const { data } = await db.from('quiz_submissions').select('photo_path, full_path').eq('id', id).single();
  const path = full ? data?.full_path : data?.photo_path;
  if (!path) return null;
  const file = await db.storage.from(QUIZ.photoBucket).download(path);
  return file.data ?? null;
}

/**
 * Ties every test submission (sender "Test", game_id set) to this game, so a new test
 * game can use them again. Guest submissions (game_id empty) are never touched.
 */
export async function tieTestSubmissions(gameId: string): Promise<{ photos: number; quotes: number }> {
  const { data, error } = await serverClient()
    .from('quiz_submissions')
    .update({ game_id: gameId })
    .eq('submitter', 'Test')
    .not('game_id', 'is', null)
    .select('kind');
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  return { photos: rows.filter(r => r.kind === 'photo').length, quotes: rows.filter(r => r.kind === 'quote').length };
}
