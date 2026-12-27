'use client';
// /rejoin: a guest who lost their player link during the game (closed the tab,
// other phone) taps their own photo and gets back to their page. In the lobby
// `/` does the same; once the game has started `/` sends phones without a link here.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useGameState } from '@/lib/useGameState';
import { rejoinAs, rejoinQuestion } from '@/lib/playerLink';
import { PlayerAvatar } from '../PlayerAvatar';

export default function RejoinPage() {
  const router = useRouter();
  const { state, loading } = useGameState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pick(realName: string) {
    if (!confirm(rejoinQuestion(realName))) return;
    setBusy(true);
    setError('');
    try {
      router.push(`/play/${await rejoinAs(realName)}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const players = state ? state.turnOrder.length
    ? state.turnOrder.map(id => state.players[id]).filter(Boolean)
    : Object.values(state.players) : [];

  return (
    <div className="min-h-screen" style={{ background: '#1b2745' }}>
      <div className="w-full max-w-3xl mx-auto px-5 pt-8 pb-12">
        <h1 className="text-3xl font-black" style={{ color: '#d4a93e' }}>Back to your page</h1>
        <p className="font-bold text-white/60 mt-1 mb-6">Lost your player link? Tap your photo.</p>

        {loading && <p className="font-bold text-white/40">Loading…</p>}
        {state && players.length === 0 && (
          <div className="cc-card p-4 font-bold text-white/60">
            Nobody has joined yet. <Link href="/" className="underline">Join the game</Link>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {players.map(p => (
            <button key={p.id} disabled={busy} onClick={() => pick(p.realName)}
              className="cc-card flex flex-col items-center gap-2 p-4 transition-transform active:scale-[0.98] disabled:opacity-50"
              style={{ background: '#223060', color: 'white' }}>
              <PlayerAvatar player={p} size={84} />
              <div className="font-black text-lg leading-tight truncate max-w-full">{p.realName}</div>
              <div className="text-xs font-bold text-white/50 truncate max-w-full">{p.character}</div>
            </button>
          ))}
        </div>
        {error && <p className="text-center font-bold mt-4" style={{ color: '#e05252' }}>{error}</p>}
      </div>
    </div>
  );
}
