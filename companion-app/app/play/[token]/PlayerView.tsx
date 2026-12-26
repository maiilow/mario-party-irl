'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePlayer } from '@/lib/useGameState';
import { ITEMS, CONFIG, getMinigame } from '@/lib/game.config';
import { getPath, getPathBack, getSpace, positionName, previousSpaces, starNodeId, starSpotOf, SPACE_COLOR } from '@/lib/board-utils';
import { getStarSpot } from '@/lib/board';
import type { ItemId, GameState, Player, PlayerChange } from '@/lib/game.types';
import PendingPanel from './PendingPanel';
import { ITEM_ICON, ItemEffect } from '@/lib/itemDisplay';
import { newActionId } from '@/lib/actionId';
import { pendingResponder, SELF_TARGET_ITEMS, TARGET_ITEMS } from '@/lib/reducer';


function useCountUp(value: number, duration = 400) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    const start = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return display;
}

/** At a fork shown in the path strip: "or 25", naming the way the row does not follow. */
function fork(ways: number[], shownNext: number | undefined): string {
  if (ways.length < 2 || shownNext === undefined) return '';
  const other = ways.find(n => n !== shownNext);
  if (other === undefined) return '';
  const spot = starSpotOf(other);
  return spot !== null ? `or ★${spot}` : `or ${other}`;
}

function PathStrip({ player, starSpot }: { player: Player; starSpot: number }) {
  const currentId = player.space;
  if (currentId === null) return null;

  // Where you are, then every step a roll can reach (1–maxRoll). Star spots are steps, so they appear in the row.
  // At forks it follows the way that reaches the active Star sooner. After a Reverse Mushroom it shows the way back.
  const back = !!player.reversed;
  const ahead = back ? getPathBack(currentId, CONFIG.maxRoll) : getPath(currentId, CONFIG.maxRoll, starNodeId(starSpot));
  const chain = [getSpace(currentId), ...ahead].filter(s => s !== undefined);
  const waysFrom = (id: number) => (back ? previousSpaces(id) : getSpace(id)?.next ?? []);

  return (
    <div className="flex items-start gap-1 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
      {chain.map((space, i) => {
        const isYou = i === 0;
        const spot = starSpotOf(space.id);
        const size = isYou ? 36 : 28;

        if (spot !== null) {
          const active = spot === starSpot;
          return (
            <div key={`${space.id}-${i}`} className="flex flex-col items-center gap-1 shrink-0">
              <div className={`rounded-full flex items-center justify-center ${isYou ? 'ring-2 ring-white' : ''}`}
                style={{
                  width: size, height: size, fontSize: active ? 15 : 12,
                  background: active ? '#d4a93e' : 'rgba(212,169,62,0.18)',
                  border: active ? 'none' : '2px dashed rgba(212,169,62,0.6)',
                }}>
                {active ? '⭐' : '☆'}
              </div>
              <span className="text-xs font-bold" style={{ color: isYou ? '#ffffff' : active ? '#d4a93e' : 'rgba(212,169,62,0.7)' }}>
                {isYou ? 'You' : active ? 'Star' : `★${spot}`}
              </span>
            </div>
          );
        }

        return (
          <div key={`${space.id}-${i}`} className="flex flex-col items-center gap-1 shrink-0">
            <div
              className={`flex items-center justify-center rounded-full font-bold text-white text-xs ${isYou ? 'ring-2 ring-white' : ''}`}
              style={{ width: size, height: size, background: SPACE_COLOR[space.type] }}
            >
              {isYou ? '•' : space.id}
            </div>
            <span className="text-xs font-bold whitespace-nowrap" style={{ color: isYou ? '#ffffff' : 'rgba(255,255,255,0.55)', fontSize: isYou ? undefined : 10 }}>
              {/* The row follows one direction at a fork; name the other one so players see the choice */}
              {isYou ? 'You' : fork(waysFrom(space.id), chain[i + 1]?.id)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function ItemCard({ itemId, onUse }: { itemId: ItemId; onUse?: () => void }) {
  const def = ITEMS[itemId];
  const passive = itemId === 'superShield';
  return (
    <div className="cc-card flex flex-col items-center gap-2 p-3 flex-1 min-w-0">
      <div className="text-3xl">{ITEM_ICON[itemId]}</div>
      <div className="font-black text-sm text-center leading-tight">{def.name}</div>
      <div className="text-xs text-center font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}><ItemEffect itemId={itemId} /></div>
      {passive ? (
        <div className="mt-auto text-[11px] font-bold text-center" style={{ color: 'rgba(255,255,255,0.45)' }}>Works by itself</div>
      ) : onUse ? (
        <button onClick={onUse} className="cc-btn mt-auto w-full py-1.5 text-sm">Use</button>
      ) : null}
    </div>
  );
}

// ── Using an item ─────────────────────────────────────────────────────────────

const ITEM_HOW: Partial<Record<ItemId, string>> = {
  mushroom: 'Use it any time on your turn, also after rolling. Then move and enter your new space.',
  goldenMushroom: 'Throw the dice twice and add both numbers. Move that far, then enter your new space. Use it any time on your turn.',
  customDice: 'Don’t roll: pick a number from 1 to 10, move that far, then enter your new space.',
  reverseMushroom: 'Pick a player, or yourself. On their next roll they move backwards. At a fork they may turn and go forward down another path instead.',
};

function ItemSheet({ itemId, state, playerId, token, onClose }: {
  itemId: ItemId; state: GameState; playerId: string; token: string; onClose: () => void;
}) {
  const def = ITEMS[itemId];
  const needsTarget = TARGET_ITEMS.includes(itemId);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canSelf = SELF_TARGET_ITEMS.includes(itemId);
  const others = state.turnOrder.filter(id => canSelf || id !== playerId).map(id => state.players[id]).filter(Boolean);
  const target = targetId ? state.players[targetId] : null;

  async function use() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: { type: 'useItem', id: newActionId(), playerId, itemId, ...(targetId ? { targetId } : {}) },
          token,
        }),
      });
      if (res.ok) { onClose(); return; }
      setError((await res.json()).error ?? 'Something went wrong');
    } catch {
      setError('No connection. Try again.');
    }
    setBusy(false);
  }

  const label = !needsTarget ? `Use ${def.name}`
    : !target ? 'Pick a player'
    : itemId === 'shell' ? `Throw the Shell at ${target.realName}`
    : itemId === 'booBell' ? `Steal from ${target.realName}`
    : itemId === 'reverseMushroom' ? (target.id === playerId ? 'Reverse yourself' : `Reverse ${target.realName}`)
    : `Swap places with ${target.realName}`;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" style={{ background: 'rgba(10,16,32,0.75)' }} onClick={onClose}>
      <div className="cc-pop w-full max-w-md rounded-t-3xl p-5 max-h-[85dvh] flex flex-col"
        style={{ background: '#223060', paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-3">
          <span className="text-4xl">{ITEM_ICON[itemId]}</span>
          <div className="min-w-0">
            <div className="font-black text-xl leading-tight">{def.name}</div>
            <div className="text-sm font-semibold" style={{ color: 'rgba(255,255,255,0.6)' }}><ItemEffect itemId={itemId} /></div>
          </div>
        </div>

        {ITEM_HOW[itemId] && (
          <p className="text-sm font-semibold mb-4" style={{ color: 'rgba(255,255,255,0.75)' }}>{ITEM_HOW[itemId]}</p>
        )}

        {needsTarget && (
          <div className="flex-1 min-h-0 overflow-y-auto grid gap-2 mb-4">
            {others.map(o => {
              const picked = o.id === targetId;
              return (
                <button key={o.id} onClick={() => setTargetId(o.id)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left"
                  style={{ background: picked ? '#fbf1dc' : '#2d3f7a', color: picked ? '#1b2745' : 'white' }}>
                  <div className="cc-avatar font-black shrink-0 text-white"
                    style={{ width: 32, height: 32, fontSize: 13, background: o.color }}>
                    {o.character[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-black truncate">{o.id === playerId ? `${o.realName} (you)` : o.realName}</div>
                    <div className="text-xs font-bold opacity-60">{o.character}</div>
                  </div>
                  <span className="text-sm font-black shrink-0">
                    {itemId === 'warpCard' || itemId === 'reverseMushroom' ? (o.space === null ? 'Start' : positionName(o.space)) : `🪙 ${o.coins}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {error && <p className="text-center text-sm font-bold mb-3" style={{ color: '#e05252' }}>{error}</p>}

        <div className="flex gap-2">
          <button onClick={onClose} className="cc-btn-outline px-5 py-3.5 font-black">Cancel</button>
          <button onClick={use} disabled={busy || (needsTarget && !target)} className="cc-btn flex-1 py-3.5 text-base">
            {busy ? 'Using…' : label}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Board tab ─────────────────────────────────────────────────────────────────
// The printed board (public/board.jpg, from design/board.png). Landscape, so on
// a phone it can be zoomed: the image gets wider and the box scrolls both ways.
const ZOOMS = [1, 2] as const;

function BoardTab({ player, starSpot }: { player: Player; starSpot: number }) {
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const star = getStarSpot(starSpot as 1 | 2 | 3 | 4);
  return (
    <div className="px-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="font-black">The board</div>
          <div className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.55)' }}>
            You’re on {player.space === null ? 'Start' : positionName(player.space)} · ⭐ at spot {starSpot} ({star.afterSpace}–{star.beforeSpace})
          </div>
        </div>
        <div className="flex shrink-0 rounded-full p-0.5" style={{ background: '#223060' }}>
          {ZOOMS.map(z => (
            <button key={z} onClick={() => setZoom(z)}
              className="px-3 py-1 rounded-full text-sm font-black"
              style={{ background: zoom === z ? '#d4a93e' : 'transparent', color: zoom === z ? '#1b2745' : 'white' }}>
              {z}×
            </button>
          ))}
        </div>
      </div>
      <div className="rounded-2xl overflow-auto" style={{ background: '#0f1830', maxHeight: 'calc(100dvh - 210px)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/board.jpg" alt="The game board" draggable={false}
          style={{ width: `${zoom * 100}%`, maxWidth: 'none', display: 'block' }} />
      </div>
      {zoom > 1 && (
        <p className="text-xs font-semibold text-center mt-2" style={{ color: 'rgba(255,255,255,0.45)' }}>Drag to move around the board</p>
      )}
    </div>
  );
}

function EmptyItemSlot() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-4 flex-1 rounded-2xl"
      style={{ border: '2px dashed rgba(255,255,255,0.15)' }}>
      <div className="text-3xl opacity-20">🎒</div>
      <div className="text-xs font-bold" style={{ color: 'rgba(255,255,255,0.3)' }}>Empty</div>
    </div>
  );
}

function rankOf(state: GameState, playerId: string): number {
  return Object.values(state.players)
    .sort((a, b) => b.stars - a.stars || b.coins - a.coins)
    .findIndex(p => p.id === playerId) + 1;
}

// ── Change popups ─────────────────────────────────────────────────────────────
// Whenever something changes this player's coins, Stars or items (a space,
// a minigame payout, a VS battle, someone's Shell, the host…) the phone pops up
// what changed. One popup per change, oldest first; each is shown once per phone.
// Changes older than POPUP_MAX_AGE when the page opened are not shown.
const POPUP_MAX_AGE = 15 * 60 * 1000;
const SEEN_KEEP = 100;
const GAIN_GREEN = '#3f9a50'; // also the Lucky space green on the printed board
const LOSS_RED = '#c24848';

function useChangePopups(state: GameState | null, playerId: string) {
  const key = `rtm-seen-changes-${playerId}`;
  const [openedAt] = useState(() => Date.now());
  const [seen, setSeen] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try { return JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { return []; }
  });

  const waiting = (state?.changes ?? [])
    .filter(c => c.playerId === playerId && !seen.includes(c.id) && c.timestamp > openedAt - POPUP_MAX_AGE)
    .reverse(); // oldest first

  function dismiss() {
    const c = waiting[0];
    if (!c) return;
    const next = [c.id, ...seen].slice(0, SEEN_KEEP);
    localStorage.setItem(key, JSON.stringify(next));
    setSeen(next);
  }
  return { change: waiting[0] ?? null, more: Math.max(0, waiting.length - 1), dismiss };
}

function changeLines(c: PlayerChange): Array<{ text: string; icon?: React.ReactNode }> {
  const lines: Array<{ text: string; icon?: React.ReactNode }> = [];
  const n = (k: number, one: string, many: string) => (Math.abs(k) === 1 ? one : `${Math.abs(k)} ${many}`);
  // Gains first ("You got a Star!"), then what it cost ("You lost 20 coins")
  if (c.stars > 0) lines.push({ text: `You got ${n(c.stars, 'a Star', 'Stars')}!`, icon: '⭐' });
  if (c.coins > 0) lines.push({ text: `You won ${c.coins} ${c.coins === 1 ? 'coin' : 'coins'}!`, icon: '🪙' });
  for (const i of c.itemsGained) lines.push({ text: `You got a ${ITEMS[i].name}`, icon: ITEM_ICON[i] });
  if (c.stars < 0) lines.push({ text: `You lost ${n(c.stars, 'a Star', 'Stars')}`, icon: '⭐' });
  if (c.coins < 0) lines.push({ text: `You lost ${-c.coins} ${c.coins === -1 ? 'coin' : 'coins'}`, icon: '🪙' });
  for (const i of c.itemsLost) lines.push({ text: `${ITEMS[i].name} left your bag`, icon: ITEM_ICON[i] });
  if (c.reversed) lines.push({ text: 'Reverse Mushroom! Your next move goes backwards', icon: ITEM_ICON.reverseMushroom });
  if (c.movedTo !== undefined) lines.push({ text: `You were moved to ${positionName(c.movedTo)}. Move your token there`, icon: '🌀' });
  return lines;
}

function ChangePopup({ change, more, onClose }: { change: PlayerChange; more: number; onClose: () => void }) {
  const gained = change.coins > 0 || change.stars > 0 || change.itemsGained.length > 0;
  const lost = change.coins < 0 || change.stars < 0 || change.itemsLost.length > 0;
  const bg = gained && !lost ? GAIN_GREEN : lost && !gained ? LOSS_RED : '#2d3f7a';
  const [main, ...rest] = changeLines(change);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(10,16,32,0.8)' }}>
      <div key={change.id} className="cc-pop w-full max-w-sm rounded-3xl p-6 text-center"
        style={{ background: bg, color: '#ffffff', boxShadow: '0 0 0 4px rgba(255,255,255,0.15)' }}>
        {change.lucky && (
          <div className="inline-block px-4 py-1 rounded-full text-sm font-black uppercase tracking-wide mb-4"
            style={{ background: '#ffffff', color: bg }}>
            Lucky space!
          </div>
        )}
        {main && (
          <>
            <div className="text-5xl mb-2">{main.icon}</div>
            <div className="text-3xl font-black leading-tight">{main.text}</div>
          </>
        )}
        {rest.length > 0 && (
          <div className="mt-3 space-y-1">
            {rest.map((l, i) => (
              <div key={i} className="text-lg font-black">{l.icon} {l.text}</div>
            ))}
          </div>
        )}
        {change.reason && (
          <div className="text-sm font-semibold mt-3" style={{ opacity: 0.8 }}>{change.reason}</div>
        )}
        <button onClick={onClose} className="cc-btn w-full py-4 text-lg mt-6" style={{ background: '#fbf1dc', color: '#1b2745' }}>
          {more > 0 ? `OK · ${more} more` : gained && !lost ? 'Nice!' : 'OK'}
        </button>
      </div>
    </div>
  );
}

export default function PlayerView({ token, playerId }: { token: string; playerId: string }) {
  const { state, player, isMyTurn, loading, error } = usePlayer(token, playerId);
  const coins = useCountUp(player?.coins ?? 0);
  const popups = useChangePopups(state, playerId);
  const [using, setUsing] = useState<ItemId | null>(null);
  const [tab, setTab] = useState<'home' | 'board'>('home');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="font-bold" style={{ color: 'rgba(255,255,255,0.4)' }}>Loading…</p>
      </div>
    );
  }

  if (state && !player && !error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="font-black text-xl">You’re not in this game</p>
        <p className="font-bold text-white/60">The host may have reset the game. Join again to get a new link.</p>
        <Link href="/" className="cc-btn px-6 py-3 text-base">Join the game</Link>
      </div>
    );
  }

  if (error || !state || !player) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <p className="font-black text-center" style={{ color: '#e05252' }}>{error ?? 'Player not found'}</p>
      </div>
    );
  }

  const rank = rankOf(state, playerId);
  const totalPlayers = Object.keys(state.players).length;
  const recentLog = state.log // newest first
    .filter(e => e.playerId === playerId)
    .slice(0, 4);

  // Items can be used on your own turn, before you enter your new space
  const canUseItems = isMyTurn && state.phase === 'playing' && state.pendingQueue.length === 0;
  const itemSlots = Array.from({ length: CONFIG.itemLimit }, (_, i) => player.items[i] ?? null);

  return (
    <div className="min-h-screen pb-28" style={{ background: '#1b2745' }}>
      {/* Header */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="cc-avatar font-black text-white"
            style={{ width: 48, height: 48, fontSize: 20, background: player.color }}
          >
            {player.character[0].toUpperCase()}
          </div>
          <div>
            <div className="font-black text-xl leading-tight">{player.realName}</div>
            <div className="text-sm font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>
              {rank > 0 ? `${rank}${['st','nd','rd'][rank-1] ?? 'th'} of ${totalPlayers}` : player.character}
            </div>
          </div>
        </div>
        <div className="cc-card px-3 py-1.5">
          <span className="text-sm font-black">Round {state.round} of {CONFIG.rounds}</span>
        </div>
      </div>

      {tab === 'home' && (<>
      {/* Your turn banner */}
      {isMyTurn && state.phase === 'playing' && (
        <div className="mx-5 mb-4 cc-pop">
          {/* A notice, not a button: flat, square-ish corners, tinted, nothing to press */}
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl"
            style={{ background: 'rgba(212,169,62,0.14)', borderLeft: '4px solid #d4a93e' }}>
            <span className="text-2xl">🎲</span>
            <div>
              <div className="font-black" style={{ color: '#d4a93e' }}>It&apos;s your turn</div>
              <div className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.6)' }}>
                {state.pendingQueue.length === 0
                  ? 'Roll the die and move, then tap “Enter my new space” below.'
                  : 'Finish the step below.'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Between rounds: minigame time */}
      {state.phase === 'minigame' && (
        <div className="mx-5 mb-4 cc-pop">
          <div className="cc-card p-4 text-center" style={{ outline: '2px solid #d4a93e' }}>
            <div className="font-black text-lg">🎉 Round {state.round} is over: minigame time!</div>
            {(() => {
              const game = getMinigame(state.minigameId);
              if (!game) return (
                <div className="text-sm font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.6)' }}>The host is drawing the minigame…</div>
              );
              return (
                <div className="rounded-xl p-3 mt-3 text-left" style={{ background: '#2d3f7a' }}>
                  <div className="text-xs font-bold" style={{ color: '#d4a93e' }}>{game.format}</div>
                  <div className="font-black text-xl leading-tight">{game.name}</div>
                  {game.howItWorks && <div className="text-sm font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.7)' }}>{game.howItWorks}</div>}
                </div>
              );
            })()}
            <div className="text-sm font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.6)' }}>
              {state.turnOrder[0] === playerId
                ? 'You go first when the host starts the next round.'
                : `${state.players[state.turnOrder[0]]?.realName ?? 'The first player'} goes first when the host starts the next round.`}
            </div>
          </div>
        </div>
      )}

      {/* Choices waiting on this phone (Star, shop, VS, gift, events, Bowser) */}
      <PendingPanel state={state} playerId={playerId} token={token} />

      {/* Stats */}
      <div className="mx-5 mb-4">
        <div className="cc-card p-5" style={{ background: '#223060' }}>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-3">
              <span className="text-4xl">⭐</span>
              <div>
                <div className="text-4xl font-black tabular-nums">{player.stars}</div>
                <div className="text-sm font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>Stars</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-4xl">🪙</span>
              <div>
                <div className="text-4xl font-black tabular-nums">{coins}</div>
                <div className="text-sm font-bold" style={{ color: 'rgba(255,255,255,0.5)' }}>Coins</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hit by a Reverse Mushroom: the next move goes backwards */}
      {player.reversed && (
        <div className="mx-5 mb-4 flex items-center gap-3 px-4 py-3 rounded-xl"
          style={{ background: 'rgba(63,154,80,0.16)', borderLeft: '4px solid #3f9a50' }}>
          <span className="text-2xl">{ITEM_ICON.reverseMushroom}</span>
          <div>
            <div className="font-black" style={{ color: '#7fd38d' }}>Your next move goes backwards</div>
            <div className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.6)' }}>
              Move against the arrows. At a fork you may turn and go forward down another path.
            </div>
          </div>
        </div>
      )}

      {/* Space + path strip */}
      {player.space !== null && (
        <div className="mx-5 mb-4">
          <div className="font-black mb-3">
            You are on {positionName(player.space)}
            {(() => {
              // Standing on a fork: say both ways, since the row only follows one
              const next = getSpace(player.space)?.next ?? [];
              return next.length > 1 ? (
                <span className="font-semibold text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
                  {' '}· next: {next.map(n => (starSpotOf(n) !== null ? `★${starSpotOf(n)}` : n)).join(' or ')}
                </span>
              ) : null;
            })()}
          </div>
          <PathStrip player={player} starSpot={state.starSpot} />
          {(() => {
            const activeStarSpot = getStarSpot(state.starSpot);
            return (
              <p className="text-sm mt-2 font-semibold" style={{ color: 'rgba(255,255,255,0.5)' }}>
                The Star is at spot {state.starSpot}, between spaces {activeStarSpot.afterSpace} and {activeStarSpot.beforeSpace}.
              </p>
            );
          })()}
        </div>
      )}

      {/* Items */}
      <div className="mx-5 mb-4">
        <div className="font-black mb-3">Your items</div>
        <div className="flex gap-3">
          {itemSlots.map((itemId, i) =>
            itemId
              ? <ItemCard key={i} itemId={itemId as ItemId} onUse={canUseItems ? () => setUsing(itemId as ItemId) : undefined} />
              : <EmptyItemSlot key={i} />
          )}
        </div>
      </div>

      {/* Enter space: under the items, above the last turns */}
      {isMyTurn && state.phase === 'playing' && state.pendingQueue.length === 0 && (
        <div className="mx-5 mb-4">
          <Link href={`/play/${token}/enter`}>
            <div className="cc-btn text-center py-4 text-lg font-black">
              Enter my new space
            </div>
          </Link>
        </div>
      )}

      {/* Recent turns */}
      {recentLog.length > 0 && (
        <div className="mx-5 mb-6">
          <div className="font-black mb-3">Your last turns</div>
          <div className="cc-card divide-y" style={{ '--tw-divide-color': 'rgba(255,255,255,0.06)' } as React.CSSProperties}>
            {recentLog.map(entry => (
              <div key={entry.id} className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-semibold" style={{ color: 'rgba(255,255,255,0.7)' }}>
                  {entry.description}
                </span>
                {entry.coinDelta !== undefined && entry.coinDelta !== 0 && (
                  <span className="text-sm font-black" style={{ color: entry.coinDelta > 0 ? '#4ca85c' : '#e05252' }}>
                    {entry.coinDelta > 0 ? '+' : ''}{entry.coinDelta} coins
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      </>)}

      {tab === 'board' && <BoardTab player={player} starSpot={state.starSpot} />}

      {/* Tabs, always at the bottom. A dot on "Me" when something waits for you there. */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex"
        style={{ background: '#0f1830', borderTop: '1px solid rgba(255,255,255,0.08)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {([['home', '🏠', 'Me'], ['board', '🗺️', 'Board']] as const).map(([key, icon, label]) => {
          const active = tab === key;
          const dot = key === 'home' && tab !== 'home' && (isMyTurn || pendingResponder(state) === playerId);
          return (
            <button key={key} onClick={() => { setTab(key); window.scrollTo(0, 0); }}
              className="flex-1 flex flex-col items-center gap-0.5 pt-2.5 pb-2 relative"
              style={{ color: active ? '#d4a93e' : 'rgba(255,255,255,0.5)' }}>
              <span className="text-xl leading-none">{icon}</span>
              <span className="text-xs font-black">{label}</span>
              {dot && (
                <span className="absolute top-1 cc-pulse rounded-full flex items-center justify-center text-[10px] font-black"
                  style={{ left: 'calc(50% + 8px)', minWidth: 18, height: 18, padding: '0 5px', background: '#e05252', color: 'white', boxShadow: '0 0 0 2px #0f1830' }}>
                  !
                </span>
              )}
              {active && <span className="absolute top-0 inset-x-10 h-0.5 rounded-full" style={{ background: '#d4a93e' }} />}
            </button>
          );
        })}
      </nav>

      {using && canUseItems && player.items.includes(using) && (
        <ItemSheet itemId={using} state={state} playerId={playerId} token={token} onClose={() => setUsing(null)} />
      )}
      {popups.change && <ChangePopup change={popups.change} more={popups.more} onClose={popups.dismiss} />}

    </div>
  );
}
