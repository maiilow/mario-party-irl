'use client';
// Shows the pending step that is waiting on this phone (or that this player is
// part of) and sends the answer to the server. The server decides what happens;
// this component only offers the choices.
import { useState } from 'react';
import { CONFIG, ITEMS, VS_BATTLES, ALL_ITEM_IDS } from '@/lib/game.config';
import { pendingResponder, vsMaxStake } from '@/lib/reducer';
import type { GameState, ItemId, PendingAnswer, Player } from '@/lib/game.types';
import { newActionId } from '@/lib/actionId';

// ── Building blocks ──────────────────────────────────────────────────────────

function Panel({ title, subtitle, children, accent = '#d4a93e' }: {
  title: string; subtitle?: string; children?: React.ReactNode; accent?: string;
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
  label: string; detail?: string; onClick: () => void; disabled?: boolean; primary?: boolean;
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
      <div className="cc-avatar" style={{ width: 32, height: 32, fontSize: 14, background: player.color }}>
        {player.character[0].toUpperCase()}
      </div>
      <div className="text-left">
        <div className="font-black">{player.realName} <span style={{ opacity: 0.5 }}>· {player.character}</span></div>
        {detail && <div className="text-xs font-semibold" style={{ opacity: 0.6 }}>{detail}</div>}
      </div>
    </button>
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
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: { type: 'answerPending', id: newActionId(), playerId, answer: a },
          token,
        }),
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
              label={`${ITEMS[id].name} · ${ITEMS[id].price} coins`}
              detail={ITEMS[id].effect}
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
      const target = vsTarget ? state.players[vsTarget] : null;
      if (target) {
        const max = vsMaxStake(me, target);
        const min = Math.min(CONFIG.vsMinStake, max);
        const value = Math.min(Math.max(stake, min), max);
        const nudge = (d: number) => setStake(Math.min(Math.max(value + d, min), max));
        body = (
          <Panel
            title={`⚔️ How many coins vs ${target.realName}?`}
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
            <Choice label="Pick someone else" onClick={() => setVsTarget(null)} disabled={busy} />
          </Panel>
        );
      } else {
        body = (
          <Panel title="⚔️ VS space!" subtitle="Pick who you challenge, then how many coins. They pick the battle." accent="#c94dab">
            {others.map(p => (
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
          <Panel title={`⚔️ ${name(step.attackerId)} challenges you!`} subtitle={`Stake: ${step.stake} coins. Winner takes it all. You pick the battle.`} accent="#c94dab">
            {VS_BATTLES.map(b => (
              <Choice key={b.id} label={b.name} detail={b.howItWorks} onClick={() => answer({ type: 'chooseVsBattle', battleId: b.id })} disabled={busy} />
            ))}
          </Panel>
        );
      } else if (step.attackerId === playerId) {
        body = <Panel title="⚔️ Challenge sent" subtitle={`Stake: ${step.stake} coins. Waiting for ${name(step.defenderId)} to pick the battle…`} accent="#c94dab" />;
      } else return null;
      break;

    case 'vsBattle': {
      if (step.attackerId !== playerId && step.defenderId !== playerId) return null;
      const battle = VS_BATTLES.find(b => b.id === step.battleId)!;
      const opp = step.attackerId === playerId ? step.defenderId : step.attackerId;
      body = (
        <Panel title={`⚔️ ${battle.name} vs ${name(opp)}`} subtitle={`${battle.howItWorks}. Stake: ${step.stake} coins. The host runs it and taps the winner.`} accent="#c94dab" />
      );
      break;
    }

    case 'deathroll': {
      if (step.attackerId !== playerId && step.defenderId !== playerId) return null;
      const opp = step.attackerId === playerId ? step.defenderId : step.attackerId;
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
        <Panel title={`🎁 You got ${ITEMS[step.newItem].name}`} subtitle={`${ITEMS[step.newItem].effect}. Your bag is full: swap an item or keep your bag.`} accent="#4ca85c">
          {me.items.map((id: ItemId, i) => (
            <Choice key={`${id}-${i}`} label={`Swap out ${ITEMS[id].name}`} detail={ITEMS[id].effect} onClick={() => answer({ type: 'giftSwap', swapOut: id })} disabled={busy} />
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

    case 'bowserChallenge':
      if (!myMove) return null;
      body = (
        <Panel title="🔥 Bowser's Challenge" subtitle={`The host gives you a 1-minute challenge. Win +${CONFIG.bowserChallengePayout}, lose −${CONFIG.bowserChallengePayout}.`} accent="#9b4de0">
          <Choice primary label="I won" onClick={() => answer({ type: 'bowserChallenge', won: true })} disabled={busy} />
          <Choice label="I lost" onClick={() => answer({ type: 'bowserChallenge', won: false })} disabled={busy} />
        </Panel>
      );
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
