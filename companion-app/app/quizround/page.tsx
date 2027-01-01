'use client';
// /quizround: the guest quiz round on the TV (host PIN). Guest photos and quotes one
// after another, random; everyone votes on their phone within 10 s; when the time is
// up this page reveals the answer and who was right or wrong. The host only presses
// Next (here: button, Space or Enter; or on /host). Skips everything the game or this
// round already showed. Reads the board game, never changes it.
import { useCallback, useEffect, useRef, useState } from 'react';
import DisplayFrame from '../display/DisplayFrame';
import { PlayerAvatar } from '../PlayerAvatar';
import { useGameState } from '@/lib/useGameState';
import { noteServerDate, serverNow } from '@/lib/serverClock';
import type { QRFilter, QRPublic } from '@/lib/quizround';

const GOLD = '#d4a93e';
const GREEN = '#3f9a50';
const RED = '#c24848';
/** After the time is up, wait this long for the last votes, then reveal. */
const REVEAL_AFTER_MS = 2000;

const photoUrl = (id: string, full = false) => `/api/quizround?photo=${encodeURIComponent(id)}${full ? '&full=1' : ''}`;

/** The round, fetched every second. */
function useRound() {
  const [round, setRound] = useState<QRPublic | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/quizround/live', { cache: 'no-store' });
      noteServerDate(r.headers.get('date'));
      if (!r.ok) throw new Error(`error ${r.status}`);
      setRound(await r.json());
      setError('');
    } catch (e) {
      setError(`Connection problem (${(e as Error).message}), retrying…`);
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [refresh]);
  return { round, setRound, error, refresh };
}

export default function QuizRound() {
  const { round, setRound, error: connError, refresh } = useRound();
  const { state: game } = useGameState();
  const [counts, setCounts] = useState<Record<QRFilter, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(0); // set by the timer below (reading the clock here breaks the build's prerender)
  useEffect(() => { const t = setInterval(() => setNow(serverNow()), 250); return () => clearInterval(t); }, []);

  const active = !!round?.active;
  const cur = round?.current ?? null;
  const revealed = !!cur?.answer;
  const endsAt = cur ? cur.startedAt + (round?.seconds ?? 10) * 1000 : 0;
  const secondsLeft = cur && !revealed ? (now ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : round?.seconds ?? 10) : 0;

  // Menu: how many are left of each kind
  useEffect(() => {
    if (active) return;
    fetch('/api/quizround', { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? 'Could not load'); return j; })
      .then((j: { items: { kind: 'photo' | 'quote' }[] }) => setCounts({
        all: j.items.length,
        photo: j.items.filter(i => i.kind === 'photo').length,
        quote: j.items.filter(i => i.kind === 'quote').length,
      }))
      .catch(e => setError(String((e as Error).message)));
  }, [active]);

  const control = useCallback(async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const r = await fetch('/api/quizround/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `error ${r.status}`);
      setRound(j);
      setError('');
    } catch (e) {
      setError(`${(e as Error).message}. Press again.`);
      refresh();
    } finally {
      setBusy(false);
    }
  }, [setRound, refresh]);

  // Time is up: reveal (only this page does it, once per item)
  const revealedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!cur || revealed || busy || now < endsAt + REVEAL_AFTER_MS || revealedFor.current === cur.id) return;
    revealedFor.current = cur.id;
    control({ op: 'reveal' });
  }, [cur, revealed, busy, now, endsAt, control]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active || busy) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (!cur || revealed) control({ op: 'next' });
        else control({ op: 'reveal' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, busy, cur, revealed, control]);

  const playerOf = (id: string) => game?.players[id];
  const avatar = (id: string, size: number) => {
    const p = playerOf(id);
    return p ? <PlayerAvatar player={p} size={size} /> : null;
  };

  return (
    <DisplayFrame>
      <div className="h-full w-full flex flex-col text-white" style={{ background: '#1b2745' }}>
        <div className="flex items-center justify-between px-8 pt-5 pb-2">
          <div className="text-2xl font-black tracking-wide" style={{ color: GOLD }}>📸 Guest quiz</div>
          {active && cur && (
            <div className="text-lg font-black text-white/70">
              {cur.kind === 'photo' ? 'Who is in the photo?' : 'Who is the quote about?'} · {round!.number} of {round!.total}
            </div>
          )}
          {active && (
            <button disabled={busy} onClick={() => { if (confirm('End the quiz round?')) control({ op: 'stop' }); }}
              className="text-sm font-bold text-white/50 underline">End round</button>
          )}
        </div>

        {(error || connError) && (
          <div className="mx-8 mb-2 px-4 py-2 rounded-xl font-bold text-center" style={{ background: RED }}>{error || connError}</div>
        )}

        {/* Menu */}
        {round && !active && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <div className="text-lg font-bold text-white/60">Everyone votes on their phone · 10 seconds each · already shown ones are left out</div>
            <div className="flex gap-5">
              {(['all', 'photo', 'quote'] as QRFilter[]).map(f => (
                <button key={f} disabled={busy || !counts || counts[f] === 0} onClick={() => control({ op: 'start', filter: f })}
                  className="cc-btn px-8 py-5 rounded-2xl text-2xl font-black disabled:opacity-40"
                  style={{ background: f === 'all' ? GOLD : '#fbf1dc', color: '#1b2745' }}>
                  {f === 'all' ? 'Photos + quotes' : f === 'photo' ? 'Photos only' : 'Quotes only'}
                  <div className="text-base font-bold opacity-70">{counts ? `${counts[f]} left` : '…'}</div>
                </button>
              ))}
            </div>
          </div>
        )}
        {!round && <div className="flex-1 flex items-center justify-center text-white/50 font-bold text-xl">Loading…</div>}

        {/* All done */}
        {active && !cur && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <div className="text-5xl font-black" style={{ color: GOLD }}>That was all of them! 🎉</div>
            <button disabled={busy} onClick={() => control({ op: 'stop' })} className="cc-btn px-8 py-4 rounded-2xl text-xl font-black" style={{ background: '#fbf1dc', color: '#1b2745' }}>Back to the menu</button>
          </div>
        )}

        {/* The item */}
        {active && cur && (
          <div className="flex-1 min-h-0 flex gap-6 px-8 pb-5">
            <div className="flex-1 min-w-0 flex flex-col items-center justify-center gap-3">
              {cur.kind === 'photo' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${cur.id}-${revealed && cur.hasFull ? 'full' : 'zoom'}`}
                  src={photoUrl(cur.id, revealed && !!cur.hasFull)} alt=""
                  className="rounded-2xl" style={{ maxHeight: revealed ? 470 : 540, maxWidth: '100%', objectFit: 'contain', boxShadow: '0 0 0 4px rgba(255,255,255,0.15)' }} />
              ) : (
                <div className="cc-card max-w-3xl px-10 py-8 text-center" style={{ background: '#2d3f7a' }}>
                  <div className="text-4xl font-black leading-tight">“{cur.quote}”</div>
                </div>
              )}
              {revealed && <div className="cc-pop text-6xl font-black" style={{ color: GOLD }}>It’s {cur.answer}!</div>}
            </div>

            {/* Right side: timer and votes, then who was right */}
            <div className="w-80 shrink-0 flex flex-col gap-3 justify-center">
              {!revealed ? (
                <>
                  <div className="cc-card text-center py-4" style={{ background: secondsLeft <= 3 ? RED : '#2d3f7a' }}>
                    <div className="text-8xl font-black leading-none">{secondsLeft}</div>
                    <div className="text-base font-bold text-white/70 mt-1">{secondsLeft > 0 ? 'Vote on your phone!' : 'Time’s up…'}</div>
                  </div>
                  <div className="text-base font-black text-white/70">{round!.voted.length} of {round!.players.length} voted</div>
                  <div className="grid grid-cols-2 gap-2">
                    {round!.players.map(p => {
                      const has = round!.voted.includes(p.id);
                      return (
                        <div key={p.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 font-black text-sm" style={{ background: has ? '#2d3f7a' : '#18223f', opacity: has ? 1 : 0.5 }}>
                          {avatar(p.id, 24)}<span className="truncate flex-1">{p.name}</span>{has ? '✅' : ''}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <VoteResults round={round!} answer={cur.answer!} avatar={avatar} />
              )}
              <button disabled={busy} onClick={() => control({ op: revealed ? 'next' : 'reveal' })}
                className="cc-btn w-full py-3 rounded-full text-xl font-black disabled:opacity-50"
                style={{ background: revealed ? '#fbf1dc' : GOLD, color: '#1b2745' }}>
                {busy ? '…' : revealed ? (round!.left > 0 ? 'Next →' : 'Finish') : 'Reveal now'}
              </button>
            </div>
          </div>
        )}
      </div>
    </DisplayFrame>
  );
}

function VoteResults({ round, answer, avatar }: { round: QRPublic; answer: string; avatar: (id: string, size: number) => React.ReactNode }) {
  const votes = round.votes ?? {};
  const right = round.players.filter(p => votes[p.id]?.guess === answer);
  const wrong = round.players.filter(p => votes[p.id] && votes[p.id].guess !== answer);
  const none = round.players.filter(p => !votes[p.id]);
  const row = (p: { id: string; name: string }, bg: string, extra?: string) => (
    <div key={p.id} className="cc-pop flex items-center gap-2 rounded-xl px-2 py-1.5 font-black text-sm" style={{ background: bg }}>
      {avatar(p.id, 24)}<span className="truncate flex-1">{p.name}</span>{extra && <span className="text-xs opacity-80 truncate">{extra}</span>}
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="text-base font-black" style={{ color: '#7fd38d' }}>✓ Right ({right.length})</div>
      <div className="grid grid-cols-2 gap-2">{right.map(p => row(p, GREEN))}</div>
      {wrong.length > 0 && <div className="text-base font-black mt-1" style={{ color: '#ff9a9a' }}>✗ Wrong ({wrong.length})</div>}
      <div className="grid grid-cols-1 gap-1.5">{wrong.map(p => row(p, RED, votes[p.id].guess))}</div>
      {none.length > 0 && <div className="text-xs font-bold text-white/50 mt-1">No vote: {none.map(p => p.name).join(', ')}</div>}
    </div>
  );
}
