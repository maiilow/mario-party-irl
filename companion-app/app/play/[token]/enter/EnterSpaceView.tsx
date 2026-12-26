'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSpace, SPACE_LABEL, SPACE_DESC, SPACE_COLOR } from '@/lib/board-utils';
import { newActionId } from '@/lib/actionId';
import { starNodeId, starSpotOf } from '@/lib/board-utils';
import { useGameState } from '@/lib/useGameState';
import { CONFIG } from '@/lib/game.config';

function NumKey({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <button
      className="cc-key flex items-center justify-center text-xl font-black h-full min-h-11"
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

  const typed = digits ? parseInt(digits, 10) : null;
  const spaceNum = typed === null ? null : star ? starNodeId(typed) : typed;
  const spaceData = spaceNum !== null && (!star || starSpotOf(spaceNum) !== null) ? getSpace(spaceNum) : null;
  const starIsHere = star && typed !== null && state?.starSpot === typed;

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

  async function confirm() {
    if (!spaceNum || !spaceData) return;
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
      router.push(`/play/${token}`);
    } catch {
      // Never leave the button stuck on "Saving…"
      setError('No connection. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden" style={{ background: '#1b2745' }}>
      {/* Top — cream preview */}
      {/* Top third: what you typed and what that space does */}
      <div className="shrink-0 flex flex-col justify-center px-6 py-4 gap-4"
        style={{ height: '33.333dvh', background: '#f5f0e3', color: '#1b2745' }}>
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="font-bold text-sm"
            style={{ color: 'rgba(27,39,69,0.5)' }}
          >
            ‹ Back
          </button>
          <div className="font-black text-xl">Where did you land?</div>
        </div>

        <div className="flex items-center gap-4">
          <div
            className="w-20 h-20 shrink-0 rounded-full flex items-center justify-center text-3xl font-black text-white"
            style={{
              background: spaceData ? SPACE_COLOR[spaceData.type] : '#d4a93e',
              transition: 'background 0.2s ease',
            }}
          >
            {star ? `⭐${digits}` : digits || '—'}
          </div>

          <div className="min-w-0">
          {spaceData && star ? (
            <div>
              <div className="text-xl font-black">Star spot {digits}</div>
              <div className="text-sm font-semibold mt-1" style={{ color: 'rgba(27,39,69,0.5)' }}>
                {starIsHere ? `The Star is here! Buy it for ${CONFIG.starPrice} coins.` : 'No Star here right now.'}
              </div>
            </div>
          ) : spaceData ? (
            <div>
              <div className="text-xl font-black">{SPACE_LABEL[spaceData.type]}</div>
              <div className="text-sm font-semibold mt-1" style={{ color: 'rgba(27,39,69,0.5)' }}>
                {SPACE_DESC[spaceData.type]}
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
      {/* Bottom two thirds: keys fill the space, Confirm at the bottom */}
      <div className="flex-1 min-h-0 flex flex-col gap-3 px-6 pt-4"
        style={{ background: '#1b2745', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <div className="flex-1 min-h-0 grid grid-cols-3 grid-rows-4" style={{ gap: 12 }}>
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

        <button
          onClick={confirm}
          disabled={!spaceData || submitting}
          className="cc-btn shrink-0 py-3.5 text-lg font-black"
        >
          {submitting ? 'Saving…' : 'Confirm'}
        </button>
      </div>
    </div>
  );
}
