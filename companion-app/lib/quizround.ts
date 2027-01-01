// The guest quiz round (/quizround): guest photos and quotes one after another,
// everyone votes on their phone within QUIZROUND_SECONDS, the host reveals who was
// right. Server only (service key). Its state lives in game_state row 2, apart from
// the board game (row 1): the game's screens only listen to row 1, and the game
// itself is only read (players, shown submissions), never changed.
import { createClient } from '@supabase/supabase-js';
import { GUESTS } from './game.config';

export const QUIZROUND_SECONDS = 10;
/** Votes that left the phone just before the end still count. */
const GRACE_MS = 1500;
const ROW = 2;

export type QRFilter = 'all' | 'photo' | 'quote';
export type QRItem = { id: string; kind: 'photo' | 'quote'; quote?: string; hasFull?: boolean };
export type QRState = {
  active: boolean;
  filter: QRFilter;
  queue: string[];                 // still to come, in order
  shown: string[];                 // shown in this round (never again)
  players: { id: string; name: string }[];
  number: number;                  // the current item's number (1, 2, …)
  total: number;                   // items when the round started
  current: (QRItem & { startedAt: number; answer?: string }) | null;
  votes: Record<string, { guess: string; at: number }>; // playerId → vote
};

/** What the phones and the TV get: votes' guesses only after the reveal. */
export type QRPublic = Omit<QRState, 'queue' | 'shown' | 'votes'> & {
  left: number;
  voted: string[];
  votes: Record<string, { guess: string }> | null;
  seconds: number;
};

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_KEY!);
}

const EMPTY: QRState = { active: false, filter: 'all', queue: [], shown: [], players: [], number: 0, total: 0, current: null, votes: {} };

export async function loadRound(): Promise<{ round: QRState; version: string | null }> {
  const { data, error } = await db().from('game_state').select('store, updated_at').eq('id', ROW).maybeSingle();
  if (error) throw new Error(error.message);
  const round = (data?.store as { quizround?: QRState } | null)?.quizround;
  return { round: round ? { ...EMPTY, ...round } : EMPTY, version: (data?.updated_at as string | undefined) ?? null };
}

class Conflict extends Error {}

async function saveRound(round: QRState, version: string | null): Promise<void> {
  const now = new Date().toISOString();
  if (version) {
    const r = await db().from('game_state').update({ store: { quizround: round }, updated_at: now })
      .eq('id', ROW).eq('updated_at', version).select('id');
    if (r.error) throw new Error(r.error.message);
    if (!r.data?.length) throw new Conflict();
  } else {
    const r = await db().from('game_state').insert({ id: ROW, store: { quizround: round }, updated_at: now });
    if (r.error) throw new Conflict(); // someone inserted it first: read it and try again
  }
}

/**
 * Read, change, save; if someone else saved in between, do it again on their version
 * (votes arrive at the same moment). change returns the new round, or a string to refuse.
 */
export async function updateRound(change: (r: QRState) => Promise<QRState | string> | QRState | string): Promise<QRState | string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const { round, version } = await loadRound();
    const next = await change(structuredClone(round));
    if (typeof next === 'string') return next;
    try {
      await saveRound(next, version);
      return next;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
      await new Promise(r => setTimeout(r, 20 + Math.random() * 150));
    }
  }
  return 'Busy, tap again';
}

export function toPublic(r: QRState): QRPublic {
  const { queue, shown, votes, ...rest } = r;
  void shown;
  const revealed = !!r.current?.answer;
  return {
    ...rest,
    left: queue.length,
    voted: Object.keys(votes),
    votes: revealed ? Object.fromEntries(Object.entries(votes).map(([id, v]) => [id, { guess: v.guess }])) : null,
    seconds: QUIZROUND_SECONDS,
  };
}

/** The guest submissions (never test ones) not shown in the game or this round, shuffled. */
export async function remainingIds(filter: QRFilter, exclude: Set<string>): Promise<string[]> {
  let q = db().from('quiz_submissions').select('id, kind').is('game_id', null);
  if (filter !== 'all') q = q.eq('kind', filter);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const ids = (data ?? []).filter(r => (r.kind === 'photo' || r.kind === 'quote') && !exclude.has(r.id)).map(r => r.id as string);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export async function loadItem(id: string): Promise<QRItem | null> {
  const { data } = await db().from('quiz_submissions').select('id, kind, quote, full_path').eq('id', id).maybeSingle();
  if (!data) return null;
  return data.kind === 'quote' ? { id, kind: 'quote', quote: data.quote ?? '' } : { id, kind: 'photo', hasFull: !!data.full_path };
}

/** Can this vote still be counted? */
export function voteProblem(r: QRState, playerId: string, guess: string, now: number): string | null {
  if (!r.active || !r.current) return 'No quiz running';
  if (r.current.answer) return 'Already revealed';
  if (now > r.current.startedAt + QUIZROUND_SECONDS * 1000 + GRACE_MS) return 'Time is up';
  if (!r.players.some(p => p.id === playerId)) return 'You are not in this round';
  if (!(GUESTS as readonly string[]).includes(guess)) return 'Pick a name from the list';
  return null;
}
