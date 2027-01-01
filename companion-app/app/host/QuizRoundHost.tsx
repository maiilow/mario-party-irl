'use client';
// The guest quiz round controls on /host: start, Next, Reveal now, End. The TV
// (/quizround) shows it and reveals by itself when the 10 s are up.
import { useCallback, useEffect, useState } from 'react';
import { noteServerDate, serverNow } from '@/lib/serverClock';
import type { QRFilter, QRPublic } from '@/lib/quizround';

export default function QuizRoundHost() {
  const [round, setRound] = useState<QRPublic | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => serverNow());

  const poll = useCallback(async () => {
    try {
      const r = await fetch('/api/quizround/live', { cache: 'no-store' });
      noteServerDate(r.headers.get('date'));
      if (r.ok) setRound(await r.json());
    } catch { /* next poll */ }
  }, []);
  useEffect(() => {
    const first = setTimeout(poll, 0);
    const t = setInterval(() => { poll(); setNow(serverNow()); }, 1500);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [poll]);

  async function control(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await fetch('/api/quizround/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `error ${r.status}`);
      setRound(j);
      setError('');
    } catch (e) {
      setError(`${(e as Error).message}. Press again.`);
    } finally {
      setBusy(false);
    }
  }

  if (!round) return null;
  const cur = round.active ? round.current : null;
  const revealed = !!cur?.answer;
  const left = cur && !revealed ? Math.max(0, Math.ceil((cur.startedAt + round.seconds * 1000 - now) / 1000)) : 0;
  const btn = 'cc-btn flex-1 py-2.5 text-sm font-black disabled:opacity-40';

  return (
    <div className="px-5 pt-4" style={{ background: '#1b2745' }}>
      <div className="cc-card p-4" style={{ outline: round.active ? '2px solid #d4a93e' : 'none' }}>
        <div className="font-black mb-2">📸 Guest quiz {round.active && (cur ? `· ${round.number} of ${round.total}` : '· all done')}</div>
        {!round.active ? (
          <>
            <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>Open /quizround on the TV. Everyone votes on their phone, 10 s each.</p>
            <div className="flex gap-2">
              {(['all', 'photo', 'quote'] as QRFilter[]).map(f => (
                <button key={f} disabled={busy} onClick={() => control({ op: 'start', filter: f })} className={btn}>
                  {f === 'all' ? 'Photos + quotes' : f === 'photo' ? 'Photos' : 'Quotes'}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            {cur && (
              <p className="text-sm font-bold mb-3" style={{ color: 'rgba(255,255,255,0.7)' }}>
                {revealed ? `Revealed: ${cur.answer}` : left > 0 ? `${left} s left` : 'Time’s up, revealing…'} · {round.voted.length} of {round.players.length} voted
              </p>
            )}
            <div className="flex gap-2">
              {cur && !revealed && <button disabled={busy} onClick={() => control({ op: 'reveal' })} className={btn}>Reveal now</button>}
              {(!cur || revealed) && round.left > 0 && <button disabled={busy} onClick={() => control({ op: 'next' })} className={btn}>Next →</button>}
              <button disabled={busy} onClick={() => { if (confirm('End the quiz round?')) control({ op: 'stop' }); }} className="cc-btn-outline flex-1 py-2.5 text-sm font-black disabled:opacity-40">End round</button>
            </div>
          </>
        )}
        {error && <p className="text-xs font-bold mt-2" style={{ color: '#ff9a9a' }}>{error}</p>}
      </div>
    </div>
  );
}
