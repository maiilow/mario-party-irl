'use client';
// /quizround: the guest photos and quotes back to back, on the TV (host PIN).
// Skips everything already shown in tonight's game, and everything shown in this
// round (remembered on this computer, so a reload carries on where it left off).
// Reads the game but never changes it. Space/Enter: reveal, then next. ←: back.
import { useCallback, useEffect, useState } from 'react';
import DisplayFrame from '../display/DisplayFrame';

type Item = { id: string; kind: 'photo' | 'quote'; quote?: string; hasFull?: boolean };
type Filter = 'all' | 'photo' | 'quote';

const SHOWN_KEY = 'rtm-quizround-shown';
const GOLD = '#d4a93e';

function loadShown(): string[] {
  try { return JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]'); } catch { return []; }
}

const photoUrl = (id: string, full = false) => `/api/quizround?photo=${encodeURIComponent(id)}${full ? '&full=1' : ''}`;

export default function QuizRound() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  // Read on the client only; the server render shows Loading… until the list arrives anyway
  const [shown, setShown] = useState<string[]>(() => (typeof window === 'undefined' ? [] : loadShown()));
  const [queue, setQueue] = useState<Item[] | null>(null); // null: choosing what to play
  const [pos, setPos] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/quizround', { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? 'Could not load'); return j; })
      .then(j => setItems(j.items))
      .catch(e => setError(String(e.message ?? e)));
  }, []);

  const left = (f: Filter) => (items ?? []).filter(i => !shown.includes(i.id) && (f === 'all' || i.kind === f));

  function start(f: Filter) {
    setQueue(left(f));
    setPos(0);
    setRevealed(false);
  }

  const item = queue?.[pos] ?? null;

  // Load the next photo while this one is up
  useEffect(() => {
    const next = queue?.[pos + 1];
    if (next?.kind === 'photo') new Image().src = photoUrl(next.id);
    if (item?.kind === 'photo' && item.hasFull) new Image().src = photoUrl(item.id, true);
  }, [queue, pos, item]);

  const reveal = useCallback(async () => {
    if (!item || busy) return;
    if (answers[item.id]) { setRevealed(true); return; }
    setBusy(true);
    try {
      const r = await fetch(`/api/quizround?answer=${encodeURIComponent(item.id)}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Could not load');
      setAnswers(a => ({ ...a, [item.id]: j.answer }));
      setRevealed(true);
      // Shown: a reload or a later round skips it
      setShown(s => {
        const n = s.includes(item.id) ? s : [...s, item.id];
        localStorage.setItem(SHOWN_KEY, JSON.stringify(n));
        return n;
      });
      setError('');
    } catch (e) {
      setError(`Could not load the answer, press Reveal again (${(e as Error).message})`);
    } finally {
      setBusy(false);
    }
  }, [item, busy, answers]);

  const next = useCallback(() => {
    if (!queue) return;
    setPos(p => Math.min(p + 1, queue.length));
    setRevealed(false);
    setError('');
  }, [queue]);

  const back = useCallback(() => {
    if (!queue || pos === 0) return;
    setPos(p => p - 1);
    setRevealed(true); // the one before was already revealed
  }, [queue, pos]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!queue) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!item) return; if (revealed) next(); else reveal(); }
      else if (e.key === 'ArrowRight') { if (revealed) next(); else reveal(); }
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [queue, item, revealed, next, reveal, back]);

  function startOver() {
    if (!confirm(`Show the ${shown.length} from this round again?`)) return;
    localStorage.removeItem(SHOWN_KEY);
    setShown([]);
  }

  return (
    <DisplayFrame>
      <div className="h-full w-full flex flex-col text-white" style={{ background: '#1b2745' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-8 pt-5 pb-3">
          <div className="text-2xl font-black tracking-wide" style={{ color: GOLD }}>📸 Guest quiz</div>
          {queue && item && (
            <div className="text-lg font-black text-white/70">
              {item.kind === 'photo' ? 'Who is in the photo?' : 'Who is the quote about?'} · {pos + 1} of {queue.length}
            </div>
          )}
          {queue && <button onClick={() => setQueue(null)} className="text-sm font-bold text-white/50 underline">Menu</button>}
        </div>

        {error && <div className="mx-8 mb-2 px-4 py-2 rounded-xl font-bold text-center" style={{ background: '#c24848' }}>{error}</div>}

        {/* Menu */}
        {!queue && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            {!items && !error && <div className="text-white/50 font-bold text-xl">Loading…</div>}
            {items && (
              <>
                <div className="text-lg font-bold text-white/60">Already shown in the game or this round are left out.</div>
                <div className="flex gap-5">
                  {(['all', 'photo', 'quote'] as Filter[]).map(f => (
                    <button key={f} disabled={left(f).length === 0} onClick={() => start(f)}
                      className="cc-btn px-8 py-5 rounded-2xl text-2xl font-black disabled:opacity-40"
                      style={{ background: f === 'all' ? GOLD : '#fbf1dc', color: '#1b2745' }}>
                      {f === 'all' ? 'Photos + quotes' : f === 'photo' ? 'Photos only' : 'Quotes only'}
                      <div className="text-base font-bold opacity-70">{left(f).length} left</div>
                    </button>
                  ))}
                </div>
                <div className="text-sm font-bold text-white/40">Space or Enter: reveal, then next · ←: back</div>
                {shown.length > 0 && (
                  <button onClick={startOver} className="text-sm font-bold text-white/40 underline">
                    Start over ({shown.length} shown in this round)
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Done */}
        {queue && !item && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <div className="text-5xl font-black" style={{ color: GOLD }}>That was all of them! 🎉</div>
            <button onClick={() => setQueue(null)} className="cc-btn px-8 py-4 rounded-2xl text-xl font-black" style={{ background: '#fbf1dc', color: '#1b2745' }}>Menu</button>
          </div>
        )}

        {/* The item */}
        {queue && item && (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-4 px-8 pb-4">
            {item.kind === 'photo' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${item.id}-${revealed && item.hasFull ? 'full' : 'zoom'}`}
                src={photoUrl(item.id, revealed && !!item.hasFull)} alt=""
                className="rounded-2xl" style={{ maxHeight: revealed ? 440 : 520, maxWidth: '100%', objectFit: 'contain', boxShadow: '0 0 0 4px rgba(255,255,255,0.15)' }} />
            ) : (
              <div className="cc-card max-w-4xl px-12 py-10 text-center" style={{ background: '#2d3f7a' }}>
                <div className="text-5xl font-black leading-tight">“{item.quote}”</div>
              </div>
            )}
            {revealed && answers[item.id] && (
              <div className="cc-pop text-6xl font-black" style={{ color: GOLD }}>It’s {answers[item.id]}!</div>
            )}
            <div className="flex gap-4">
              {pos > 0 && (
                <button onClick={back} className="cc-btn-outline px-6 py-3 rounded-full text-lg font-black">← Back</button>
              )}
              {revealed
                ? <button onClick={next} className="cc-btn px-10 py-3 rounded-full text-xl font-black" style={{ background: '#fbf1dc', color: '#1b2745' }}>Next →</button>
                : <button onClick={reveal} disabled={busy} className="cc-btn px-10 py-3 rounded-full text-xl font-black disabled:opacity-50" style={{ background: GOLD, color: '#1b2745' }}>{busy ? 'Loading…' : 'Reveal'}</button>}
            </div>
          </div>
        )}
      </div>
    </DisplayFrame>
  );
}
