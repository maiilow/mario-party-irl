'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSpace, SPACE_LABEL, SPACE_COLOR, spaceDesc } from '@/lib/board-utils';
import { newActionId } from '@/lib/actionId';
import { starNodeId, starSpotOf } from '@/lib/board-utils';
import { rememberState, useGameState } from '@/lib/useGameState';
import { CONFIG, ITEMS } from '@/lib/game.config';
import { positionName, stepsBetween } from '@/lib/board-utils';
import type { ItemId } from '@/lib/game.types';
import { ITEM_ICON } from '@/lib/itemDisplay';
import BoardTab from '../BoardTab';

// Items that let a player move further than the die this turn.
const MOVE_ITEMS: Array<{ id: ItemId; extra: number; label: string }> = [
  { id: 'mushroom', extra: CONFIG.mushRoll, label: `+${CONFIG.mushRoll}` },
  { id: 'goldenMushroom', extra: CONFIG.goldenRoll, label: '2 throws' },
];

/** Tabs at the bottom, like the player page: Me (leave), the numpad, the board. */
type View = 'enter' | 'board';
function Tabs({ view, onMe, onView }: { view: View; onMe: () => void; onView: (v: View) => void }) {
  const tabs: Array<[View | 'me', string, string]> = [['me', '🏠', 'Me'], ['enter', '🔢', 'Enter space'], ['board', '🗺️', 'Board']];
  return (
    <nav className="shrink-0 flex"
      style={{ background: '#0f1830', borderTop: '1px solid rgba(255,255,255,0.08)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {tabs.map(([key, icon, label]) => {
        const active = view === key;
        return (
          <button key={key} onClick={() => key === 'me' ? onMe() : onView(key)}
            className="flex-1 flex flex-col items-center gap-0.5 pt-2.5 pb-2 relative"
            style={{ color: active ? '#d4a93e' : 'rgba(255,255,255,0.5)' }}>
            <span className="text-xl leading-none">{icon}</span>
            <span className="text-xs font-black">{label}</span>
            {active && <span className="absolute top-0 inset-x-8 h-0.5 rounded-full" style={{ background: '#d4a93e' }} />}
          </button>
        );
      })}
    </nav>
  );
}

function NumKey({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <button
      className="cc-key flex items-center justify-center text-xl font-black h-[min(3.5rem,7dvh)]"
      style={active ? { background: '#d4a93e', color: '#1b2745' } : undefined}
      onClick={onPress}
    >
      {label}
    </button>
  );
}

export default function EnterSpaceView({ token, playerId }: { token: string; playerId: string }) {
  const router = useRouter();
  const { state } = useGameState();
  const [digits, setDigits] = useState('');
  // ⭐ mode: the player landed on a Star spot and types its number (1–4).
  const [star, setStar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // The board tab keeps what you typed: switch, count, switch back.
  const [view, setView] = useState<View>('enter');

  // Next keeps this page alive in the background after you leave it, so clear
  // it on the way out; otherwise the next turn starts with the old number and
  // a "Saving…" button.
  function reset() {
    setDigits('');
    setStar(false);
    setSubmitting(false);
    setError('');
    setView('enter');
  }
  function leave(go: () => void) {
    reset();
    go();
  }
  // Any other way out (swipe back, browser back): React runs this when the page is hidden
  useEffect(() => reset, []);

  const typed = digits ? parseInt(digits, 10) : null;
  const spaceNum = typed === null ? null : star ? starNodeId(typed) : typed;
  const spaceData = spaceNum !== null && (!star || starSpotOf(spaceNum) !== null) ? getSpace(spaceNum) : null;
  const starIsHere = star && typed !== null && state?.starSpot === typed;

  // Move limit: the die goes to 10 (Star spots count as steps), plus any Mushroom used.
  // The server checks this too; here it explains and offers a Mushroom that would cover it.
  const me = state?.players[playerId];
  const maxSteps = CONFIG.maxRoll + (state?.bonusSteps ?? 0);
  const backwards = !!me?.reversed && me.space !== null; // Reverse Mushroom
  const steps = spaceData && me ? stepsBetween(me.space ?? 0, spaceData.id, backwards) : 0;
  const tooFar = !!spaceData && steps > maxSteps;
  const boosts = tooFar && me && steps !== Infinity
    ? MOVE_ITEMS.filter(b => me.items.includes(b.id) && steps <= maxSteps + b.extra)
    : [];

  function press(d: string) {
    setError('');
    setDigits(prev => {
      if (star) return d; // Star spots are 1–4: one digit
      const next = prev + d;
      return next.length > 2 ? prev : next;
    });
  }

  function backspace() {
    if (!digits && star) setStar(false);
    setDigits(prev => prev.slice(0, -1));
    setError('');
  }

  function toggleStar() {
    setStar(s => !s);
    setDigits('');
    setError('');
  }

  async function send(action: Record<string, unknown>): Promise<boolean> {
    const res = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: { id: newActionId(), playerId, ...action }, token }),
    });
    if (res.ok) { rememberState((await res.json()).state); return true; }
    setError((await res.json()).error ?? 'Something went wrong');
    return false;
  }

  // Use a Mushroom / Golden Mushroom for the extra steps, then enter the space.
  async function boostAndConfirm(itemId: ItemId) {
    if (!spaceNum) return;
    setSubmitting(true);
    setError('');
    try {
      if (await send({ type: 'useItem', itemId }) && await send({ type: 'enterSpace', spaceId: spaceNum })) {
        leave(() => router.push(`/play/${token}`));
        return;
      }
    } catch {
      setError('No connection. Try again.');
    }
    setSubmitting(false);
  }

  async function confirm() {
    if (!spaceNum || !spaceData || tooFar) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: { type: 'enterSpace', id: newActionId(), playerId, spaceId: spaceNum },
          token,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong');
        setSubmitting(false);
        return;
      }
      rememberState(data.state); // the player page opens with the new state at once
      leave(() => router.push(`/play/${token}`));
    } catch {
      // Never leave the button stuck on "Saving…"
      setError('No connection. Try again.');
      setSubmitting(false);
    }
  }

  const tabs = <Tabs view={view} onView={setView} onMe={() => leave(() => router.push(`/play/${token}`))} />;

  if (view === 'board') {
    return (
      <div className="h-[100dvh] flex flex-col overflow-hidden" style={{ background: '#1b2745' }}>
        <div className="flex-1 min-h-0 overflow-y-auto pt-5">
          {me && state && <BoardTab player={me} starSpot={state.starSpot} />}
        </div>
        {tabs}
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden" style={{ background: '#1b2745' }}>
      {/* Top — cream preview */}
      {/* Top third: what you typed and what that space does */}
      <div className="shrink-0 flex flex-col px-6 pt-4 pb-3 gap-2 overflow-hidden"
        style={{ height: '33.333dvh', background: '#f5f0e3', color: '#1b2745' }}>
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => leave(() => router.back())}
            className="font-bold text-sm"
            style={{ color: 'rgba(27,39,69,0.5)' }}
          >
            ‹ Back
          </button>
          {/* Where the player stands now, so they can count from there */}
          {me && (
            <span className="px-3 py-1 rounded-full text-sm font-black" style={{ background: 'rgba(27,39,69,0.08)' }}>
              You’re on {me.space === null ? 'Start' : positionName(me.space)}
            </span>
          )}
        </div>
        <div className="font-black text-xl">
          Where did you land?
          {backwards && <span className="text-sm font-black ml-2" style={{ color: '#3f9a50' }}>↩ moving backwards</span>}
        </div>

        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2">
          <div
            className="w-16 h-16 shrink-0 rounded-full flex items-center justify-center text-3xl font-black text-white"
            style={{
              background: spaceData ? SPACE_COLOR[spaceData.type] : '#d4a93e',
              transition: 'background 0.2s ease',
            }}
          >
            {star ? `⭐${digits}` : digits || '—'}
          </div>

          <div className="text-center">
          {tooFar ? (
            <div>
              <div className="text-lg font-black leading-tight">Too far</div>
              <div className="text-sm font-bold" style={{ color: '#c24848' }}>
                {steps === Infinity
                  ? 'You can’t reach that from where you are.'
                  : `That’s ${steps} steps away. You can move at most ${maxSteps}.`}
              </div>
            </div>
          ) : spaceData && star ? (
            <div>
              <div className="text-lg font-black leading-tight">Star spot {digits}</div>
              <div className="text-sm font-semibold" style={{ color: 'rgba(27,39,69,0.5)' }}>
                {starIsHere ? `The Star is here! Buy it for ${CONFIG.starPrice} coins.` : 'No Star here right now.'} Then +{CONFIG.landingCoins} coins.
              </div>
            </div>
          ) : spaceData ? (
            <div>
              <div className="text-lg font-black leading-tight">{SPACE_LABEL[spaceData.type]}</div>
              <div className="text-sm font-semibold" style={{ color: 'rgba(27,39,69,0.5)' }}>
                {spaceDesc(spaceData.type, state?.round ?? 1)}
              </div>
            </div>
          ) : digits ? (
            <div className="text-sm font-bold" style={{ color: '#e05252' }}>
              {star ? `Star spots are 1 to 4` : `Space ${digits} doesn't exist`}
            </div>
          ) : star ? (
            <div className="text-sm font-semibold" style={{ color: 'rgba(27,39,69,0.4)' }}>
              Which Star spot? Tap 1 to 4
            </div>
          ) : (
            <div className="text-sm font-semibold" style={{ color: 'rgba(27,39,69,0.4)' }}>
              Tap a number below
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Bottom — numpad */}
      {/* Bottom two thirds: keys with Confirm right under them, centred */}
      <div className="flex-1 min-h-0 flex flex-col justify-center gap-3 px-6 pt-4"
        style={{ background: '#1b2745', paddingBottom: '1rem' }}>
        <div className="grid grid-cols-3" style={{ gap: 12 }}>
          {['1','2','3','4','5','6','7','8','9'].map(d => (
            <NumKey key={d} label={d} onPress={() => press(d)} />
          ))}
          <NumKey label="⭐" onPress={toggleStar} active={star} />
          <NumKey label="0" onPress={() => press('0')} />
          <NumKey label="⌫" onPress={backspace} />
        </div>

        {error && (
          <p className="text-center text-sm font-bold" style={{ color: '#e05252' }}>{error}</p>
        )}

        {boosts.map(b => (
          <button
            key={b.id}
            onClick={() => boostAndConfirm(b.id)}
            disabled={submitting}
            className="cc-btn shrink-0 py-3.5 text-lg font-black"
          >
            {ITEM_ICON[b.id]} Use {ITEMS[b.id].name} ({b.label}) and confirm
          </button>
        ))}

        <button
          onClick={confirm}
          disabled={!spaceData || tooFar || submitting}
          className="cc-btn shrink-0 py-3.5 text-lg font-black"
        >
          {submitting ? 'Saving…' : 'Confirm'}
        </button>
      </div>
      {tabs}
    </div>
  );
}
