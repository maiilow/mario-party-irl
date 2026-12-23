'use client';

import { useState } from 'react';
import { useGameState } from '@/lib/useGameState';
import {
  CATCHER_PAYOUTS, CONFIG, MINIGAMES, MINIGAME_PAYOUT_OTHER, MINIGAME_PAYOUTS,
  TWO_TEAM_PAYOUTS, VS_BATTLES, WINNER_ONLY_PAYOUT, getMinigame, type MinigameId,
} from '@/lib/game.config';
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

// ── VS battle (quiz battles wait for the host) ────────────────────────────────

function VsBattleCard({ state, busy, run }: {
  state: GameState; busy: boolean; run: (a: Record<string, unknown>) => Promise<void>;
}) {
  const step = state.pendingQueue[0];
  if (!step || step.type !== 'vsBattle') return null;
  const battle = VS_BATTLES.find(b => b.id === step.battleId)!;
  const duelists = [state.players[step.attackerId], state.players[step.defenderId]];

  return (
    <div className="cc-card p-4" style={{ outline: '2px solid #c94dab' }}>
      <div className="font-black mb-1">VS battle: {battle.name}</div>
      <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>
        {battle.howItWorks}. Stake {step.stake} coins. Tap the winner.
      </p>
      <div className="flex gap-2">
        {duelists.map(p => (
          <button
            key={p.id}
            disabled={busy}
            onClick={() => run({ type: 'resolveVsBattle', winnerId: p.id })}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-black disabled:opacity-40"
            style={{ background: '#2d3f7a', color: 'white' }}
          >
            <Avatar player={p} size={20} />
            {p.realName}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Minigame payout ───────────────────────────────────────────────────────────

const PLACE_LABEL: Record<number, string> = { 1: '1st', 2: '2nd', 3: '3rd' };

function MinigamePanel({ state, players, busy, run }: {
  state: GameState; players: Player[]; busy: boolean; run: (a: Record<string, unknown>) => Promise<void>;
}) {
  const drawn = getMinigame(state.minigameId);
  const left = MINIGAMES.length - (state.playedMinigames?.length ?? 0);
  const [gameId, setGameId] = useState<MinigameId>(drawn?.id ?? MINIGAMES[0].id);
  const [marks, setMarks] = useState<Record<string, number>>({}); // playerId → place (1–3)
  const [catcherId, setCatcherId] = useState<string | null>(null);
  const [caught, setCaught] = useState(0);
  const game = MINIGAMES.find(g => g.id === gameId)!;

  function reset() { setMarks({}); setCatcherId(null); setCaught(0); }

  function tap(id: string) {
    if (game.payout === 'catcher') { setCatcherId(catcherId === id ? null : id); return; }
    setMarks(m => {
      const cur = m[id] ?? 0;
      const next = { ...m };
      if (game.payout === 'ranked') {
        if (cur >= 3) delete next[id]; else next[id] = cur + 1;
      } else if (game.payout === 'winnerOnly') {
        return cur === 1 ? {} : { [id]: 1 };
      } else {
        if (cur === 1) delete next[id]; else next[id] = 1;
      }
      return next;
    });
  }

  function chipLabel(id: string): string | null {
    if (game.payout === 'catcher') return catcherId === id ? 'Catcher' : null;
    const m = marks[id];
    if (!m) return null;
    if (game.payout === 'twoTeam') return 'Won';
    return PLACE_LABEL[m];
  }

  const hint =
    game.payout === 'ranked'
      ? `Tap to set 1st / 2nd / 3rd (team members share a place): +${MINIGAME_PAYOUTS[1]} / +${MINIGAME_PAYOUTS[2]} / +${MINIGAME_PAYOUTS[3]}. Everyone else +${MINIGAME_PAYOUT_OTHER}.`
      : game.payout === 'twoTeam'
        ? `Tap everyone on the winning team: +${TWO_TEAM_PAYOUTS.winner} each. The other team +${TWO_TEAM_PAYOUTS.loser}.`
        : game.payout === 'winnerOnly'
          ? `Tap the winner: +${WINNER_ONLY_PAYOUT}. Everyone else gets nothing.`
          : `Tap the catcher and set how many were caught. Catcher +${CATCHER_PAYOUTS.catcherBase} + ${CATCHER_PAYOUTS.perCatch} per catch; everyone else +${CATCHER_PAYOUTS.dodgerBase} − ${CATCHER_PAYOUTS.perCaught} per catch.`;

  const ready =
    game.payout === 'catcher' ? catcherId !== null : Object.keys(marks).length > 0;

  async function pay() {
    if (game.payout === 'catcher') {
      await run({ type: 'payMinigame', gameId, rankings: [], catcherId, caught });
    } else {
      const unmarked = game.payout === 'ranked' ? 4 : 2;
      const rankings = players.map(p => ({ playerId: p.id, rank: marks[p.id] ?? unmarked }));
      await run({ type: 'payMinigame', gameId, rankings });
    }
    reset();
  }

  return (
    <div className="cc-card p-4 flex-1">
      <div className="font-black mb-2">Minigame</div>
      {drawn ? (
        <div className="rounded-xl p-3 mb-3" style={{ background: '#2d3f7a' }}>
          <div className="text-xs font-bold" style={{ color: '#d4a93e' }}>Round {state.round} · {drawn.format}</div>
          <div className="font-black text-lg leading-tight">{drawn.name}</div>
          {drawn.howItWorks && <p className="text-xs font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.7)' }}>{drawn.howItWorks}</p>}
          {drawn.prep && <p className="text-xs font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>Needs: {drawn.prep}</p>}
        </div>
      ) : (
        <button
          disabled={busy || state.phase !== 'minigame' || left === 0}
          onClick={() => run({ type: 'drawMinigame' })}
          className="cc-btn w-full py-2 mb-1 text-sm font-black disabled:opacity-40"
        >
          🎲 Draw minigame
        </button>
      )}
      {!drawn && (
        <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.5)' }}>
          {state.phase === 'minigame' ? `Picks one of the ${left} games not played yet.` : 'Available once the round is over.'}
        </p>
      )}
      <div className="font-black text-sm mb-2">Payout</div>
      <select
        value={gameId}
        onChange={e => { setGameId(e.target.value as MinigameId); reset(); }}
        className="w-full mb-2 px-3 py-2 rounded-xl font-bold text-sm text-white"
        style={{ background: '#2d3f7a', border: 'none', outline: 'none' }}
      >
        {MINIGAMES.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
      <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.5)' }}>{hint}</p>
      <div className="flex flex-wrap gap-2">
        {players.map(p => {
          const label = chipLabel(p.id);
          return (
            <button
              key={p.id}
              disabled={busy}
              onClick={() => tap(p.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold transition-all disabled:opacity-40"
              style={{ background: label ? '#d4a93e' : '#2d3f7a', color: label ? '#1b2745' : 'white' }}
            >
              <Avatar player={p} size={20} />
              {p.realName}{label ? ` · ${label}` : ''}
            </button>
          );
        })}
      </div>
      {game.payout === 'catcher' && (
        <div className="flex items-center gap-2 mt-3 text-sm font-bold">
          Caught
          <AdjustButton label="−" onClick={() => setCaught(c => Math.max(0, c - 1))} />
          <span className="w-6 text-center tabular-nums font-black">{caught}</span>
          <AdjustButton label="+" onClick={() => setCaught(c => Math.min(players.length - 1, c + 1))} />
        </div>
      )}
      <button
        disabled={busy || !ready}
        onClick={pay}
        className="cc-btn w-full mt-3 py-2 text-sm font-black disabled:opacity-40"
      >
        Pay out
      </button>
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────

function Dashboard({ state, pin }: { state: GameState; pin: string }) {
  const [busy, setBusy] = useState(false);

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

        {state.phase === 'minigame' && (
          <div className="cc-card p-4 mb-4 font-bold" style={{ outline: '2px solid #d4a93e' }}>
            🎉 Round {state.round} is over. Run the minigame, pay it out on the right, then tap “Start next round”.
          </div>
        )}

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

        <VsBattleCard state={state} busy={busy} run={run} />

        {/* Minigame payout */}
        <MinigamePanel key={state.minigameId ?? 'none'} state={state} players={players} busy={busy} run={run} />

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
