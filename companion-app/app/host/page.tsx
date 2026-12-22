'use client';

import { useState } from 'react';
import { useGameState } from '@/lib/useGameState';
import { CONFIG, MINIGAME_PAYOUTS, MINIGAME_PAYOUT_OTHER } from '@/lib/game.config';
import type { GameState, Player } from '@/lib/game.types';

// ── Helpers ──────────────────────────────────────────────────────────────────

function Avatar({ player, size = 36 }: { player: Player; size?: number }) {
  return (
    <div
      className="rounded-full flex items-center justify-center font-black text-white shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.4, background: player.color }}
    >
      {player.character[0].toUpperCase()}
    </div>
  );
}

function AdjustButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-7 h-7 rounded-full flex items-center justify-center font-black text-sm"
      style={{ background: 'rgba(255,255,255,0.1)', color: 'white' }}
    >
      {label}
    </button>
  );
}

// ── API helpers ───────────────────────────────────────────────────────────────

async function post(pin: string, action: Record<string, unknown>) {
  const res = await fetch('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: { id: crypto.randomUUID(), ...action }, pin }),
  });
  if (!res.ok) {
    const d = await res.json();
    throw new Error(d.error ?? 'Failed');
  }
}

// ── PIN gate ──────────────────────────────────────────────────────────────────

function PinGate({ onUnlock }: { onUnlock: (pin: string) => void }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  async function check() {
    // Validate by calling a benign host action (undo with no history is a no-op)
    const res = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: { id: crypto.randomUUID(), type: 'undo' }, pin }),
    });
    if (res.status === 403) { setErr('Wrong PIN'); return; }
    onUnlock(pin);
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-8" style={{ background: '#1b2745' }}>
      <h1 className="text-3xl font-black" style={{ color: '#d4a93e' }}>Host Dashboard</h1>
      <div className="cc-card p-6 w-full max-w-xs flex flex-col gap-4">
        <input
          type="password"
          placeholder="Enter host PIN"
          value={pin}
          onChange={e => { setPin(e.target.value); setErr(''); }}
          onKeyDown={e => e.key === 'Enter' && check()}
          className="w-full px-4 py-3 rounded-xl font-bold text-white text-center text-xl"
          style={{ background: '#2d3f7a', border: 'none', outline: 'none' }}
        />
        {err && <p className="text-center text-sm font-bold" style={{ color: '#e05252' }}>{err}</p>}
        <button onClick={check} className="cc-btn py-3 font-black text-base">Unlock</button>
      </div>
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────

function Dashboard({ state, pin }: { state: GameState; pin: string }) {
  const [busy, setBusy] = useState(false);
  const [mgWinner, setMgWinner] = useState<string | null>(null);

  const players = Object.values(state.players).sort(
    (a, b) => b.stars - a.stars || b.coins - a.coins,
  );

  async function run(action: Record<string, unknown>) {
    setBusy(true);
    try { await post(pin, action); } catch (e) { alert((e as Error).message); }
    setBusy(false);
  }

  async function adjust(playerId: string, coinDelta?: number, starDelta?: number) {
    await run({ type: 'hostAdjust', playerId, ...(coinDelta ? { coinDelta } : {}), ...(starDelta ? { starDelta } : {}) });
  }

  async function payMinigame(winnerId: string) {
    const others = players.filter(p => p.id !== winnerId);
    const rankings = [
      { playerId: winnerId, rank: 1 },
      ...others.map((p, i) => ({ playerId: p.id, rank: 2 + i })),
    ];
    await run({ type: 'payMinigame', rankings, format: 'solo' });
    setMgWinner(null);
  }

  async function moveStar(spot: 1 | 2 | 3 | 4) {
    await run({ type: 'moveStar', newSpot: spot });
  }

  const recentLog = [...state.log].reverse().slice(0, 8);

  return (
    <div className="min-h-screen p-6 flex gap-6" style={{ background: '#1b2745' }}>
      {/* Left — player table */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between mb-5">
          <div>
            <h1 className="text-2xl font-black">Host dashboard</h1>
            <p className="text-sm font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Round {state.round} of {CONFIG.rounds} · {players.length} players
            </p>
          </div>
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={() => run({ type: 'undo' })}
              className="cc-btn-outline px-5 py-2 text-sm font-black flex items-center gap-1 disabled:opacity-40"
            >
              ↺ Undo
            </button>
            <button
              disabled={busy}
              onClick={() => run({ type: 'nextRound' })}
              className="cc-btn px-5 py-2 text-sm font-black disabled:opacity-40"
            >
              Start next round
            </button>
          </div>
        </div>

        {/* Table header */}
        <div className="grid gap-2">
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] text-xs font-black px-4 py-1"
            style={{ color: 'rgba(255,255,255,0.4)' }}>
            <span>Player</span>
            <span className="text-center">Stars</span>
            <span className="text-center">Coins</span>
            <span className="text-center">Items</span>
            <span className="text-center">Space</span>
          </div>

          {players.map(p => (
            <div key={p.id} className="cc-card grid grid-cols-[2fr_1fr_1fr_1fr_1fr] items-center gap-2 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar player={p} size={32} />
                <span className="font-bold truncate">{p.realName}</span>
              </div>
              {/* Stars */}
              <div className="flex items-center justify-center gap-1.5">
                <AdjustButton label="−" onClick={() => adjust(p.id, undefined, -1)} />
                <span className="font-black w-5 text-center tabular-nums">{p.stars}</span>
                <AdjustButton label="+" onClick={() => adjust(p.id, undefined, 1)} />
              </div>
              {/* Coins */}
              <div className="flex items-center justify-center gap-1.5">
                <AdjustButton label="−" onClick={() => adjust(p.id, -1)} />
                <span className="font-black w-6 text-center tabular-nums">{p.coins}</span>
                <AdjustButton label="+" onClick={() => adjust(p.id, 1)} />
              </div>
              {/* Items */}
              <div className="flex justify-center">
                <span className="text-sm font-bold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(255,255,255,0.1)' }}>
                  {p.items.length} of {CONFIG.itemLimit}
                </span>
              </div>
              {/* Space */}
              <div className="text-center font-bold">{p.space ?? '—'}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right sidebar */}
      <div className="w-64 shrink-0 flex flex-col gap-4">
        {/* Star location */}
        <div className="cc-card p-4">
          <div className="font-black mb-3">Star location</div>
          <div className="grid grid-cols-4 gap-2">
            {([1, 2, 3, 4] as const).map(spot => (
              <button
                key={spot}
                disabled={busy}
                onClick={() => moveStar(spot)}
                className="py-2 rounded-xl font-black text-lg transition-all disabled:opacity-40"
                style={{
                  background: state.starSpot === spot ? '#d4a93e' : 'rgba(255,255,255,0.08)',
                  color: state.starSpot === spot ? '#1b2745' : 'white',
                }}
              >
                {spot}
              </button>
            ))}
          </div>
        </div>

        {/* Minigame winner */}
        <div className="cc-card p-4 flex-1">
          <div className="font-black mb-1">Minigame winner</div>
          <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Tap the winner to pay out {MINIGAME_PAYOUTS[1]} coins. Others get {MINIGAME_PAYOUT_OTHER}.
          </p>
          <div className="flex flex-wrap gap-2">
            {players.map(p => (
              <button
                key={p.id}
                disabled={busy}
                onClick={() => payMinigame(p.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold transition-all disabled:opacity-40"
                style={{ background: mgWinner === p.id ? '#d4a93e' : '#2d3f7a', color: 'white' }}
              >
                <Avatar player={p} size={20} />
                {p.realName}
              </button>
            ))}
          </div>
        </div>

        {/* Latest changes */}
        {recentLog.length > 0 && (
          <div className="cc-card p-4">
            <div className="font-black mb-3">Latest changes</div>
            <div className="space-y-1.5">
              {recentLog.map(entry => (
                <p key={entry.id} className="text-xs font-semibold leading-snug"
                  style={{ color: 'rgba(255,255,255,0.65)' }}>
                  {entry.description}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function HostPage() {
  const { state, loading } = useGameState();
  const [pin, setPin] = useState<string | null>(null);

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#1b2745' }}>
        <p className="font-bold" style={{ color: 'rgba(255,255,255,0.4)' }}>Loading…</p>
      </div>
    );
  }

  if (!pin) return <PinGate onUnlock={setPin} />;

  return <Dashboard state={state} pin={pin} />;
}
