'use client';

import { useEffect, useRef, useState } from 'react';
import { useGameState } from '@/lib/useGameState';
import {
  BONUS_STARS, CATCHER_PAYOUTS, CHARACTERS, CONFIG, ITEMS, MINIGAMES, MINIGAME_PAYOUT_OTHER, MINIGAME_PAYOUTS,
  MINIGAME_LETTERS, MINIGAME_TEAMS, RULE_CHANGES, TOP_TWO_PAYOUTS, TWO_TEAM_PAYOUTS, VS_BATTLES, getMinigame, teamName, type Material, type MinigameId,
} from '@/lib/game.config';
import type { GameState, Player } from '@/lib/game.types';
import { newActionId } from '@/lib/actionId';
import { useCountdown } from '@/lib/useCountdown';
import { ITEM_ICON } from '@/lib/itemDisplay';
import { bonusStarsInPlay, isActive, quizWinner } from '@/lib/reducer';
import { PlayerAvatar } from '../PlayerAvatar';
import QuizRoundHost from './QuizRoundHost';

// ── Helpers ──────────────────────────────────────────────────────────────────

function Avatar({ player, size = 36 }: { player: Player; size?: number }) {
  return <PlayerAvatar player={player} size={size} />;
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

// The host is signed in by cookie (proxy.ts asks for the PIN before /host opens).
async function post(action: Record<string, unknown>) {
  const res = await fetch('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: { id: newActionId(), ...action } }),
  });
  if (!res.ok) {
    const d = await res.json();
    throw new Error(d.error ?? 'Failed');
  }
}

// ── VS battle (quiz battles wait for the host) ────────────────────────────────

function VsBattleCard({ state, busy, run }: {
  state: GameState; busy: boolean; run: (a: Record<string, unknown>) => Promise<unknown>;
}) {
  const step = state.pendingQueue[0];
  const quiz = step?.type === 'vsBattle' ? step.quiz : undefined;
  const left = useCountdown(quiz?.startedAt, CONFIG.quizGuessSeconds);
  // Time is up: reveal (the phones ask for it too; the server only reveals once)
  const timeUp = !!quiz && !quiz.answer && left === 0;
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!timeUp || !quiz || sent.current === quiz.id) return;
    sent.current = quiz.id;
    run({ type: 'revealQuizAnswer' });
  }, [timeUp, quiz, run]);
  if (!step || step.type !== 'vsBattle') return null;
  const battle = VS_BATTLES.find(b => b.id === step.battleId)!;
  const duelists = [state.players[step.attackerId], state.players[step.defenderId]];
  const guesses = quiz?.guesses ?? {};
  const players = state.turnOrder.filter(id => isActive(state, id)).map(id => state.players[id]);
  const waitingFor = players.filter(p => !guesses[p.id]);
  const winnerId = quizWinner(step);
  const winner = winnerId ? state.players[winnerId] : null;
  const stage = !quiz ? '' : quiz.answer ? 'Revealed' : !quiz.startedAt ? 'Waiting for both to tap Ready' : left === null ? '' : `Guessing: ${left} s left`;

  return (
    <div className="cc-card p-4" style={{ outline: '2px solid #c94dab' }}>
      <div className="font-black mb-1">VS battle: {battle.name} · {step.stake} coins</div>
      <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>
        {quiz
          ? `${stage}. Everyone guesses on their phone; the answer shows when all have guessed or after ${CONFIG.quizGuessSeconds} s. Then pay out: the right duelist wins, if both are right the faster one.`
          : `${battle.howItWorks}. Stake ${step.stake} coins.`}
      </p>
      {/* Every player: ready, guessing, locked in (hidden until the reveal), or their guess right or wrong */}
      <div className="flex flex-col gap-1 mb-3">
        {(quiz ? [...duelists, ...players.filter(p => !duelists.includes(p))] : duelists).map(p => {
          const g = guesses[p.id];
          const right = quiz?.answer && g === quiz.answer;
          const duel = duelists.includes(p);
          return (
            <div key={p.id} className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm font-bold" style={{ background: duel ? '#2d3f7a' : '#223060' }}>
              <Avatar player={p} size={20} />
              <span className="flex-1">{p.realName}{duel ? ' ⚔️' : ''}</span>
              <span style={{ color: quiz?.answer ? (right ? '#7fd37f' : '#e87a7a') : g ? '#7fd37f' : 'rgba(255,255,255,0.5)' }}>
                {quiz?.answer ? `${g ?? 'no guess'} ${right ? '✓' : '✗'}`
                  : !quiz?.startedAt ? (duel ? (quiz?.ready?.includes(p.id) ? '✅ ready' : 'not ready') : '')
                  : g ? '✓ locked in' : 'guessing…'}
              </span>
            </div>
          );
        })}
      </div>
      {quiz && (quiz.answer
        ? <>
            <div className="mb-3 px-3 py-2 rounded-xl font-black text-center" style={{ background: '#fbf1dc', color: '#1b2745' }}>Answer: {quiz.answer}</div>
            <button disabled={busy} onClick={() => run({ type: 'resolveVsBattle' })}
              className="cc-btn w-full py-2.5 font-black disabled:opacity-40">
              {winner ? `Pay out: ${winner.realName} wins ${step.stake} coins` : '🤝 Pay out: a tie, both keep their coins'}
            </button>
          </>
        : <button disabled={busy} onClick={() => run({ type: 'revealQuizAnswer' })} className="cc-btn-outline w-full py-2.5 font-black disabled:opacity-40">
            {waitingFor.length === 0 ? 'Reveal the answer' : `Reveal now (${waitingFor.length} not guessed yet)`}
          </button>)}
    </div>
  );
}

// ── Minigame payout ───────────────────────────────────────────────────────────
// The host drags player chips into the places that apply to the game's payout
// type. Everyone not placed stays in the last zone ("Everyone else" etc.).

type MinigamePayoutType = (typeof MINIGAMES)[number]['payout'];
type Zone = { key: string; label: string; pays: string; max?: number };

const POOL = 'pool';

function zonesFor(payout: MinigamePayoutType): Zone[] {
  switch (payout) {
    case 'ranked':
      return [
        { key: '1', label: '1st', pays: `+${MINIGAME_PAYOUTS[1]}` },
        { key: '2', label: '2nd', pays: `+${MINIGAME_PAYOUTS[2]}` },
        { key: '3', label: '3rd', pays: `+${MINIGAME_PAYOUTS[3]}` },
        { key: POOL, label: 'Everyone else', pays: `+${MINIGAME_PAYOUT_OTHER}` },
      ];
    case 'twoTeam':
      return [
        { key: 'win', label: 'Winning team', pays: `+${TWO_TEAM_PAYOUTS.winner} each` },
        { key: POOL, label: 'Losing team', pays: `+${TWO_TEAM_PAYOUTS.loser} each` },
      ];
    case 'topTwo':
      return [
        { key: 'win', label: `Winners (the ${TOP_TWO_PAYOUTS.winners} fastest)`, pays: `+${TOP_TWO_PAYOUTS.winner} each`, max: TOP_TWO_PAYOUTS.winners },
        { key: POOL, label: 'Everyone else', pays: `+${TOP_TWO_PAYOUTS.other}` },
      ];
    case 'catcher':
      return [
        { key: 'catcher', label: 'Catcher', pays: `+${CATCHER_PAYOUTS.catcherBase} + ${CATCHER_PAYOUTS.perCatch} per catch`, max: 1 },
        { key: POOL, label: 'Dodgers', pays: `+${CATCHER_PAYOUTS.dodgerBase} − ${CATCHER_PAYOUTS.perCaught} per catch` },
      ];
  }
}

function PlayerChip({ player, onPointerDown, ghost }: {
  player: Player; onPointerDown?: (e: React.PointerEvent) => void; ghost?: boolean;
}) {
  return (
    <div
      onPointerDown={onPointerDown}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold select-none"
      style={{
        background: ghost ? '#d4a93e' : '#2d3f7a',
        color: ghost ? '#1b2745' : 'white',
        cursor: ghost ? 'grabbing' : 'grab',
        touchAction: 'none',
        boxShadow: ghost ? '0 8px 24px rgba(0,0,0,0.4)' : undefined,
      }}
    >
      <Avatar player={player} size={20} />
      {player.realName}
    </div>
  );
}

function MinigamePanel({ state, players, busy, run, onPaid }: {
  state: GameState; players: Player[]; busy: boolean; run: (a: Record<string, unknown>) => Promise<boolean>; onPaid: () => void;
}) {
  const drawn = getMinigame(state.minigameId);
  const letterSpec = drawn ? MINIGAME_LETTERS[drawn.id] : undefined;
  const left = MINIGAMES.length - (state.playedMinigames?.length ?? 0);
  const [gameId, setGameId] = useState<MinigameId>(drawn?.id ?? MINIGAMES[0].id);
  // The drawn catcher starts in the Catcher zone (the host can still drag someone else there)
  const drawnCatcher = (id: MinigameId) => {
    const spec = MINIGAME_TEAMS[id];
    const c = id === state.minigameId && spec && 'catcher' in spec ? state.minigameTeams?.[0]?.[0] : undefined;
    return c ? { [c]: 'catcher' } : {};
  };
  const [zoneOf, setZoneOf] = useState<Record<string, string>>(() => drawnCatcher(drawn?.id ?? MINIGAMES[0].id)); // playerId → zone key (missing = pool)
  const [caught, setCaught] = useState(0);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over: string | null } | null>(null);
  const draggingId = useRef<string | null>(null);
  const game = MINIGAMES.find(g => g.id === gameId)!;
  const zones = zonesFor(game.payout);

  function reset(id: MinigameId = gameId) { setZoneOf(drawnCatcher(id)); setCaught(0); }
  // A new draw (or New catcher) puts the drawn catcher in place
  const teamsKey = `${state.minigameId}:${JSON.stringify(state.minigameTeams ?? null)}`;
  const [seenTeams, setSeenTeams] = useState(teamsKey);
  if (seenTeams !== teamsKey) {
    setSeenTeams(teamsKey);
    if (state.minigameId) { setGameId(state.minigameId); setZoneOf(drawnCatcher(state.minigameId)); setCaught(0); }
  }

  const inZone = (key: string) => players.filter(p => (zoneOf[p.id] ?? POOL) === key);

  // Team games: a player's teammates move with them (one place per team)
  const teamOf = (id: string) => (gameId === state.minigameId && zones.every(z => z.max !== 1)
    ? state.minigameTeams?.find(t => t.includes(id)) : undefined) ?? [id];

  function drop(playerId: string, key: string) {
    const zone = zones.find(z => z.key === key);
    if (!zone) return;
    const mates = teamOf(playerId).filter(id => players.some(p => p.id === id));
    if (mates.length > 1) {
      setZoneOf(prev => {
        const next = { ...prev };
        for (const id of mates) { if (key === POOL) delete next[id]; else next[id] = key; }
        return next;
      });
      return;
    }
    setZoneOf(prev => {
      const next = { ...prev };
      // A full zone (max players): the one placed there first goes back to the pool.
      if (zone.max !== undefined && key !== POOL) {
        const there = Object.keys(next).filter(id => next[id] === key && id !== playerId);
        if (there.length >= zone.max) delete next[there[0]];
      }
      if (key === POOL) delete next[playerId]; else next[playerId] = key;
      return next;
    });
  }

  // Pointer-based drag: works with mouse and touch.
  function zoneAt(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y)?.closest('[data-zone]');
    return el?.getAttribute('data-zone') ?? null;
  }

  function startDrag(playerId: string, e: React.PointerEvent) {
    if (busy) return;
    e.preventDefault();
    draggingId.current = playerId;
    setDrag({ id: playerId, x: e.clientX, y: e.clientY, over: zoneAt(e.clientX, e.clientY) });
  }

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) =>
      setDrag(d => d && { ...d, x: e.clientX, y: e.clientY, over: zoneAt(e.clientX, e.clientY) });
    const up = (e: PointerEvent) => {
      const key = zoneAt(e.clientX, e.clientY);
      if (draggingId.current && key) drop(draggingId.current, key);
      draggingId.current = null;
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id]);

  const placed = Object.keys(zoneOf).length;
  const catcherId = Object.entries(zoneOf).find(([, k]) => k === 'catcher')?.[0] ?? null;
  const ready = game.payout === 'catcher' ? catcherId !== null : placed > 0;

  async function pay() {
    let ok: boolean;
    if (game.payout === 'catcher') {
      ok = await run({ type: 'payMinigame', gameId, rankings: [], catcherId, caught });
    } else {
      const rankings = players.map(p => {
        const k = zoneOf[p.id];
        const rank = game.payout === 'ranked' ? (k ? Number(k) : 4) : (k === 'win' ? 1 : 2);
        return { playerId: p.id, rank };
      });
      ok = await run({ type: 'payMinigame', gameId, rankings });
    }
    reset();
    if (ok) onPaid();
  }

  const dragged = drag ? players.find(p => p.id === drag.id) : null;

  return (
    <div className="cc-card p-4 flex-1">
      <div className="font-black mb-2">Minigame</div>
      {drawn ? (
        <div className="rounded-xl p-3 mb-3" style={{ background: '#2d3f7a' }}>
          <div className="text-xs font-bold" style={{ color: '#d4a93e' }}>Round {state.round} · {drawn.format}</div>
          <div className="font-black text-lg leading-tight">{drawn.name}</div>
          {drawn.howItWorks && <p className="text-xs font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.7)' }}>{drawn.howItWorks}</p>}
          {drawn.materials.length > 0 && <p className="text-xs font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>Needs: {drawn.materials.map((m: Material) => `${m.item} (${m.amount})`).join(', ')}</p>}
          {!state.minigameResult && left > 0 && (
            <button disabled={busy} onClick={() => run({ type: 'redrawMinigame' })}
              className="mt-2 px-3 py-1.5 rounded-lg text-xs font-black disabled:opacity-40" style={{ background: '#1b2745' }}>
              🔀 Draw another game (this one goes back in the pool)
            </button>
          )}
          {state.minigameTeams && (
            <div className="mt-2 flex flex-col gap-1">
              {state.minigameTeams.map((team, i) => (
                <div key={i} className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                  <span className="font-black" style={{ color: '#d4a93e' }}>{teamName(state.minigameId, i)}:</span>
                  {team.map(id => state.players[id] && (
                    <span key={id} className="flex items-center gap-1"><Avatar player={state.players[id]} size={16} />{state.players[id].realName}</span>
                  ))}
                </div>
              ))}
              <button disabled={busy} onClick={() => run({ type: 'drawTeams' })}
                className="self-start mt-1 px-3 py-1.5 rounded-lg text-xs font-black disabled:opacity-40" style={{ background: '#1b2745' }}>
                🔀 {drawn && MINIGAME_TEAMS[drawn.id] && 'catcher' in MINIGAME_TEAMS[drawn.id]! ? 'New catcher' : 'New teams'}
              </button>
            </div>
          )}
          {letterSpec && (
            <div className="mt-2">
              <p className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.7)' }}>Categories: {letterSpec.categories.join(', ')}</p>
              <div className="flex items-center gap-2 mt-2">
                {(state.minigameLetters ?? []).map((l, i) => (
                  <span key={i} className="w-9 h-9 rounded-lg flex items-center justify-center font-black text-lg" style={{ background: '#1b2745' }}>{l}</span>
                ))}
                {(state.minigameLetters?.length ?? 0) < letterSpec.rounds && (
                  <button disabled={busy} onClick={() => run({ type: 'drawLetter' })} className="cc-btn px-3 py-2 text-sm font-black disabled:opacity-40">
                    🔤 Letter for round {(state.minigameLetters?.length ?? 0) + 1} of {letterSpec.rounds}
                  </button>
                )}
              </div>
            </div>
          )}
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
        onChange={e => { setGameId(e.target.value as MinigameId); reset(e.target.value as MinigameId); }}
        className="w-full mb-2 px-3 py-2 rounded-xl font-bold text-sm text-white"
        style={{ background: '#2d3f7a', border: 'none', outline: 'none' }}
      >
        {MINIGAMES.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
      <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.5)' }}>
        Drag names into place.{gameId === state.minigameId && state.minigameTeams ? ' A team moves together.' : game.payout === 'ranked' ? ' Team members share a place.' : ''}
      </p>

      <div className="flex flex-col gap-2">
        {zones.map(z => {
          const members = inZone(z.key);
          const hot = drag?.over === z.key;
          return (
            <div
              key={z.key}
              data-zone={z.key}
              className="rounded-xl p-2 transition-colors"
              style={{
                background: hot ? 'rgba(212,169,62,0.18)' : 'rgba(255,255,255,0.04)',
                border: `2px ${z.key === POOL ? 'solid' : 'dashed'} ${hot ? '#d4a93e' : 'rgba(255,255,255,0.12)'}`,
                minHeight: z.key === POOL ? 48 : 44,
              }}
            >
              <div className="flex items-baseline justify-between px-1 mb-1">
                <span className="text-xs font-black" style={{ color: z.key === POOL ? 'rgba(255,255,255,0.6)' : '#d4a93e' }}>{z.label}</span>
                <span className="text-xs font-bold" style={{ color: 'rgba(255,255,255,0.45)' }}>{z.pays}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {members.map(p => (
                  <div key={p.id} style={{ opacity: drag?.id === p.id ? 0.3 : 1 }}>
                    <PlayerChip player={p} onPointerDown={e => startDrag(p.id, e)} />
                  </div>
                ))}
              </div>
            </div>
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
      <div className="flex gap-2 mt-3">
        <button
          disabled={busy || placed === 0}
          onClick={() => reset()}
          className="cc-btn-outline px-4 py-2 text-sm font-black disabled:opacity-40"
        >
          Clear
        </button>
        <button
          disabled={busy || !ready}
          onClick={pay}
          className="cc-btn flex-1 py-2 text-sm font-black disabled:opacity-40"
        >
          Pay out
        </button>
      </div>

      {/* Chip following the pointer while dragging */}
      {drag && dragged && (
        <div className="fixed z-50 pointer-events-none" style={{ left: drag.x, top: drag.y, transform: 'translate(-50%, -50%)' }}>
          <PlayerChip player={dragged} ghost />
        </div>
      )}
    </div>
  );
}

// ── Reset ─────────────────────────────────────────────────────────────────────

const RESET_WARNING =
  'Reset the game and start from the beginning?\n\n' +
  'All players, coins, Stars and items are wiped, and everyone has to join again with a new link. ' +
  'Undo brings the old game back.';

function BonusStarsPanel({ state, busy, run }: {
  state: GameState; busy: boolean; run: (a: Record<string, unknown>) => Promise<unknown>;
}) {
  const shown = state.bonusAwards ?? [];
  const next = bonusStarsInPlay(state)[shown.length];
  // No waiting for the TV: the host decides when the next reveal comes
  const ranking = Object.values(state.players).sort((a, b) => b.stars - a.stars || b.coins - a.coins);
  const top = ranking[0];
  const winners = top ? ranking.filter(p => p.stars === top.stars && p.coins === top.coins) : [];
  return (
    <div className="cc-card p-4" style={{ outline: '2px solid #d4a93e' }}>
      <div className="font-black mb-3">Bonus Stars</div>
      <div className="space-y-2 mb-3">
        {shown.map(a => {
          const def = BONUS_STARS.find(b => b.id === a.id)!;
          return (
            <div key={a.id} className="text-xs font-semibold leading-snug">
              <div className="font-black text-sm">⭐ {def.name}</div>
              <div style={{ color: 'rgba(255,255,255,0.65)' }}>
                {a.winners.length
                  ? `${a.winners.map(id => state.players[id]?.realName).join(', ')} · ${a.score} ${def.unit}`
                  : 'Nobody qualified'}
              </div>
            </div>
          );
        })}
      </div>
      {next ? (
        <>
          <button
            disabled={busy}
            onClick={() => run({ type: 'revealBonusStar' })}
            className="cc-btn w-full py-3 font-black disabled:opacity-40"
          >
            Reveal {next.name}
          </button>
          <p className="text-xs font-semibold mt-2" style={{ color: 'rgba(255,255,255,0.5)' }}>
            {next.description}. {shown.length + 1} of {bonusStarsInPlay(state).length}.
          </p>
        </>
      ) : !state.winnerRevealedAt ? (
        <>
          <button
            disabled={busy}
            onClick={() => run({ type: 'revealWinner' })}
            className="cc-btn w-full py-3 font-black disabled:opacity-40"
          >
            👑 Reveal the winner
          </button>
          <p className="text-xs font-semibold mt-2" style={{ color: 'rgba(255,255,255,0.5)' }}>
            The TV shows everyone&apos;s Stars and coins again, card by card, then crowns the winner.
          </p>
        </>
      ) : (
        <div className="text-center pt-1">
          <div className="text-xs font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>
            {winners.length > 1 ? 'Winners' : 'Winner'}
          </div>
          <div className="text-xl font-black">👑 {winners.map(p => p.realName).join(' & ')}</div>
        </div>
      )}
    </div>
  );
}

function ResetButton({ busy, run }: { busy: boolean; run: (a: Record<string, unknown>) => Promise<unknown> }) {
  return (
    <button
      disabled={busy}
      onClick={() => confirm(RESET_WARNING) && run({ type: 'resetGame' })}
      className="px-4 py-2 rounded-full text-sm font-black whitespace-nowrap disabled:opacity-40"
      style={{ border: '2px solid #e05252', color: '#e05252' }}
    >
      Reset game
    </button>
  );
}

// ── Lobby: who has joined, turn order, start ─────────────────────────────────

function Lobby({ state }: { state: GameState }) {
  const [busy, setBusy] = useState(false);
  // Turn order starts as join order; the host can move players up or down.
  const [order, setOrder] = useState<string[]>([]);
  const joined = Object.keys(state.players);
  const ids = [...order.filter(id => state.players[id]), ...joined.filter(id => !order.includes(id))];

  function move(i: number, by: -1 | 1) {
    const next = [...ids];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setOrder(next);
  }

  async function run(action: Record<string, unknown>) {
    setBusy(true);
    try { await post(action); } catch (e) { alert((e as Error).message); }
    setBusy(false);
  }

  async function fill() {
    if (!confirm('Join every guest who hasn\'t joined yet, each with a free character? For testing. Undo removes them one by one; Reset game removes all.')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/test-fill', { method: 'POST' });
      if (!res.ok) alert((await res.json()).error ?? 'Something went wrong');
    } catch { alert('No connection. Try again.'); }
    setBusy(false);
  }

  async function testQuiz() {
    if (!confirm('Use the test quiz photos and quotes in this game? It then draws only those, never a real guest\'s. For testing only, not at the party.')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/test-quiz', { method: 'POST' });
      const body = await res.json();
      if (!res.ok) alert(body.error ?? 'Something went wrong');
      else alert(`This game now uses ${body.photos} test photo${body.photos === 1 ? '' : 's'} and ${body.quotes} test quote${body.quotes === 1 ? '' : 's'}.`);
    } catch { alert('No connection. Try again.'); }
    setBusy(false);
  }

  async function start() {
    if (!confirm(`Start the game with ${ids.length} players? Nobody can join after this.`)) return;
    await run({ type: 'startGame', turnOrder: ids });
  }

  return (
    <div className="min-h-screen p-6" style={{ background: '#1b2745' }}>
      <div className="max-w-xl mx-auto">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-black">Host dashboard</h1>
          <div className="flex gap-2">
            <a href="/display" target="_blank" className="px-4 py-2 rounded-full text-sm font-black whitespace-nowrap" style={{ border: '2px solid #d4a93e', color: '#d4a93e' }}>TV screen</a>
            <a href="/materials" className="px-4 py-2 rounded-full text-sm font-black whitespace-nowrap" style={{ border: '2px solid #d4a93e', color: '#d4a93e' }}>Materials</a>
            <ResetButton busy={busy} run={run} />
            <button
              disabled={busy}
              onClick={() => run({ type: 'undo' })}
              className="cc-btn-outline px-5 py-2 text-sm font-black disabled:opacity-40"
            >
              ↺ Undo
            </button>
          </div>
        </div>
        <p className="text-sm font-bold mb-5" style={{ color: 'rgba(255,255,255,0.5)' }}>
          Waiting for players · {ids.length} of {CHARACTERS.length} joined. Players join on their phones at / (the TV, /display, shows who has joined).
          A guest who lost their link taps their photo there (during the game: /rejoin).
        </p>

        <div className="font-black mb-2">Turn order</div>
        {ids.length === 0 && (
          <div className="cc-card p-4 font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>Nobody has joined yet.</div>
        )}
        <div className="grid gap-2 mb-6">
          {ids.map((id, i) => {
            const p = state.players[id];
            return (
              <div key={id} className="cc-card flex items-center gap-3 px-4 py-3">
                <span className="w-5 text-center font-black" style={{ color: 'rgba(255,255,255,0.4)' }}>{i + 1}</span>
                <Avatar player={p} size={32} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{p.realName}</div>
                  <div className="text-xs font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>{p.character}</div>
                </div>
                <AdjustButton label="↑" onClick={() => i > 0 && move(i, -1)} />
                <AdjustButton label="↓" onClick={() => i < ids.length - 1 && move(i, 1)} />
                <button
                  disabled={busy}
                  onClick={() => confirm(`Remove ${p.realName} (${p.character})? Their link stops working; ${p.realName} and ${p.character} are free again. Undo brings them back.`)
                    && run({ type: 'removePlayer', playerId: id })}
                  className="px-3 h-7 rounded-full text-xs font-black disabled:opacity-40"
                  style={{ background: 'rgba(224,82,82,0.15)', color: '#e05252' }}
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>

        <button disabled={busy || ids.length === 0} onClick={start} className="cc-btn w-full py-4 text-lg disabled:opacity-40">
          Start the game
        </button>

        {/* For testing the layout: fills the lobby with every guest who hasn't joined */}
        {ids.length < CHARACTERS.length && (
          <button disabled={busy} onClick={fill} className="cc-btn-outline w-full py-3 mt-3 text-sm font-black disabled:opacity-40">
            🧪 Fill with test players (everyone who hasn&apos;t joined)
          </button>
        )}
        <button disabled={busy} onClick={testQuiz} className="cc-btn-outline w-full py-3 mt-3 text-sm font-black disabled:opacity-40">
          🧪 Use test quiz photos in this game
        </button>
      </div>
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────

function Dashboard({ state }: { state: GameState }) {
  const [busy, setBusy] = useState(false);

  const players = Object.values(state.players).sort(
    (a, b) => b.stars - a.stars || b.coins - a.coins,
  );

  async function run(action: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    let ok = true;
    try { await post(action); } catch (e) { ok = false; alert((e as Error).message); }
    setBusy(false);
    return ok;
  }

  // After the minigame is paid out: ask whether to start the next round
  const [askNextRound, setAskNextRound] = useState(false);
  const lastRound = state.round >= CONFIG.rounds;

  async function adjust(playerId: string, coinDelta?: number, starDelta?: number) {
    await run({ type: 'hostAdjust', playerId, ...(coinDelta ? { coinDelta } : {}), ...(starDelta ? { starDelta } : {}) });
  }

  async function moveStar(spot: 1 | 2 | 3 | 4) {
    await run({ type: 'moveStar', newSpot: spot });
  }

  const recentLog = state.log.slice(0, 8); // newest first

  return (
    <div className="min-h-screen p-6" style={{ background: '#1b2745' }}>
      {/* Header across the whole page, so the columns below start right under it */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-black whitespace-nowrap">Host dashboard</h1>
          <p className="text-sm font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Round {state.round} of {CONFIG.rounds} · {state.turnOrder.length} players
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/display" target="_blank" className="px-4 py-2 rounded-full text-sm font-black whitespace-nowrap" style={{ border: '2px solid #d4a93e', color: '#d4a93e' }}>TV screen</a>
          <a href="/materials" className="px-4 py-2 rounded-full text-sm font-black whitespace-nowrap" style={{ border: '2px solid #d4a93e', color: '#d4a93e' }}>Materials</a>
          <ResetButton busy={busy} run={run} />
          <button
            disabled={busy}
            onClick={() => run({ type: 'undo' })}
            className="cc-btn-outline px-4 py-2 text-sm font-black whitespace-nowrap flex items-center gap-1 disabled:opacity-40"
          >
            ↺ Undo
          </button>
          {state.phase !== 'finished' && (
            <button
              disabled={busy}
              onClick={() => run({ type: 'nextRound' })}
              className="cc-btn px-4 py-2 text-sm font-black whitespace-nowrap disabled:opacity-40"
            >
              {lastRound ? 'Finish game' : 'Start next round'}
            </button>
          )}
        </div>
      </div>
    <div className="flex gap-6">
      {/* Left — player table: 60% of the width, with tall rows; the right column gets the other 40% */}
      <div className="shrink-0 min-w-0" style={{ width: 'calc((100% - 1.5rem) * 0.6)' }}>

        {state.phase === 'minigame' && (
          <div className="cc-card p-4 mb-4 font-bold" style={{ outline: '2px solid #d4a93e' }}>
            🎉 Round {state.round} is over. Run the minigame, pay it out on the right, then tap “{lastRound ? 'Finish game' : 'Start next round'}”.
          </div>
        )}
        {state.phase === 'finished' && (
          <div className="cc-card p-4 mb-4 font-bold" style={{ outline: '2px solid #d4a93e' }}>
            🏁 Game over. Reveal the bonus Stars one by one on the right — the TV shows each one.
          </div>
        )}

        {/* Table header */}
        <div className="grid gap-1.5">
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr_0.6fr] text-xs font-black px-3 py-0.5"
            style={{ color: 'rgba(255,255,255,0.4)' }}>
            <span>Player</span>
            <span className="text-center">Stars</span>
            <span className="text-center">Coins</span>
            <span className="text-center">Items</span>
            <span className="text-center">Space</span>
          </div>

          {players.map(p => (
            <div key={p.id} className="cc-card grid grid-cols-[2fr_1fr_1fr_1fr_0.6fr] items-center gap-2 px-4 py-2.5"
              style={p.left ? { opacity: 0.45 } : undefined}>
              <div className="flex items-center gap-2 min-w-0">
                <Avatar player={p} size={40} />
                <div className="min-w-0 flex items-baseline gap-2">
                  <div className="font-black text-lg leading-tight truncate">{p.realName}</div>
                  {p.left ? (
                    <div className="text-xs font-bold shrink-0" style={{ color: 'rgba(255,255,255,0.6)' }}>🏠 Went home</div>
                  ) : state.phase !== 'finished' && (
                    <button disabled={busy}
                      onClick={() => confirm(`${p.realName} goes home? Their ${p.stars} ⭐, ${p.coins} coins and items stay as they are. They get no more turns or coins and nobody can pick them. They stay in the final ranking. Undo brings them back.`)
                        && run({ type: 'removePlayer', playerId: p.id })}
                      className="text-xs font-bold underline shrink-0 disabled:opacity-40" style={{ color: 'rgba(255,255,255,0.45)' }}>
                      Went home
                    </button>
                  )}
                </div>
              </div>
              {/* Stars */}
              <div className="flex items-center justify-center gap-1.5">
                {!p.left && <AdjustButton label="−" onClick={() => adjust(p.id, undefined, -1)} />}
                <span className="font-black text-lg w-6 text-center tabular-nums">{p.stars}</span>
                {!p.left && <AdjustButton label="+" onClick={() => adjust(p.id, undefined, 1)} />}
              </div>
              {/* Coins */}
              <div className="flex items-center justify-center gap-1.5">
                {!p.left && <AdjustButton label="−" onClick={() => adjust(p.id, -1)} />}
                <span className="font-black text-lg w-8 text-center tabular-nums">{p.coins}</span>
                {!p.left && <AdjustButton label="+" onClick={() => adjust(p.id, 1)} />}
              </div>
              {/* Items */}
              <div className="flex justify-center items-center gap-1 text-xl leading-none">
                {p.items.map((item, i) => (
                    <span key={i} title={ITEMS[item].name} className="flex items-center justify-center w-7 h-7 rounded-lg"
                      style={{ background: 'rgba(255,255,255,0.1)' }}>
                      {ITEM_ICON[item]}
                    </span>
                ))}
              </div>
              {/* Space */}
              <div className="text-center font-black text-lg">{p.space === null ? '—' : p.space}{p.reversed && <span title="Next move goes backwards"> ↩</span>}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right sidebar: wide, so the minigame payout lanes hold everyone without scrolling */}
      <div className="flex-1 min-w-[18rem] flex flex-col gap-4">
        {state.phase === 'finished' && <BonusStarsPanel state={state} busy={busy} run={run} />}

        {/* Star location */}
        {state.phase !== 'finished' && <>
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

        {state.announcement && state.phase === 'playing' && (
          <div className="cc-card p-4" style={{ outline: '2px solid #d4a93e' }}>
            <div className="font-black mb-1">📣 New rules announced (round {state.announcement.round})</div>
            <p className="text-xs font-semibold mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>
              {RULE_CHANGES.filter(r => (state.announcement!.ids as readonly string[]).includes(r.id)).map(r => r.title).join(' · ')}. On the TV and every phone until you close it or the first player moves.
            </p>
            <button disabled={busy} onClick={() => run({ type: 'dismissAnnouncement' })} className="cc-btn w-full py-2 text-sm font-black disabled:opacity-40">
              Close announcement
            </button>
          </div>
        )}
        <VsBattleCard state={state} busy={busy} run={run} />

        {/* Minigame payout */}
        <MinigamePanel key={state.minigameId ?? 'none'} state={state} players={players.filter(p => !p.left)} busy={busy} run={run} onPaid={() => setAskNextRound(true)} />
        </>}

        {/* Latest changes */}
        {recentLog.length > 0 && (
          <div className="cc-card p-4">
            <div className="font-black mb-3">Latest changes</div>
            <div className="space-y-1.5">
              {recentLog.map(entry => (
                <p key={entry.id} className="text-xs font-semibold leading-snug"
                  style={{ color: 'rgba(255,255,255,0.65)' }}>
                  {entry.playerId && state.players[entry.playerId] && <span className="font-black text-white/90">{state.players[entry.playerId].realName}: </span>}
                  {entry.description}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
      </div>
      {askNextRound && state.phase === 'minigame' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(10,16,32,0.8)' }}>
          <div className="cc-card cc-pop w-full max-w-sm p-6 text-center" style={{ outline: '2px solid #d4a93e' }}>
            <div className="text-4xl mb-2">🪙</div>
            <div className="text-xl font-black">Coins paid out</div>
            <p className="text-sm font-semibold mt-1 mb-5" style={{ color: 'rgba(255,255,255,0.6)' }}>
              {lastRound ? 'That was the last round. Finish the game?' : `Start round ${state.round + 1}?`}
            </p>
            <div className="flex gap-2">
              <button onClick={() => setAskNextRound(false)} className="cc-btn-outline flex-1 py-3 font-black">Not yet</button>
              <button
                disabled={busy}
                onClick={async () => { if (await run({ type: 'nextRound' })) setAskNextRound(false); }}
                className="cc-btn flex-1 py-3 font-black disabled:opacity-40"
              >
                {lastRound ? 'Finish the game' : `Start round ${state.round + 1}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function HostPage() {
  const { state, loading } = useGameState();

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#1b2745' }}>
        <p className="font-bold" style={{ color: 'rgba(255,255,255,0.4)' }}>Loading…</p>
      </div>
    );
  }

  if (state.phase === 'lobby') return <Lobby state={state} />;

  return <><QuizRoundHost /><Dashboard state={state} /></>;
}
