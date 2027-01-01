'use client';
// The guest quiz round on a player's phone: while an item is up, a full-screen panel
// over the game page to vote (10 s, can change until the time is up), then whether
// they were right. Polls the round every 1.5 s while the page is on screen.
import { useCallback, useEffect, useState } from 'react';
import { GUESTS } from '@/lib/game.config';
import { noteServerDate, serverNow } from '@/lib/serverClock';
import type { QRPublic } from '@/lib/quizround';

const GOLD = '#d4a93e';
const POLL_MS = 1500;

export default function QuizRoundPhone({ token, playerId }: { token: string; playerId: string }) {
  const [round, setRound] = useState<QRPublic | null>(null);
  const [mine, setMine] = useState<{ item: string; guess: string } | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => serverNow());

  const poll = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const r = await fetch('/api/quizround/live', { cache: 'no-store' });
      noteServerDate(r.headers.get('date'));
      if (r.ok) setRound(await r.json());
    } catch { /* next poll */ }
  }, []);
  useEffect(() => {
    const first = setTimeout(poll, 0);
    const t = setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', poll);
    return () => { clearTimeout(first); clearInterval(t); document.removeEventListener('visibilitychange', poll); };
  }, [poll]);

  const cur = round?.active ? round.current : null;
  const inRound = !!round?.players.some(p => p.id === playerId);
  const ticking = !!cur && !cur.answer;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, [ticking]);

  if (!cur || !inRound || hidden === cur.id) return null;

  const revealed = !!cur.answer;
  const secondsLeft = Math.max(0, Math.ceil((cur.startedAt + round!.seconds * 1000 - now) / 1000));
  const myGuess = mine?.item === cur.id ? mine.guess : null;
  const finalVote = round!.votes?.[playerId]?.guess ?? null;

  async function vote(guess: string) {
    setSending(guess);
    setError('');
    try {
      const r = await fetch('/api/quizround/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, guess }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `error ${r.status}`);
      setMine({ item: cur!.id, guess });
      setRound(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(null);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col p-4 overflow-y-auto" style={{ background: '#1b2745', paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
      <div className="flex items-center justify-between mb-3">
        <div className="text-lg font-black" style={{ color: GOLD }}>📸 Guest quiz · {round!.number} of {round!.total}</div>
        <button onClick={() => setHidden(cur.id)} className="text-xs font-bold text-white/50 underline">Hide</button>
      </div>

      {!revealed ? (
        <>
          <div className="text-center mb-3">
            <div className="text-xl font-black">{cur.kind === 'photo' ? 'Who is in the photo?' : 'Who is the quote about?'}</div>
            {cur.kind === 'quote'
              ? <div className="mt-2 px-4 py-3 rounded-2xl text-lg font-bold leading-snug" style={{ background: '#2d3f7a' }}>“{cur.quote}”</div>
              : <div className="text-sm font-bold text-white/60 mt-1">Look at the TV 📺</div>}
          </div>
          <div className="text-center text-5xl font-black mb-3" style={{ color: secondsLeft <= 3 ? '#ff9a9a' : 'white' }}>{secondsLeft}</div>
          {secondsLeft > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {GUESTS.map(g => {
                const picked = myGuess === g;
                return (
                  <button key={g} disabled={!!sending} onClick={() => vote(g)}
                    className="py-4 rounded-2xl text-lg font-black active:scale-[0.98] disabled:opacity-70"
                    style={{ background: picked ? GOLD : '#2d3f7a', color: picked ? '#1b2745' : 'white', outline: picked ? '3px solid #fbf1dc' : 'none' }}>
                    {sending === g ? '…' : g}{picked ? ' ✓' : ''}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-center text-xl font-black text-white/70 mt-4">Time’s up! Watch the TV 📺</div>
          )}
          {myGuess && secondsLeft > 0 && <div className="text-center text-sm font-bold text-white/60 mt-3">You picked {myGuess}. Tap another name to change it.</div>}
          {error && <div className="text-center text-sm font-bold mt-3" style={{ color: '#ff9a9a' }}>{error}</div>}
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
          <div className="text-4xl font-black" style={{ color: GOLD }}>It’s {cur.answer}!</div>
          {finalVote === null
            ? <div className="text-2xl font-black text-white/70">You didn’t vote</div>
            : finalVote === cur.answer
              ? <div className="text-3xl font-black" style={{ color: '#7fd38d' }}>✓ You were right!</div>
              : <div className="text-3xl font-black" style={{ color: '#ff9a9a' }}>✗ Wrong, you picked {finalVote}</div>}
          <div className="text-sm font-bold text-white/50">Next one coming up…</div>
        </div>
      )}
    </div>
  );
}
