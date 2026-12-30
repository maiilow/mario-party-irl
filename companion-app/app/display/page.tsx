'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGameState } from '@/lib/useGameState';
import { BONUS_STARS, CONFIG, ITEMS, MINIGAME_LETTERS, RULE_CHANGES, VS_BATTLES, getMinigame, teamName } from '@/lib/game.config';
import { BowserWheelOverlay } from '../BowserWheel';
import { ITEM_ICON } from '@/lib/itemDisplay';
import type { GameState, LogEntry, Player } from '@/lib/game.types';
import LobbyDisplay from './LobbyDisplay';
import DisplayFrame, { displayZoom } from './DisplayFrame';
import SoundCues, { useCue } from './SoundCues';
import { playBigEvent, playBonusLand, playWinner } from '@/lib/sound';
import BonusRace from '../BonusRace';
import { StarFlyer, usePlayback, useReveal } from '../BonusFly';
import { PlayerAvatar } from '../PlayerAvatar';
import { BONUS_REVEAL_STYLE, FINAL_CARD_MS, FINAL_FADE_MS, FINAL_INTRO_MS, FINAL_SORT_MS, FINAL_SORT_PAUSE_MS, finalRevealMs } from '@/lib/bonusRace';
import { TV_ONLY, bonusStarsInPlay, finalRanking, finalWinners, isActive, quizWinner } from '@/lib/reducer';
import { useCountdown } from '@/lib/useCountdown';
import { groupLog, groupedText } from '@/lib/logGroups';
import { serverNow } from '@/lib/serverClock';

function Avatar({ player, size = 40 }: { player: Player; size?: number }) {
  return <PlayerAvatar player={player} size={size} />;
}

/** The player's icon; the winner wears a crown. */
function Crowned({ player, size, crowned }: { player: Player; size: number; crowned?: boolean }) {
  return (
    <div className="relative">
      <Avatar player={player} size={size} />
      {crowned && (
        // worn at a jaunty angle, towards the left of the head
        <span className="absolute cc-crown" style={{ left: `calc(50% - ${size * 0.4}px)`, top: -size * 0.38, fontSize: size * 0.62, lineHeight: 1 }}>👑</span>
      )}
    </div>
  );
}

/** The bonus Stars a player has won, as small badges. */
function BonusBadges({ names, starFor, compact }: { names: string[]; starFor?: string; compact?: boolean }) {
  return (
    <div className={`flex flex-wrap gap-1 ${compact ? 'min-h-[28px]' : 'justify-center gap-1.5 min-h-[28px]'}`} data-star-for={starFor}>
      {names.map(n => (
        <span key={n} className={`cc-pop rounded-full font-black ${compact ? 'px-2.5 py-1 text-xs' : 'px-2.5 py-1 text-xs'}`}
          style={{ background: 'rgba(212,169,62,0.18)', color: '#f3cf6a' }}>
          ⭐ {n}
        </span>
      ))}
    </div>
  );
}

function StatBadge({ icon, value, starFor, big }: { icon: string; value: number; starFor?: string; big?: boolean }) {
  return (
    <span className={`flex items-center gap-1 ${big ? 'text-lg gap-1.5' : 'text-sm'} font-bold`} data-star-for={starFor}>
      <span>{icon}</span>
      {/* keyed by value, so a new Star count pops in */}
      <span key={value} className={starFor ? 'cc-pop inline-block' : undefined}>{value}</span>
    </span>
  );
}


function ItemIcons({ player, big }: { player: Player; big?: boolean }) {
  if (player.items.length === 0) return null;
  return (
    <span className={`flex items-center gap-1 ${big ? 'text-lg' : 'text-sm'}`}>
      {!big && <span className="text-xs font-bold text-white/50">Items:</span>}
      {player.items.map((item, i) => <span key={i} title={ITEMS[item].name}>{ITEM_ICON[item]}</span>)}
    </span>
  );
}

/** The items with their names on a line of their own ("No items" in faint grey, three items as icons only), so all cards match. */
function ItemLine({ player, className = '' }: { player: Player; className?: string }) {
  return (
    <div className={`text-sm font-bold truncate leading-snug ${className}`} style={{ color: player.items.length ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.3)' }}>
      {player.items.length === 0 ? 'No items'
        // three names don't fit on one line: then the icons alone
        : player.items.length > 2 ? <span className="inline-flex items-center gap-2">Items:{player.items.map((i, k) => <span key={k} title={ITEMS[i].name}>{ITEM_ICON[i]}</span>)}</span>
        : player.items.map((i, k) => <span key={k}>{k > 0 && ' · '}{ITEM_ICON[i]} {ITEMS[i].name}</span>)}
    </div>
  );
}

/** Where the player's token stands. */
function SpaceBadge({ player, big }: { player: Player; big?: boolean }) {
  const at = player.space === null ? 'Start' : String(player.space);
  return <span className={`${big ? 'text-lg' : 'text-sm'} font-bold text-white/70 whitespace-nowrap`} title={`Space ${player.space ?? 'Start'}`}>📍 {at}</span>;
}

/** A player who went home mid-game: the whole card in grey and dimmed (unless they still won). */
function goneStyle(player: Player, crowned?: boolean): React.CSSProperties {
  return player.left && !crowned ? { filter: 'grayscale(1)', opacity: 0.45 } : {};
}

/** Shown next to a player who went home mid-game (score frozen). */
function WentHome() {
  return <span className="ml-2 text-xs font-bold text-white/50 whitespace-nowrap">🏠 went home</span>;
}

/** Whose turn it is: a gold frame around their card. */
const CURRENT: React.CSSProperties = { outline: '3px solid #d4a93e' };

function PlayerRow({ player, rank, glow, crowned, hideItems, current, big }: { player: Player; rank: number; glow?: boolean; crowned?: boolean; hideItems?: boolean; current?: boolean; big?: boolean }) {
  // Two lines: the name gets the full width, Stars, coins and items go below it
  return (
    <div className={`cc-card flex items-center ${big ? 'gap-3 px-4 py-2.5' : 'gap-3 px-4 py-2'} ${glow ? 'cc-glow' : ''}`} data-player={player.id} style={{ ...goneStyle(player, crowned), ...(current ? { ...CURRENT, background: '#2d3f7a' } : {}) }}>
      <span className={`w-6 text-center font-black text-white/50 ${big ? 'text-lg' : 'text-sm'}`}>{rank}</span>
      <Crowned player={player} size={big ? 52 : 36} crowned={crowned} />
      <div className="flex-1 min-w-0">
        <div className={`truncate leading-tight ${big ? 'text-xl font-black' : 'font-bold'}`}>
          {player.realName}
          <span className={`ml-2 font-bold text-white/50 ${big ? 'text-sm' : 'text-xs'}`}>{player.character}</span>
          {player.left && <WentHome />}
          {current && <span className={`ml-2 font-black ${big ? 'text-sm' : 'text-xs'}`} style={{ color: '#d4a93e' }}>🎲 rolling</span>}
        </div>
        <div className={`flex flex-wrap items-center ${big ? 'gap-x-5 mt-0.5' : 'gap-x-3 mt-0.5'} text-sm font-bold text-white/80`}>
          <StatBadge icon="⭐" value={player.stars} starFor={player.id} big={big} />
          <StatBadge icon="🪙" value={player.coins} big={big} />
          {!hideItems && <SpaceBadge player={player} big={big} />}
          {!hideItems && !big && <ItemIcons player={player} />}
        </div>
        {/* While playing: the items get a line of their own, with their names */}
        {!hideItems && big && <ItemLine player={player} className="mt-1" />}
      </div>
    </div>
  );
}

function FeaturedCard({ player, rank, glow, crowned, badges, hideItems, current, big }: {
  player: Player; rank: number; glow?: boolean; crowned?: boolean; badges?: string[]; hideItems?: boolean; current?: boolean; big?: boolean;
}) {
  // While playing (big): photo beside the name and character, so the top three take less height
  if (big && !crowned) return (
    <div className={`cc-card h-full flex flex-col justify-center gap-2 px-5 py-4 relative ${glow ? 'cc-glow' : ''}`} data-player={player.id}
      style={{ ...goneStyle(player), ...(current ? CURRENT : {}), background: '#2d3f7a' }}>
      <span className="absolute top-2 right-3 font-black text-white/20 text-4xl">{rank}</span>
      <div className="flex items-center gap-4 min-w-0">
        <Avatar player={player} size={64} />
        <div className="min-w-0">
          {current && <div className="text-sm font-black leading-tight" style={{ color: '#d4a93e' }}>🎲 rolling</div>}
          <div className="font-black text-2xl leading-tight truncate pr-8">{player.realName}</div>
          <div className="text-white/50 font-bold text-base truncate">{player.character}{player.left && <WentHome />}</div>
        </div>
      </div>
      <div className="flex items-center gap-x-6 whitespace-nowrap">
        <StatBadge icon="⭐" value={player.stars} starFor={player.id} big />
        <StatBadge icon="🪙" value={player.coins} big />
        {!hideItems && <SpaceBadge player={player} big />}
      </div>
      {!hideItems && <ItemLine player={player} className="-mt-1" />}
      {badges && badges.length > 0 && <BonusBadges names={badges} />}
    </div>
  );

  return (
    <div className={`cc-card h-full flex flex-col items-center ${big ? 'gap-1.5 p-4' : 'gap-1.5 p-3'} relative ${glow || crowned ? 'cc-glow' : ''}`} data-player={player.id}
      // grows from its top edge, so it keeps its gap below the banner
      style={{ ...goneStyle(player, crowned), ...(current ? CURRENT : {}), background: '#2d3f7a', transform: crowned ? 'scale(1.05)' : undefined, transformOrigin: 'center top', transition: 'transform 1s cubic-bezier(0.22,1,0.36,1)', zIndex: crowned ? 2 : undefined }}>
      <span className={`absolute top-2 right-3 font-black text-white/20 ${big ? 'text-4xl' : 'text-2xl'}`}>{rank}</span>
      <div className={crowned ? 'mt-6' : ''} style={{ transition: 'margin 0.8s' }}><Crowned player={player} size={big ? 64 : 38} crowned={crowned} /></div>
      <div className={`font-black text-center leading-tight ${big ? 'text-2xl' : 'text-base'}`}>{player.realName}</div>
      <div className={`text-white/50 font-bold ${big ? 'text-base' : 'text-xs'}`}>{player.character}{player.left && <WentHome />}</div>
      {current && <span className={`absolute top-2 left-3 font-black ${big ? 'text-base' : 'text-xs'}`} style={{ color: '#d4a93e' }}>🎲 rolling</span>}
      <div className={`flex flex-wrap justify-center ${big ? 'gap-x-6 mt-1' : 'gap-x-4'}`}>
        <StatBadge icon="⭐" value={player.stars} starFor={player.id} big={big} />
        <StatBadge icon="🪙" value={player.coins} big={big} />
        {!hideItems && <SpaceBadge player={player} big={big} />}
        {!hideItems && <ItemIcons player={player} big={big} />}
      </div>
      {badges && badges.length > 0 && <BonusBadges names={badges} />}
    </div>
  );
}

/**
 * While the bonus Stars are revealed: no Stars, coins or items (and the cards
 * stay in turn order), only the bonus Stars each player has won. The winner
 * reveal shows each card's numbers again, one card at a time.
 */
function SecretCard({ player, badges, glow, showStats }: {
  player: Player; badges: string[]; glow?: boolean; showStats: boolean;
}) {
  // Compact, so every player fits on the TV: photo left, name and numbers right, badges below
  return (
    <div className={`cc-card flex flex-col gap-2.5 px-4 py-[1.125rem] ${glow ? 'cc-glow' : ''}`} data-player={player.id}
      style={{ ...goneStyle(player), background: '#2d3f7a' }}>
      <div className="flex items-center gap-3 min-w-0">
        <Avatar player={player} size={56} />
        <div className="min-w-0">
          <div className="font-black text-xl leading-tight truncate">{player.realName}{player.left && <WentHome />}</div>
          <div className="flex gap-3 h-7 items-center">
            {showStats && (
              <div className="flex gap-3 cc-pop">
                <StatBadge icon="⭐" value={player.stars} />
                <StatBadge icon="🪙" value={player.coins} />
              </div>
            )}
          </div>
        </div>
      </div>
      <BonusBadges names={badges} starFor={player.id} compact />
    </div>
  );
}

function Dot({ active }: { active: boolean }) {
  return (
    <span
      className="inline-block rounded-full"
      style={{ width: 10, height: 10, background: active ? '#d4a93e' : 'rgba(255,255,255,0.2)' }}
    />
  );
}

/** Game over: the latest bonus Star, then the winner reveal. */
function FinishedBanner({ state, pending, finalStage }: {
  state: GameState; pending: boolean; finalStage: 'none' | 'suspense' | 'crowned';
}) {
  const shown = state.bonusAwards ?? [];
  const latest = shown[shown.length - 1];
  const def = latest && BONUS_STARS.find(b => b.id === latest.id);

  // min height: the banner never changes size, so the board below never jumps
  const box = 'cc-card cc-pop mb-3 px-5 py-4 flex items-center gap-5 min-h-[106px]';
  const style = { background: '#2d3f7a', outline: '3px solid #d4a93e' };
  const label = 'text-[0.7rem] font-black uppercase tracking-wide';

  // Once the winner is crowned their card says it all: no banner
  if (finalStage === 'crowned') return null;
  if (finalStage === 'suspense') {
    return (
      <div key="final" className={box} style={style}>
        <span className="text-[3rem] shrink-0 cc-fade-in">🥁</span>
        <div className="flex-1 min-w-0 cc-fade-in">
          <div className={label} style={{ color: '#d4a93e' }}>The final result</div>
          <div className="text-[1.8rem] font-black leading-tight">And the winner is…</div>
        </div>
      </div>
    );
  }
  if (latest && def && pending) {
    // The Star is on its way: name it, keep who gets it a secret
    return (
      // Same key as the result below: when the Star lands only the text changes,
      // the banner doesn't pop in again (that made the board jump)
      <div key={latest.id} className={box} style={style}>
        <span className="text-[2.4rem] shrink-0">⭐</span>
        <div className="flex-1 min-w-0">
          <div className={label} style={{ color: '#d4a93e' }}>Bonus Star {shown.length} of {bonusStarsInPlay(state).length} · {def.description}</div>
          <div className="text-[1.5rem] font-black leading-tight">{def.name}</div>
          <div className="text-base font-bold text-white/60 mt-1">Who gets it…?</div>
        </div>
      </div>
    );
  }
  if (latest && def) {
    const ws = latest.winners.map(id => state.players[id]).filter(Boolean);
    return (
      <div key={latest.id} className={box} style={style}>
        <span className="text-[2.4rem] shrink-0">⭐</span>
        <div className="flex-1 min-w-0">
          <div className={label} style={{ color: '#d4a93e' }}>Bonus Star {shown.length} of {bonusStarsInPlay(state).length} · {def.description}</div>
          <div className="text-[1.5rem] font-black leading-tight">{def.name}</div>
          <div className="text-base font-bold text-white/80 mt-1">
            {ws.length ? `${ws.map(p => p.realName).join(' & ')} · ${latest.score} ${def.unit}` : 'Nobody qualified'}
          </div>
        </div>
        <div className="flex -space-x-3">{ws.map(p => <Avatar key={p.id} player={p} size={45} />)}</div>
      </div>
    );
  }
  return (
    <div key="over" className={box} style={style}>
      <span className="text-[2.4rem] shrink-0">🏁</span>
      <div>
        <div className={label} style={{ color: '#d4a93e' }}>Game over</div>
        <div className="text-[1.5rem] font-black leading-tight">Time for the bonus Stars!</div>
        <div className="text-[0.9rem] font-bold text-white/60 mt-1">{bonusStarsInPlay(state).length} of the {BONUS_STARS.length} bonus Stars were drawn. Which ones?</div>
      </div>
    </div>
  );
}

// When the Star moves, the TV shows where to for this long.
const STAR_MOVED_MS = 8000;

function StarMovedOverlay({ state }: { state: GameState }) {
  // newest first; the TV's own notice (always made, see TV_ONLY), or any player's from older games
  const latest = (state.changes ?? []).find(c => c.starMovedTo && c.playerId === TV_ONLY) ?? (state.changes ?? []).find(c => c.starMovedTo);
  const latestId = latest?.id ?? null;
  // A move from before this page opened is old news; anything newer is shown
  // for STAR_MOVED_MS from the moment this page is on screen (a TV tab in the
  // background shows it when it comes back).
  const [shown, setShown] = useState<{ id: string | null; at: number }>(() => ({
    id: latest && serverNow() - latest.timestamp > STAR_MOVED_MS ? latest.id : null,
    at: 0,
  }));
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    function tick() {
      const t = serverNow();
      setNow(t);
      if (document.visibilityState !== 'visible') return;
      setShown(prev => (latestId && prev.id !== latestId ? { id: latestId, at: t } : prev));
    }
    tick();
    const timer = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [latestId]);

  if (!latest || shown.id !== latest.id || now - shown.at > STAR_MOVED_MS || latest.starMovedTo !== state.starSpot) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-10" style={{ background: 'rgba(10,16,32,0.75)' }}>
      <div key={latest.id} className="cc-card cc-pop px-16 py-10 text-center"
        style={{ background: '#2d3f7a', outline: '4px solid #d4a93e' }}>
        <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>The Star has moved!</div>
        <div className="text-9xl my-4">⭐</div>
        <div className="text-6xl font-black">Star spot {latest.starMovedTo}</div>
        {latest.reason && <div className="text-2xl font-bold text-white/70 mt-3">{latest.reason}</div>}
      </div>
    </div>
  );
}

/** New rules from this round (RULE_CHANGES): full screen until the host closes it or the first player moves. */
function AnnouncementOverlay({ state }: { state: GameState }) {
  const a = state.announcement;
  if (!a || state.phase !== 'playing') return null;
  const rules = RULE_CHANGES.filter(r => (a.ids as readonly string[]).includes(r.id));
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 p-12" style={{ background: 'rgba(10,16,32,0.94)' }}>
      <div className="text-base font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>Round {a.round} of {CONFIG.rounds}</div>
      <div className="text-4xl font-black">New from now on!</div>
      <div className="flex flex-col gap-3 w-full max-w-3xl">
        {rules.map((r, i) => (
          <div key={r.id} className="cc-card cc-pop flex items-center gap-5 px-6 py-4"
            style={{ background: '#2d3f7a', color: 'white', outline: '2px solid rgba(212,169,62,0.6)', animationDelay: `${0.3 + i * 0.5}s`, animationFillMode: 'both' }}>
            <span className="text-4xl shrink-0">{r.icon}</span>
            <div>
              <div className="text-2xl font-black" style={{ color: '#d4a93e' }}>{r.title}</div>
              <div className="text-lg font-semibold mt-1 leading-snug text-white/80">{r.text}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Server time, ticking a few times a second while `active`. */
function useNow(active = true, every = 250) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(serverNow()), every);
    return () => clearInterval(t);
  }, [active, every]);
  return now;
}

/**
 * A quiz VS battle: the two duelists get ready, a countdown runs, then the quote or
 * photo fills the screen while everyone guesses on their phone (with a timer). The
 * reveal shows who guessed whom; it stays until the host taps "Pay out".
 */
function QuizOverlay({ state }: { state: GameState }) {
  const step = state.pendingQueue[0];
  const quiz = state.phase === 'playing' && step?.type === 'vsBattle' ? step.quiz : undefined;
  const now = useNow(!!quiz && !quiz.answer);
  const left = useCountdown(quiz?.startedAt, CONFIG.quizGuessSeconds);
  if (!quiz || step?.type !== 'vsBattle') return null;
  const battle = VS_BATTLES.find(b => b.id === step.battleId);
  const a = state.players[step.attackerId];
  const d = state.players[step.defenderId];
  const players = state.turnOrder.filter(id => isActive(state, id)).map(id => state.players[id]);
  const counting = !!quiz.startedAt && now < quiz.startedAt;
  const showing = !!quiz.startedAt && !counting;
  const guessed = players.filter(p => quiz.guesses?.[p.id]);
  const winner = quiz.answer ? quizWinner(step) : null;
  return (
    <div className={`fixed inset-0 z-40 flex flex-col items-center justify-center p-10 ${quiz.answer ? 'gap-4' : 'gap-6'}`} style={{ background: 'rgba(10,16,32,0.92)' }}>
      <div className="flex items-center gap-4 text-3xl font-black shrink-0">
        <Avatar player={a} size={56} /> {a.realName}{!quiz.startedAt && <span className="text-2xl">{quiz.ready?.includes(a.id) ? '✅' : '⏳'}</span>}
        <span style={{ color: '#c94dab' }}>VS</span>
        {!quiz.startedAt && <span className="text-2xl">{quiz.ready?.includes(d.id) ? '✅' : '⏳'}</span>}{d.realName} <Avatar player={d} size={56} />
      </div>
      <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>
        {battle?.name} · {step.stake} coins
      </div>
      {!quiz.startedAt && (
        <div className="text-center">
          <div className="text-5xl font-black">Get ready!</div>
          <div className="text-2xl font-bold text-white/60 mt-3">Both tap “Ready” on their phone. Everyone guesses along on their phone, if both are right the faster wins.</div>
        </div>
      )}
      {counting && quiz.startedAt && (
        <div key={Math.ceil((quiz.startedAt - now) / 1000)} className="cc-pop text-[12rem] font-black leading-none" style={{ color: '#d4a93e' }}>
          {Math.ceil((quiz.startedAt - now) / 1000)}
        </div>
      )}
      {(showing || quiz.answer) && (quiz.kind === 'quote' ? (
        <div className="cc-card cc-pop max-w-5xl px-14 py-12 text-center text-5xl font-black leading-tight"
          style={{ background: '#2d3f7a', color: 'white', outline: '2px solid rgba(212,169,62,0.6)' }}>
          “{quiz.quote}”
        </div>
      ) : (
        // After the reveal the full photo (if sent) replaces the zoomed-in one.
        // The photo gets whatever height is left, so the names, answer and guesses always fit.
        <div className="relative w-full flex-1 min-h-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by our own API, only once shown in a battle */}
          <img key={quiz.answer && quiz.hasFull ? 'full' : 'zoomed'}
            src={quiz.answer && quiz.hasFull ? `/api/quiz/photo/${quiz.id}?full=1` : `/api/quiz/photo/${quiz.id}`}
            alt="Who is it?" className="cc-pop absolute inset-0 m-auto rounded-2xl"
            style={{ maxHeight: 'min(100%, 52vh)', maxWidth: '80vw', outline: '4px solid #d4a93e' }} />
        </div>
      ))}
      {quiz.answer ? (
        <>
          <div key="answer" className="cc-pop text-[2.625rem] font-black" style={{ color: '#d4a93e' }}>
            It’s {quiz.answer}! <span className="text-white/80 text-3xl">{winner ? `${state.players[winner].realName} wins ${step.stake} coins` : 'A tie'}</span>
          </div>
          {/* Who guessed whom */}
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 max-w-6xl">
            {players.map(p => {
              const g = quiz.guesses?.[p.id];
              const right = g === quiz.answer;
              const duel = p.id === a.id || p.id === d.id;
              return (
                <div key={p.id} className="cc-pop flex items-center gap-2 text-xl font-black px-3 py-1 rounded-xl"
                  style={{ background: duel ? '#2d3f7a' : 'transparent', color: g ? (right ? '#7fd37f' : '#e87a7a') : 'rgba(255,255,255,0.4)' }}>
                  <Avatar player={p} size={30} /> {p.realName}: {g ? `${g} ${right ? '✓' : '✗'}` : '—'}
                </div>
              );
            })}
          </div>
        </>
      ) : showing && (
        <div className="flex items-center gap-10">
          <div className="text-4xl font-black text-white/70">{quiz.kind === 'photo' ? 'Who is in the photo?' : 'Who is it about?'}</div>
          <div className="text-5xl font-black tabular-nums" style={{ color: left !== null && left <= 10 ? '#e87a7a' : '#d4a93e' }}>⏱ {left}</div>
          <div className="flex items-center gap-2">
            {players.map(p => (
              <div key={p.id} style={{ opacity: quiz.guesses?.[p.id] ? 1 : 0.3, transition: 'opacity 0.3s' }}><Avatar player={p} size={34} /></div>
            ))}
            <span className="text-2xl font-black ml-2">{guessed.length}/{players.length}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/** A Deathroll: both players, the stake and every roll so far, so the room can follow it. */
function DeathrollOverlay({ state }: { state: GameState }) {
  const step = state.pendingQueue[0];
  if (state.phase !== 'playing' || step?.type !== 'deathroll') return null;
  const a = state.players[step.attackerId];
  const d = state.players[step.defenderId];
  // This battle's rolls: the newest Deathroll lines in a row
  const rolls: LogEntry[] = [];
  for (const e of state.log) {
    if (!e.description.startsWith('Deathroll: ')) break;
    rolls.unshift(e);
  }
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 p-10" style={{ background: 'rgba(10,16,32,0.9)' }}>
      <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>🎲 Deathroll · {step.stake} coins · roll a 1 and you lose</div>
      <div className="flex items-center gap-16">
        {[a, d].map((p, i) => {
          const turn = step.currentRollerId === p.id;
          return (
            <div key={p.id} className="flex flex-col items-center gap-3" style={{ opacity: turn ? 1 : 0.55, transition: 'opacity 0.3s' }}>
              <div style={turn ? { borderRadius: 9999, ...CURRENT } : undefined}><Avatar player={p} size={110} /></div>
              <div className="text-4xl font-black">{p.realName}</div>
              <div className="text-xl font-black h-7" style={{ color: '#d4a93e' }}>{turn ? `rolls 1–${step.currentMax}…` : ''}</div>
              {i === 0 && <span className="sr-only">vs</span>}
            </div>
          );
        })}
      </div>
      <div key={step.lastRoll ?? 'none'} className="cc-pop text-[9rem] font-black leading-none tabular-nums">{step.lastRoll ?? '—'}</div>
      <div className="flex flex-wrap justify-center gap-3 max-w-5xl">
        {rolls.map(e => {
          const p = e.playerId ? state.players[e.playerId] : null;
          const roll = e.description.match(/rolled (\d+)/)?.[1];
          return (
            <span key={e.id} className="flex items-center gap-2 px-3 py-1.5 rounded-full text-lg font-black" style={{ background: '#2d3f7a' }}>
              {p && <Avatar player={p} size={24} />}{roll}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Someone was challenged: a banner at the top until the battle is picked. */
function ChallengeBanner({ state }: { state: GameState }) {
  const step = state.pendingQueue[0];
  if (state.phase !== 'playing' || step?.type !== 'chooseVsBattle') return null;
  const a = state.players[step.attackerId];
  const d = state.players[step.defenderId];
  return (
    <div className="fixed top-6 inset-x-0 z-30 flex justify-center pointer-events-none">
      <div className="cc-card cc-pop flex items-center gap-4 px-8 py-4 text-2xl font-black" style={{ background: '#c94dab', color: 'white', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
        <Avatar player={a} size={48} /> {a.realName} challenges {d.realName}! <Avatar player={d} size={48} />
        <span className="text-lg font-bold opacity-90">{step.stake} coins · {d.realName} picks the battle…</span>
      </div>
    </div>
  );
}

// Everything that touches more than the active player (log lines marked big: attacks, steals,
// Haunted Mirror, Shooting Star, battle results) pops up in the middle of the screen this long.
const BIG_EVENT_MS = 10_000;
// Older than this when the screen first gets to show it (asleep, hidden for long): skipped
const BIG_BACKLOG_MS = 2 * 60_000;

/** Whether this page is on screen (a hidden tab gets its timers slowed down). */
function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible');
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

function BigEventOverlay({ state }: { state: GameState }) {
  // Each popup gets its full time from when the screen can show it, one after another,
  // so none is missed when an update comes late or the screen was in a background tab
  const [openedAt] = useState(() => serverNow());
  const [done, setDone] = useState<string[]>([]);
  const visible = usePageVisible();
  const now = useNow(true, 1000);
  const e = state.log
    .filter(l => l.big && !done.includes(l.id) && l.timestamp > openedAt - 3000 && now - l.timestamp < BIG_BACKLOG_MS)
    .at(-1) ?? null; // the oldest one still to show (the log is newest first)
  const played = useRef<string | null>(null);
  useEffect(() => {
    if (!e || !visible) return;
    if (played.current !== e.id) { played.current = e.id; playBigEvent(); } // once per popup
    const t = setTimeout(() => setDone(d => [...d, e.id].slice(-100)), BIG_EVENT_MS);
    return () => clearTimeout(t);
  }, [e?.id, visible]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e || !visible) return null;
  const p = e.playerId ? state.players[e.playerId] : null;
  const [title, ...rest] = e.description.split(': ');
  return (
    <div className="fixed inset-0 z-[45] flex items-center justify-center p-10 pointer-events-none" style={{ background: 'rgba(10,16,32,0.6)' }}>
      <div key={e.id} className="cc-card cc-pop flex items-center gap-8 px-14 py-10 max-w-5xl" style={{ background: '#2d3f7a', outline: '4px solid #c94dab' }}>
        {p && <Avatar player={p} size={110} />}
        <div>
          <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#f0a3dd' }}>{rest.length ? title : 'Attack!'}</div>
          <div className="text-5xl font-black leading-tight mt-2">{rest.length ? rest.join(': ') : e.description}</div>
        </div>
      </div>
    </div>
  );
}

// After a minigame payout the screen shows who got what for this long (then the banner keeps it)
const RESULT_MS = 15000;

function MinigameResultRows({ state, big }: { state: GameState; big?: boolean }) {
  const r = state.minigameResult;
  if (!r) return null;
  return (
    <div className={`grid ${big ? 'grid-cols-2 gap-x-10 gap-y-2' : 'grid-cols-5 gap-2'}`}>
      {r.rows.map((row, i) => {
        const p = state.players[row.playerId];
        if (!p) return null;
        return (
          <div key={row.playerId} className={`cc-pop flex items-center gap-3 rounded-xl ${big ? 'px-4 py-2 text-2xl' : 'px-2 py-1.5 text-sm'} font-black`}
            style={{ background: '#1b2745', animationDelay: `${i * 0.08}s`, animationFillMode: 'both' }}>
            <Avatar player={p} size={big ? 44 : 24} />
            <div className="min-w-0 flex-1">
              <div className="truncate">{p.realName}</div>
              <div className={`${big ? 'text-base' : 'text-[0.7rem]'} font-bold text-white/55 truncate`}>{row.place}</div>
            </div>
            <span style={{ color: '#7fd37f' }}>+{row.coins} 🪙</span>
          </div>
        );
      })}
    </div>
  );
}

function MinigameResultOverlay({ state }: { state: GameState }) {
  const now = useNow(!!state.minigameResult, 500);
  const r = state.minigameResult;
  if (!r || state.phase !== 'minigame' || now - r.at > RESULT_MS || now < r.at - 3000) return null;
  const game = getMinigame(r.gameId);
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 p-12" style={{ background: 'rgba(10,16,32,0.94)' }}>
      <div className="text-xl font-black uppercase tracking-widest" style={{ color: '#d4a93e' }}>Minigame results</div>
      <div className="text-6xl font-black">🎉 {game?.name}</div>
      <div className="w-full max-w-5xl"><MinigameResultRows state={state} big /></div>
    </div>
  );
}

/**
 * When the leaderboard order changes, cards slide to their new place instead
 * of jumping (measure before and after, then animate the difference).
 */
function useSlidingCards(layout: string, paused: boolean) {
  const last = useRef(new Map<string, DOMRect>());
  const lastLayout = useRef(layout);
  useLayoutEffect(() => {
    // A different layout (hidden cards → ranking) fades instead, and while the
    // cards rise in they move by themselves: measure afresh afterwards
    if (lastLayout.current !== layout || paused) {
      lastLayout.current = layout;
      last.current = new Map();
      return;
    }
    const els = document.querySelectorAll<HTMLElement>('[data-player]');
    const next = new Map<string, DOMRect>();
    els.forEach(el => {
      const id = el.dataset.player!;
      const prev = last.current.get(id);
      // Mid-slide the card is drawn off its place: keep where it is heading
      if (prev && el.getAnimations().some(an => an.id === 'slide' && an.playState === 'running')) {
        next.set(id, prev);
        return;
      }
      const r = el.getBoundingClientRect();
      next.set(id, r);
      if (!prev) return;
      // Measured in screen pixels; the slide runs inside the zoomed layout (DisplayFrame)
      const z = displayZoom();
      const dx = (prev.left - r.left) / z, dy = (prev.top - r.top) / z;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { id: 'slide', duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    });
    last.current = next;
  });
}

function Overview({ state }: { state: GameState }) {
  // Bonus Star reveal on the leaderboard: until the Star lands, the winners'
  // count (and order) stays as it was
  const reveal = useReveal(state);
  const fly = BONUS_REVEAL_STYLE === 'fly';
  const glowing = fly && reveal.glowing && reveal.award ? reveal.award.winners : [];
  const ranked = finalRanking(state);
  const finished = state.phase === 'finished';

  // The winner reveal: each card's numbers come back, last place first, then
  // the board sorts and the winner is crowned
  const count = ranked.length;
  const final = usePlayback(state.winnerRevealedAt ? `${state.gameId ?? ''}:winner:${state.winnerRevealedAt}` : null, state.winnerRevealedAt, finalRevealMs(count));
  const ft = final.status === 'done' ? Infinity : final.status === 'playing' ? final.elapsed : -1;
  const sortAt = FINAL_INTRO_MS + count * FINAL_CARD_MS + FINAL_SORT_PAUSE_MS;
  const lastFirst = [...ranked].reverse();
  const statsShown = (id: string) => ft >= FINAL_INTRO_MS + lastFirst.findIndex(p => p.id === id) * FINAL_CARD_MS;
  const crownAt = sortAt + FINAL_SORT_MS;
  const secret = finished && ft < sortAt;   // numbers hidden, cards in turn order
  // the hidden cards fade out just before the ranking rises in
  const secretOpacity = ft < sortAt - FINAL_FADE_MS ? 1 : Math.max(0, (sortAt - ft) / FINAL_FADE_MS);
  const rising = final.status === 'playing' && ft >= sortAt && ft < crownAt + 1000;
  const crowned = finished && ft >= crownAt ? finalWinners(state).map(p => p.id) : [];
  const finalStage: 'none' | 'suspense' | 'crowned' = !state.winnerRevealedAt ? 'none' : ft >= crownAt ? 'crowned' : 'suspense';
  // Sounds: a small chime as each bonus Star lands (if anyone won it), a fanfare as the crown drops
  useCue(fly && reveal.glowing && (reveal.award?.winners.length ?? 0) > 0, playBonusLand);
  useCue(finalStage === 'crowned', playWinner);
  useSlidingCards(secret ? 'secret' : 'ranking', rising);
  // Ranked cards rise in one after another, last place first (the winner last)
  const riseStyle = (rank: number): React.CSSProperties | undefined => rising
    ? { animation: `rise-in 0.8s cubic-bezier(0.22,1,0.36,1) ${(ranked.length - rank) * (FINAL_SORT_MS - 850) / Math.max(1, ranked.length - 1)}ms both` }
    : undefined;
  // Turn order, then anyone who went home mid-game (they still get a card in the final reveal)
  const turnOrder = [...state.turnOrder.map(id => state.players[id]), ...Object.values(state.players).filter(p => p.left)].filter(Boolean);
  // The bonus Stars each player has won (the one still flying not yet)
  const badgesOf = (id: string) => (state.bonusAwards ?? [])
    .filter(a => a.winners.includes(id) && !(fly && reveal.flying && a === reveal.award))
    .map(a => BONUS_STARS.find(b => b.id === a.id)!.name);
  const top3 = ranked.slice(0, 3);
  const rest = ranked.slice(3);

  const currentPlayerId = state.turnOrder[state.turnIndex];
  const currentPlayer = currentPlayerId ? state.players[currentPlayerId] : null;
  // The next two players, never the one rolling (with only one or two players left, fewer names)
  const nextIds = [1, 2].slice(0, Math.max(0, state.turnOrder.length - 1))
    .map(i => state.turnOrder[(state.turnIndex + i) % state.turnOrder.length]).filter(Boolean);

  // While a bonus Star is on its way, its log line would give the winner away
  // …and the winner's until the crown drops
  const recentLog = state.log
    .filter(e => !(fly && reveal.flying && e.bonusStar) && !(e.winner && finalStage !== 'crowned'))
    .slice(0, 14); // newest first (the card shows as many as fit)
  // Lines in a row about the same player share one block (newest block on top, its lines in order)
  const recentGroups = groupLog(recentLog);
  // Big cards while playing; the minigame banner and the end of the game keep the compact ones
  const big = state.phase === 'playing';

  return (
    <div className="h-full flex flex-col p-6" style={{ background: '#1b2745' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-black" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {Array.from({ length: CONFIG.rounds }).map((_, i) => (
              <Dot key={i} active={i < state.round} />
            ))}
          </div>
          <span className="font-bold text-white/70">Round {state.round} of {CONFIG.rounds}</span>
        </div>
      </div>

      <div className="flex gap-6 flex-1 min-h-0">
        {/* Main board (two thirds of the width while playing; the log gets the last third) */}
        <div className="flex-1 min-w-0">
          {/* Minigame banner (between rounds) */}
          {state.phase === 'minigame' && (() => {
            const game = getMinigame(state.minigameId);
            const letters = game ? MINIGAME_LETTERS[game.id] : undefined;
            return (
              <div className="cc-card cc-pop mb-4 px-8 py-6"
                style={{ background: '#2d3f7a', outline: '3px solid #d4a93e' }}>
                {/* Title on top, the description gets the full width below */}
                <div className="flex items-center gap-5">
                  <span className="text-[2.7rem] shrink-0">🎉</span>
                  <div className="min-w-0">
                    <div className="text-[0.79rem] font-black uppercase tracking-wide" style={{ color: '#d4a93e' }}>
                      Minigame · round {state.round}{game && <span className="text-white/50"> · {game.format}</span>}
                    </div>
                    <div className="text-[1.71rem] font-black leading-tight">{game ? game.name : 'Drawing the minigame…'}</div>
                  </div>
                </div>
                {game?.howItWorks && (
                  <div className="mt-4 pt-4 text-[1.08rem] font-semibold text-white/85 leading-snug"
                    style={{ borderTop: '2px solid rgba(255,255,255,0.12)' }}>
                    {game.howItWorks}
                  </div>
                )}
                {game && state.minigameTeams && (
                  <div className="mt-4 pt-4 grid gap-3" style={{ borderTop: '2px solid rgba(255,255,255,0.12)', gridTemplateColumns: `repeat(${Math.min(state.minigameTeams.length, 5)}, minmax(0, 1fr))` }}>
                    {state.minigameTeams.map((team, i) => (
                      <div key={team.join()} className="cc-pop rounded-xl px-3 py-2" style={{ background: '#1b2745' }}>
                        <div className="text-[0.675rem] font-black uppercase tracking-wide mb-1" style={{ color: '#d4a93e' }}>{teamName(game.id, i)}</div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {team.map(id => state.players[id] && (
                            <div key={id} className="flex items-center gap-1.5 font-bold whitespace-nowrap">
                              <Avatar player={state.players[id]} size={24} />{state.players[id].realName}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {state.minigameResult && (
                  <div className="mt-4 pt-4" style={{ borderTop: '2px solid rgba(255,255,255,0.12)' }}>
                    <div className="text-[0.675rem] font-black uppercase tracking-wide mb-2" style={{ color: '#d4a93e' }}>Paid out</div>
                    <MinigameResultRows state={state} />
                  </div>
                )}
                {letters && (
                  <div className="mt-4 pt-4 flex items-center gap-6" style={{ borderTop: '2px solid rgba(255,255,255,0.12)' }}>
                    <div className="flex flex-wrap gap-2 flex-1 min-w-0">
                      {letters.categories.map(c => (
                        <span key={c} className="px-3 py-1 rounded-full text-[1.01rem] font-black" style={{ background: '#1b2745' }}>{c}</span>
                      ))}
                    </div>
                    <div className="flex gap-3 shrink-0">
                      {Array.from({ length: letters.rounds }, (_, i) => {
                        const l = state.minigameLetters?.[i];
                        const latest = l && i === (state.minigameLetters?.length ?? 0) - 1;
                        return (
                          <div key={i} className="text-center">
                            <div className="text-[0.675rem] font-black uppercase text-white/50">Round {i + 1}</div>
                            <div key={l ?? 'none'} className={`${l ? 'cc-pop' : ''} w-20 h-20 rounded-2xl flex items-center justify-center text-6xl font-black`}
                              style={{ background: latest ? '#d4a93e' : '#1b2745', color: latest ? '#1b2745' : l ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.2)' }}>
                              {l ?? '?'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {finished && <FinishedBanner state={state} pending={fly && reveal.flying} finalStage={finalStage} />}

          {secret ? (
            <div className="grid grid-cols-5 gap-3"
              style={{ opacity: secretOpacity, transform: `scale(${0.97 + 0.03 * secretOpacity})`, transformOrigin: 'top center' }}>
              {turnOrder.map(p => (
                <SecretCard key={p.id} player={p} badges={badgesOf(p.id)} glow={glowing.includes(p.id)} showStats={statsShown(p.id)} />
              ))}
            </div>
          ) : (
            <>
              {/* Top 3 */}
              {top3.length > 0 && (
                // the final ranking leaves room above for the winner's gold ring
                <div className={`grid grid-cols-3 ${finished ? 'mt-8 mb-10 gap-10' : 'mb-4 gap-4'}`}>
                  {top3.map((p, i) => (
                    <div key={p.id} className="h-full" style={riseStyle(i + 1)}>
                      <FeaturedCard player={p} rank={i + 1} glow={glowing.includes(p.id)} hideItems={finished} current={state.phase === 'playing' && p.id === currentPlayerId} big={big}
                        crowned={crowned.includes(p.id)} badges={finished ? badgesOf(p.id) : undefined} />
                    </div>
                  ))}
                </div>
              )}
              {/* Rest */}
              <div className={`grid ${big ? 'grid-cols-2 gap-3' : 'grid-cols-3 gap-2'}`}>
                {rest.map((p, i) => (
                  <div key={p.id} style={riseStyle(i + 4)}>
                    <PlayerRow player={p} rank={i + 4} glow={glowing.includes(p.id)} crowned={crowned.includes(p.id)} hideItems={finished} current={state.phase === 'playing' && p.id === currentPlayerId} big={big} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Right sidebar (not at the end: the bonus Stars and the winner get the full width) */}
        {/* A third of the width while playing; narrow during the minigame, so its banner keeps room */}
        {!finished && <div className="shrink-0 flex flex-col gap-4 min-h-0" style={{ width: big ? 'calc((100% - 1.5rem) / 3)' : '16rem', paddingBottom: '3rem' /* ends above the sound button */ }}>
          {/* Star and whose turn: side by side while playing (more room for the log), stacked in the narrow sidebar */}
          <div className={big ? 'flex gap-3' : 'flex flex-col gap-4'}>
          {state.phase !== 'finished' && <div className={`cc-card ${big ? 'px-4 py-3 shrink-0' : 'p-4'}`} style={{ background: '#2d3f7a' }}>
            <div className="flex items-center gap-3 h-full">
              <span className={big ? 'text-3xl' : 'text-4xl'}>⭐</span>
              <div>
                <div className="font-black text-xl leading-tight whitespace-nowrap">{big ? `Spot ${state.starSpot}` : `Star at spot ${state.starSpot}`}</div>
                <div className="text-base font-bold whitespace-nowrap" style={{ color: '#d4a93e' }}>🪙 {CONFIG.starPrice} coins</div>
              </div>
            </div>
          </div>}

          {/* Whose turn */}
          {currentPlayer && state.phase === 'playing' && (
            <div className={`cc-card ${big ? 'px-4 py-3 flex-1 min-w-0' : 'p-4'}`}>
              <div className="flex items-center gap-3 h-full">
                <Avatar player={currentPlayer} size={big ? 44 : 48} />
                <div className="min-w-0">
                  <div className="font-black text-xl leading-tight truncate">{currentPlayer.realName} is rolling</div>
                  {nextIds.length > 0 && (
                    <div className="text-sm text-white/50 font-bold mt-0.5 truncate">
                      {nextIds.map(id => `→ ${state.players[id]?.realName ?? ''}`).join(' ')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          </div>

          {/* Log */}
          {recentLog.length > 0 && (
            // Fills the rest of the column, one card per player in a row (like the phones'
            // Game history); the oldest cards fade out at the bottom
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="font-black text-sm mb-3 text-white/60 uppercase tracking-wide">Just happened</div>
              <div className="flex flex-col gap-3 flex-1 min-h-0 overflow-hidden" style={{ maskImage: 'linear-gradient(to bottom, black 85%, transparent)' }}>
                {recentGroups.map(g => {
                  const p = g.playerId ? state.players[g.playerId] : null;
                  return (
                    <div key={g.entries[0].id} className="cc-card px-4 py-3 shrink-0">
                      <div className="flex items-center gap-2 mb-1">
                        {p ? <Avatar player={p} size={28} /> : <span className="text-lg leading-none">📣</span>}
                        <span className="text-sm font-black uppercase tracking-wide" style={{ color: '#d4a93e' }}>{p ? p.realName : 'Game'}</span>
                      </div>
                      {g.entries.slice().reverse().map(e => (
                        <div key={e.id} className="flex items-start justify-between gap-3 py-0.5">
                          <span className="text-base font-semibold text-white/85 leading-snug">{p ? groupedText(e) : e.description}</span>
                          {e.coinDelta !== undefined && e.coinDelta !== 0 && (
                            <span className="text-base font-black shrink-0" style={{ color: e.coinDelta > 0 ? '#4ca85c' : '#e05252' }}>
                              {e.coinDelta > 0 ? '+' : ''}{e.coinDelta}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>}
      </div>
      {fly && <StarFlyer state={state} reveal={reveal} />}
    </div>
  );
}

// The TV re-checks the server more often than phones, so a missed live update
// (a Bowser timer, a reveal) shows within a few seconds at worst.
const TV_RESYNC_MS = 4000;

export default function OverviewPage() {
  const { state, loading } = useGameState(TV_RESYNC_MS);

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#1b2745' }}>
        <div className="text-white/40 font-bold text-xl">Loading…</div>
      </div>
    );
  }

  if (state.phase === 'lobby') return <DisplayFrame><LobbyDisplay state={state} /><SoundCues state={state} /></DisplayFrame>;

  return (
    <DisplayFrame>
      <Overview state={state} />
      <QuizOverlay state={state} />
      <DeathrollOverlay state={state} />
      <ChallengeBanner state={state} />
      <MinigameResultOverlay state={state} />
      <BigEventOverlay state={state} />

      <AnnouncementOverlay state={state} />
      <BowserWheelOverlay state={state} />
      <StarMovedOverlay state={state} />
      <SoundCues state={state} />
      {state.phase === 'finished' && BONUS_REVEAL_STYLE === 'race' && <BonusRace state={state} />}
    </DisplayFrame>
  );
}
