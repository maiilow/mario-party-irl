'use client';
// Shows the pending step that is waiting on this phone (or that this player is
// part of) and sends the answer to the server. The server decides what happens;
// this component only offers the choices.
import { useEffect, useRef, useState } from 'react';
import { CONFIG, GUESTS, ITEMS, VS_BATTLES, ALL_ITEM_IDS } from '@/lib/game.config';
import { isActive, pendingResponder, quizDeadline, quizWinner, vsMaxStake } from '@/lib/reducer';
import { useCountdown } from '@/lib/useCountdown';
import { serverNow } from '@/lib/serverClock';
import type { GameState, ItemId, PendingAnswer, Player } from '@/lib/game.types';
import type { VsBattleId } from '@/lib/game.config';
import { newActionId } from '@/lib/actionId';
import { ITEM_HOW, ITEM_ICON, ItemEffect } from '@/lib/itemDisplay';
import Egg from './Egg';
import { Avatar, PlayerAvatar } from '../../PlayerAvatar';

// Quiz battles: every guest can be the answer
const QUIZ_NAMES: readonly string[] = GUESTS;

// ── Building blocks ──────────────────────────────────────────────────────────

function Panel({ title, subtitle, children, accent = '#d4a93e' }: {
  title: React.ReactNode; subtitle?: React.ReactNode; children?: React.ReactNode; accent?: string;
}) {
  return (
    <div className="cc-card cc-pop p-5" style={{ outline: `2px solid ${accent}` }}>
      <div className="font-black text-lg leading-tight">{title}</div>
      {subtitle && (
        <p className="text-sm font-semibold mt-1" style={{ color: 'rgba(255,255,255,0.6)' }}>{subtitle}</p>
      )}
      {children && <div className="mt-4 flex flex-col gap-2">{children}</div>}
    </div>
  );
}

function Choice({ label, detail, onClick, disabled, primary }: {
  label: React.ReactNode; detail?: React.ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${primary ? 'cc-btn' : ''} w-full text-left px-4 py-3 rounded-2xl disabled:opacity-35`}
      style={primary ? undefined : { background: '#2d3f7a' }}
    >
      <div className="font-black">{label}</div>
      {detail && (
        <div className="text-xs font-semibold mt-0.5" style={{ opacity: 0.65 }}>{detail}</div>
      )}
    </button>
  );
}

function PlayerChoice({ player, detail, onClick, disabled }: {
  player: Player; detail?: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl disabled:opacity-35"
      style={{ background: '#2d3f7a' }}
    >
      <PlayerAvatar player={player} size={32} />
      <div className="text-left">
        <div className="font-black">{player.realName} <span style={{ opacity: 0.5 }}>· {player.character}</span></div>
        {detail && <div className="text-xs font-semibold" style={{ opacity: 0.6 }}>{detail}</div>}
      </div>
    </button>
  );
}

// ── Shooting Star slot machine ───────────────────────────────────────────────
// The reels spin on the phone for SPIN_MS while names and counts flash; then
// the answer is sent and the server makes the real draw. The result arrives as
// the change popup on this phone and on every phone that pays.
const SPIN_MS = 1800;

// Dark text on light player colours (Toad, Boo…), white on dark ones.
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? '#1b2745' : '#ffffff';
}

function ShootingStarSpin({ others, onDone, disabled }: {
  others: Player[]; onDone: () => void; disabled: boolean;
}) {
  const [spinning, setSpinning] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [lit, setLit] = useState<string[]>([]);

  function spin() {
    if (spinning || disabled || others.length === 0) return;
    setSpinning(true);
    const tick = setInterval(() => {
      const n = 1 + Math.floor(Math.random() * others.length);
      setCount(n);
      setLit([...others].sort(() => Math.random() - 0.5).slice(0, n).map(o => o.id));
    }, 90);
    setTimeout(() => { clearInterval(tick); onDone(); }, SPIN_MS);
  }

  return (
    <Panel title="🌠 Shooting Star!" subtitle={`Spin to see how many players pay you ${CONFIG.shootingStarCoins} coin${CONFIG.shootingStarCoins === 1 ? '' : 's'}, and who.`} accent="#4ca85c">
      <div className="rounded-2xl p-4 text-center" style={{ background: '#1b2745' }}>
        <div className="text-5xl font-black tabular-nums" style={{ color: '#d4a93e' }}>
          {count ?? '?'}
        </div>
        <div className="text-xs font-bold mt-1" style={{ color: 'rgba(255,255,255,0.5)' }}>
          {count === null ? 'players pay' : count === 1 ? 'player pays' : 'players pay'}
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 mt-3">
          {others.map(o => {
            const on = lit.includes(o.id);
            return (
              <span key={o.id} className="px-2.5 py-1 rounded-full text-xs font-black"
                style={{
                  background: on ? o.color : 'rgba(255,255,255,0.08)',
                  color: on ? textOn(o.color) : 'rgba(255,255,255,0.6)',
                  transition: 'background 0.08s',
                }}>
                {o.realName}
              </span>
            );
          })}
        </div>
      </div>
      <Choice primary label={spinning ? 'Spinning…' : '🎰 Spin!'} onClick={spin} disabled={spinning || disabled} />
    </Panel>
  );
}

// ── Yoshi's Egg ──────────────────────────────────────────────────────────────
// Tap the egg: it wobbles and cracks for CRACK_MS, then the answer is sent and
// the server draws what's inside. The change popup opens the egg with the prize.
const CRACK_MS = 1500;

function YoshiEggCrack({ onDone, disabled }: { onDone: () => void; disabled: boolean }) {
  const [cracking, setCracking] = useState(false);
  function tap() {
    if (cracking || disabled) return;
    setCracking(true);
    setTimeout(onDone, CRACK_MS);
  }
  return (
    <Panel title="🥚 Yoshi's Egg!" subtitle={cracking ? 'Cracking…' : 'Tap the egg to reveal what’s inside.'} accent="#4ca85c">
      <button onClick={tap} disabled={cracking || disabled} className="py-2" aria-label="Crack the egg">
        <Egg stage={cracking ? 'cracking' : 'idle'} size={140} />
      </button>
      {!cracking && <Choice primary label="Tap to reveal what’s inside" onClick={tap} disabled={disabled} />}
    </Panel>
  );
}

// ── VS battle choice ─────────────────────────────────────────────────────────
// A quiz battle can only be picked while it has a submission that neither
// player sent; the server counts them (it never says what they are).
function BattleChoice({ attackerId, defenderId, busy, onPick }: {
  attackerId: string; defenderId: string; busy: boolean; onPick: (battleId: VsBattleId) => void;
}) {
  const [left, setLeft] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/quiz/available?attacker=${encodeURIComponent(attackerId)}&defender=${encodeURIComponent(defenderId)}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live) setLeft(d); })
      .catch(() => {});
    return () => { live = false; };
  }, [attackerId, defenderId]);

  return (
    <>
      {VS_BATTLES.map(b => {
        const n = b.quiz ? left?.[b.id] : undefined;
        const empty = n === 0;
        return (
          <Choice key={b.id} label={b.name}
            detail={empty ? `None left that neither of you sent` : b.howItWorks}
            onClick={() => onPick(b.id)} disabled={busy || empty} />
        );
      })}
    </>
  );
}

// ── Quiz battle ──────────────────────────────────────────────────────────────
// Both duelists tap Ready, a countdown runs, then the quote or photo shows on the
// screen and every player has CONFIG.quizGuessSeconds to lock in a guess (the
// duelists play for the stake, everyone else for fun). The last guess, or the
// time running out, reveals the answer; the reveal shows who guessed whom.

/** Server time, ticking a few times a second. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

type VsStep = Extract<GameState['pendingQueue'][number], { type: 'vsBattle' }>;

function QuizPanel({ state, step, quiz, playerId, busy, send }: {
  state: GameState; step: VsStep; quiz: NonNullable<VsStep['quiz']>; playerId: string; busy: boolean;
  send: (a: Record<string, unknown>) => Promise<void>;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const now = useNow(!quiz.answer);
  const left = useCountdown(quiz.startedAt, CONFIG.quizGuessSeconds);
  const name = (id: string) => state.players[id]?.realName ?? id;
  const duelist = step.attackerId === playerId || step.defenderId === playerId;
  const opp = step.attackerId === playerId ? step.defenderId : step.attackerId;
  const battle = VS_BATTLES.find(b => b.id === step.battleId)!;
  const vs = `${name(step.attackerId)} vs ${name(step.defenderId)}`;
  const mine = quiz.guesses?.[playerId];
  const players = state.turnOrder.filter(id => isActive(state, id));
  const guessed = players.filter(id => quiz.guesses?.[id]).length;
  const question = quiz.kind === 'photo' ? 'Who is in the photo?' : 'Who is the quote about?';

  // Time's up on this phone: ask the server to reveal (it checks the time itself)
  const deadline = quizDeadline(quiz);
  const timeUp = !!deadline && now >= deadline && !quiz.answer;
  const sentTimeUp = useRef(false);
  useEffect(() => {
    if (!timeUp || sentTimeUp.current) return;
    sentTimeUp.current = true;
    send({ type: 'quizTimeUp', id: newActionId(), playerId });
  }, [timeUp, send, playerId]);

  if (quiz.answer) {
    const winner = quizWinner(step);
    const outcome = winner ? (winner === playerId ? `You win ${step.stake} coins!` : `${name(winner)} wins ${step.stake} coins`) : `A tie: ${vs} keep their coins`;
    const order = [step.attackerId, step.defenderId, ...players.filter(id => id !== step.attackerId && id !== step.defenderId)];
    return (
      <Panel title={`⚔️ It’s ${quiz.answer}!`} subtitle={duelist || winner ? outcome : `${battle.name}: ${vs}. ${outcome}.`} accent="#c94dab">
        {order.map(id => {
          const g = quiz.guesses?.[id];
          const right = g === quiz.answer;
          return (
            <div key={id} className="flex items-center gap-2 px-3 py-2 rounded-xl font-black" style={{ background: id === playerId ? '#3d518f' : '#2d3f7a' }}>
              <PlayerAvatar player={state.players[id]} size={24} />
              <span className="flex-1 min-w-0 truncate">{id === playerId ? 'You' : name(id)}{(id === step.attackerId || id === step.defenderId) ? ' ⚔️' : ''}</span>
              <span style={{ color: g ? (right ? '#7fd38d' : '#ff9a9a') : 'rgba(255,255,255,0.4)' }}>{g ? `${g} ${right ? '✓' : '✗'}` : 'no guess'}</span>
            </div>
          );
        })}
      </Panel>
    );
  }

  // Waiting for both duelists to be ready
  if (!quiz.startedAt) {
    const ready = quiz.ready ?? [];
    return (
      <Panel title={`⚔️ ${battle.name}: ${vs}`}
        subtitle={duelist ? `Stake: ${step.stake} coins. Tap Ready: when you both are, a ${CONFIG.quizCountdownSeconds}-second countdown starts and the ${quiz.kind} shows on the screen. Everyone guesses; if you’re both right, the faster one wins.`
          : `Get ready to guess along! When both are ready, the ${quiz.kind} shows on the screen.`}
        accent="#c94dab">
        <div className="flex gap-2">
          {[step.attackerId, step.defenderId].map(id => (
            <div key={id} className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl font-black text-sm" style={{ background: '#2d3f7a' }}>
              <PlayerAvatar player={state.players[id]} size={22} />
              <span className="truncate">{name(id)}</span>
              <span className="ml-auto">{ready.includes(id) ? '✅' : '…'}</span>
            </div>
          ))}
        </div>
        {duelist && !ready.includes(playerId) && (
          <Choice primary label="I’m ready!" onClick={() => send({ type: 'quizReady', id: newActionId(), playerId })} disabled={busy} />
        )}
        {duelist && ready.includes(playerId) && <p className="text-center text-sm font-bold" style={{ opacity: 0.6 }}>Waiting for {name(opp)}…</p>}
      </Panel>
    );
  }

  // Counting down
  if (now < quiz.startedAt) {
    return (
      <Panel title={`⚔️ ${battle.name}: ${vs}`} subtitle="Look at the screen!" accent="#c94dab">
        <div className="text-center text-7xl font-black tabular-nums py-2 cc-pop" key={Math.ceil((quiz.startedAt - now) / 1000)} style={{ color: '#d4a93e' }}>
          {Math.ceil((quiz.startedAt - now) / 1000)}
        </div>
      </Panel>
    );
  }

  const timer = <span className="tabular-nums" style={{ color: left !== null && left <= 10 ? '#ff9a9a' : '#d4a93e' }}>⏱ {left ?? CONFIG.quizGuessSeconds} s</span>;
  if (mine) {
    return (
      <Panel title={<div className="flex justify-between gap-2"><span>⚔️ You guessed {mine}</span>{timer}</div>}
        subtitle={`${guessed} of ${players.length} have guessed. The answer shows when everyone has, or when the time is up.`}
        accent="#c94dab" />
    );
  }
  return (
    <Panel title={<div className="flex justify-between gap-2"><span>⚔️ {question}</span>{timer}</div>}
      subtitle={duelist ? `Look at the screen and pick a name. You can’t change it once locked in. Faster wins if you’re both right. Stake: ${step.stake} coins vs ${name(opp)}.`
        : `${vs}. Guess along for fun: look at the screen and pick a name.`}
      accent="#c94dab">
      {quiz.kind === 'quote' && quiz.quote && (
        <div className="px-4 py-3 rounded-2xl text-base font-bold italic" style={{ background: '#1b2745' }}>“{quiz.quote}”</div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {QUIZ_NAMES.map(g => (
          <button key={g} onClick={() => setPick(g)} disabled={busy}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl font-black text-left disabled:opacity-35"
            style={{ background: pick === g ? '#d4a93e' : '#2d3f7a', color: pick === g ? '#1b2745' : 'white' }}>
            <Avatar realName={g} character={g} color={pick === g ? '#1b2745' : '#3d518f'} size={28} />
            {g}
          </button>
        ))}
      </div>
      <Choice primary label={pick ? `Lock in: ${pick}` : 'Pick a name'} disabled={busy || !pick}
        onClick={() => pick && send({ type: 'quizGuess', id: newActionId(), playerId, guess: pick })} />
    </Panel>
  );
}

// ── You've been challenged ───────────────────────────────────────────────────
// Hard to miss: a full-screen card and a buzz (Android; iPhones don't allow it).
function ChallengeAlert({ from, stake }: { from: string; stake: number }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try { navigator.vibrate?.([200, 100, 200, 100, 300]); } catch { /* not supported */ }
  }, []);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(10,16,32,0.85)' }}>
      <div className="cc-pop w-full max-w-sm rounded-3xl p-6 text-center" style={{ background: '#c94dab', boxShadow: '0 0 0 4px #ffffff40' }}>
        <div className="text-xs font-black uppercase tracking-widest" style={{ opacity: 0.85 }}>1 vs 1</div>
        <div className="text-7xl my-3">⚔️</div>
        <div className="text-3xl font-black leading-tight">{from} challenges you!</div>
        <div className="text-base font-bold mt-2" style={{ opacity: 0.9 }}>Stake: {stake} coins. You pick the battle.</div>
        <button onClick={() => { setOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="cc-btn w-full py-4 text-lg mt-6" style={{ background: '#fbf1dc', color: '#1b2745' }}>
          Pick the battle
        </button>
      </div>
    </div>
  );
}

// ── Main panel ───────────────────────────────────────────────────────────────

export default function PendingPanel({ state, playerId, token }: {
  state: GameState; playerId: string; token: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Boo's Bargain: which deal was picked, before choosing a target
  const [booDeal, setBooDeal] = useState<'stealCoins' | 'stealStar' | null>(null);
  // VS: the picked opponent and stake, before sending the challenge
  const [vsTarget, setVsTarget] = useState<string | null>(null);
  const [stake, setStake] = useState<number>(CONFIG.vsMinStake);

  const step = state.pendingQueue[0];
  if (!step || state.phase !== 'playing') return null;

  const me = state.players[playerId];
  const responder = pendingResponder(state);
  const myMove = responder === playerId;
  const others = state.turnOrder.filter(id => id !== playerId).map(id => state.players[id]);
  const name = (id: string) => state.players[id]?.realName ?? id;

  async function answer(a: PendingAnswer) {
    return send({ type: 'answerPending', id: newActionId(), playerId, answer: a });
  }

  async function send(action: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, token }),
      });
      if (!res.ok) setError((await res.json()).error ?? 'Something went wrong');
    } catch {
      setError('No connection. Try again.');
    }
    setBusy(false);
    setBooDeal(null);
    setVsTarget(null);
  }

  let body: React.ReactNode = null;

  switch (step.type) {
    case 'starOffer':
      if (!myMove) return null;
      body = (
        <Panel title="⭐ You passed the Star!" subtitle={`Buy it for ${CONFIG.starPrice} coins? You have ${me.coins}.`}>
          <Choice primary label={`Buy the Star (−${CONFIG.starPrice})`} onClick={() => answer({ type: 'starOffer', buy: true })} disabled={busy || me.coins < CONFIG.starPrice} />
          <Choice label="Not now" onClick={() => answer({ type: 'starOffer', buy: false })} disabled={busy} />
        </Panel>
      );
      break;

    case 'shop': {
      if (!myMove) return null;
      const full = me.items.length >= CONFIG.itemLimit;
      const stock = ALL_ITEM_IDS.filter(id => ITEMS[id].shops.includes(step.shopId));
      body = (
        <Panel
          title={`🛍️ Shop ${step.shopId}`}
          subtitle={full ? `Your bag is full (${CONFIG.itemLimit} items).` : `You have ${me.coins} coins. Buy one item or leave.`}
          accent="#c47b3a"
        >
          {stock.map(id => (
            <Choice
              key={id}
              label={<>{ITEM_ICON[id]} {ITEMS[id].name} · {ITEMS[id].price} coins</>}
              detail={<><ItemEffect itemId={id} />{ITEM_HOW[id] ? `. ${ITEM_HOW[id]}` : ''}{id === 'superShield' ? '. Works by itself: blocks the next attack on you.' : ''}</>}
              onClick={() => answer({ type: 'shop', itemId: id })}
              disabled={busy || full || me.coins < ITEMS[id].price}
            />
          ))}
          <Choice primary label="Leave the shop" onClick={() => answer({ type: 'shop', itemId: null })} disabled={busy} />
        </Panel>
      );
      break;
    }

    case 'chooseVsOpponent': {
      if (!myMove) return null;
      // Same-space battle: only the players on your space; with just one, they are picked already
      const choices = step.among ? step.among.map(id => state.players[id]).filter(Boolean) : others;
      const onlyOne = step.among && choices.length === 1 ? choices[0].id : null;
      const target = (vsTarget ?? onlyOne) ? state.players[(vsTarget ?? onlyOne)!] : null;
      if (target) {
        const max = vsMaxStake(me, target);
        const min = Math.min(CONFIG.vsMinStake, max);
        const value = Math.min(Math.max(stake, min), max);
        const nudge = (d: number) => setStake(Math.min(Math.max(value + d, min), max));
        body = (
          <Panel
            title={step.among ? `⚔️ Same space as ${target.realName}! How many coins?` : `⚔️ How many coins vs ${target.realName}?`}
            subtitle={max > 0 ? `Winner takes it all. You can stake ${min}–${max} (${target.realName} has ${target.coins}, you have ${me.coins}).` : 'One of you has no coins, so this battle is for 0.'}
            accent="#c94dab"
          >
            {max > 0 && (
              <div className="flex items-center justify-center gap-4 py-2">
                <button className="cc-key w-14 h-14 text-2xl" onClick={() => nudge(-1)} disabled={busy || value <= min}>−</button>
                <div className="text-5xl font-black tabular-nums w-24 text-center">{value}</div>
                <button className="cc-key w-14 h-14 text-2xl" onClick={() => nudge(1)} disabled={busy || value >= max}>+</button>
              </div>
            )}
            {max > 0 && (
              <div className="flex gap-2">
                {[...new Set([min, Math.ceil(max / 2), max])].map(v => (
                  <button key={v} onClick={() => setStake(v)} disabled={busy}
                    className="flex-1 py-2 rounded-xl font-black text-sm"
                    style={{ background: v === value ? '#d4a93e' : '#2d3f7a', color: v === value ? '#1b2745' : 'white' }}>
                    {v === max ? `All in (${v})` : v}
                  </button>
                ))}
              </div>
            )}
            <Choice primary label={`Challenge for ${value} coins`} onClick={() => answer({ type: 'chooseVsOpponent', opponentId: target.id, stake: value })} disabled={busy} />
            {!onlyOne && <Choice label="Pick someone else" onClick={() => setVsTarget(null)} disabled={busy} />}
          </Panel>
        );
      } else {
        body = (
          <Panel title={step.among ? '⚔️ Same space!' : '⚔️ VS space!'}
            subtitle={step.among ? 'You landed where others stand. Pick who you challenge, then how many coins. They pick the battle.' : 'Pick who you challenge, then how many coins. They pick the battle.'}
            accent="#c94dab">
            {choices.map(p => (
              <PlayerChoice key={p.id} player={p} detail={`${p.coins} coins · max stake ${vsMaxStake(me, p)}`} onClick={() => { setVsTarget(p.id); setStake(CONFIG.vsMinStake); }} disabled={busy} />
            ))}
          </Panel>
        );
      }
      break;
    }

    case 'chooseVsBattle':
      if (myMove) {
        body = (
          <>
          <ChallengeAlert key={`${step.attackerId}-${step.defenderId}-${step.stake}`} from={name(step.attackerId)} stake={step.stake} />
          <Panel title={`⚔️ ${name(step.attackerId)} challenges you!`} subtitle={`Stake: ${step.stake} coins. Winner takes it all. You pick the battle.`} accent="#c94dab">
            <BattleChoice attackerId={step.attackerId} defenderId={step.defenderId} busy={busy}
              onPick={battleId => answer({ type: 'chooseVsBattle', battleId })} />
          </Panel>
          </>
        );
      } else if (step.attackerId === playerId) {
        body = <Panel title="⚔️ Challenge sent" subtitle={`Stake: ${step.stake} coins. Waiting for ${name(step.defenderId)} to pick the battle…`} accent="#c94dab" />;
      } else return null;
      break;

    case 'vsBattle': {
      const battle = VS_BATTLES.find(b => b.id === step.battleId)!;
      const inIt = step.attackerId === playerId || step.defenderId === playerId;
      const quiz = step.quiz;
      if (!quiz) {
        if (!inIt) return null;
        const opp = step.attackerId === playerId ? step.defenderId : step.attackerId;
        body = <Panel title={`⚔️ ${battle.name} vs ${name(opp)}`} subtitle={`${battle.howItWorks}. Stake: ${step.stake} coins. The host runs it.`} accent="#c94dab" />;
        break;
      }
      if (!isActive(state, playerId)) return null;
      body = <QuizPanel key={quiz.id} state={state} step={step} quiz={quiz} playerId={playerId} busy={busy} send={send} />;
      break;
    }

    case 'deathroll': {
      const opp = step.attackerId === playerId ? step.defenderId : step.attackerId;
      if (step.attackerId !== playerId && step.defenderId !== playerId) {
        // Watching: who rolls, and the last roll
        body = (
          <Panel title={`🎲 Deathroll: ${name(step.attackerId)} vs ${name(step.defenderId)}`} subtitle={`Stake: ${step.stake} coins. Whoever rolls a 1 loses.`} accent="#c94dab">
            <div className="flex items-center justify-around py-1">
              <div className="text-center">
                <div className="text-xs font-bold" style={{ opacity: 0.5 }}>{step.lastRoll ? 'Last roll' : 'First roll'}</div>
                <div className="text-4xl font-black tabular-nums">{step.lastRoll ?? '—'}</div>
              </div>
              <div className="text-center text-sm font-black" style={{ color: '#d4a93e' }}>{name(step.currentRollerId)} rolls<br />1–{step.currentMax}</div>
            </div>
          </Panel>
        );
        break;
      }
      body = (
        <Panel title={`🎲 Deathroll vs ${name(opp)}`} subtitle={`Stake: ${step.stake} coins. Roll a 1 and you lose.`} accent="#c94dab">
          <div className="text-center py-2">
            <div className="text-xs font-bold" style={{ opacity: 0.5 }}>{step.lastRoll ? 'Last roll' : 'First roll'}</div>
            <div className="text-5xl font-black tabular-nums">{step.lastRoll ?? '—'}</div>
          </div>
          {myMove
            ? <Choice primary label={`Roll 1–${step.currentMax}`} onClick={() => answer({ type: 'deathroll' })} disabled={busy} />
            : <p className="text-center text-sm font-bold" style={{ opacity: 0.6 }}>Waiting for {name(opp)} to roll 1–{step.currentMax}…</p>}
        </Panel>
      );
      break;
    }

    case 'giftSwap':
      if (!myMove) return null;
      body = (
        <Panel title={<>🎁 You got {ITEM_ICON[step.newItem]} {ITEMS[step.newItem].name}</>} subtitle={<><ItemEffect itemId={step.newItem} />. Your bag is full: swap an item or keep your bag.</>} accent="#4ca85c">
          {me.items.map((id: ItemId, i) => (
            <Choice key={`${id}-${i}`} label={<>Swap out {ITEM_ICON[id]} {ITEMS[id].name}</>} detail={<ItemEffect itemId={id} />} onClick={() => answer({ type: 'giftSwap', swapOut: id })} disabled={busy} />
          ))}
          <Choice primary label="Keep my bag" onClick={() => answer({ type: 'giftSwap', swapOut: null })} disabled={busy} />
        </Panel>
      );
      break;

    case 'booBargain':
      if (!myMove) return null;
      if (booDeal) {
        const targets = booDeal === 'stealStar' ? others.filter(p => p.stars > 0) : others;
        body = (
          <Panel title={booDeal === 'stealStar' ? '👻 Steal a Star from…' : '👻 Steal coins from…'} accent="#4ca85c">
            {targets.map(p => (
              <PlayerChoice
                key={p.id}
                player={p}
                detail={booDeal === 'stealStar' ? `${p.stars} Stars` : `${p.coins} coins`}
                onClick={() => answer({ type: 'booBargain', choice: booDeal, targetId: p.id })}
                disabled={busy}
              />
            ))}
            <Choice label="Back" onClick={() => setBooDeal(null)} disabled={busy} />
          </Panel>
        );
      } else {
        body = (
          <Panel title="👻 Boo's Bargain" subtitle={`You have ${me.coins} coins.`} accent="#4ca85c">
            <Choice label={`Pay ${CONFIG.booBargainCoinCost}: steal up to ${CONFIG.booBargainCoinMax} coins`} onClick={() => setBooDeal('stealCoins')} disabled={busy || me.coins < CONFIG.booBargainCoinCost} />
            <Choice label={`Pay ${CONFIG.booBargainStarCost}: steal a Star`} onClick={() => setBooDeal('stealStar')} disabled={busy || me.coins < CONFIG.booBargainStarCost || !others.some(p => p.stars > 0)} />
            <Choice primary label="No deal" onClick={() => answer({ type: 'booBargain', choice: 'skip' })} disabled={busy} />
          </Panel>
        );
      }
      break;

    case 'shootingStar':
      if (!myMove) return null;
      body = (
        <ShootingStarSpin others={others} disabled={busy} onDone={() => answer({ type: 'shootingStar' })} />
      );
      break;

    case 'yoshisEgg':
      if (!myMove) return null;
      body = <YoshiEggCrack disabled={busy} onDone={() => answer({ type: 'yoshisEgg' })} />;
      break;

    case 'applySpace':
      return null;
  }

  return (
    <div className="mx-5 mb-4">
      {body}
      {error && <p className="text-sm font-bold mt-2 text-center" style={{ color: '#e05252' }}>{error}</p>}
    </div>
  );
}
