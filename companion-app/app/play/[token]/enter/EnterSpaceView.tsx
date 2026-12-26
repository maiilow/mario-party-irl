'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSpace, SPACE_LABEL, SPACE_DESC, SPACE_COLOR } from '@/lib/board-utils';
import { newActionId } from '@/lib/actionId';

function NumKey({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button className="cc-key flex items-center justify-center text-xl font-black h-14" onClick={onPress}>
      {label}
    </button>
  );
}

export default function EnterSpaceView({ token, playerId }: { token: string; playerId: string }) {
  const router = useRouter();
  const [digits, setDigits] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const spaceNum = digits ? parseInt(digits, 10) : null;
  const spaceData = spaceNum !== null ? getSpace(spaceNum) : null;

  function press(d: string) {
    setError('');
    setDigits(prev => {
      const next = prev + d;
      return next.length > 2 ? prev : next;
    });
  }

  function backspace() {
    setDigits(prev => prev.slice(0, -1));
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
    <div className="min-h-[100dvh] flex flex-col" style={{ background: '#1b2745' }}>
      {/* Top — cream preview */}
      <div className="flex-1 flex flex-col px-6 pt-5 pb-4 gap-3" style={{ background: '#f5f0e3', color: '#1b2745' }}>
        <button
          onClick={() => router.back()}
          className="self-start font-bold text-sm"
          style={{ color: 'rgba(27,39,69,0.5)' }}
        >
          ‹ Back
        </button>
        <div className="font-black text-xl">Where did you land?</div>

        <div className="flex flex-col items-center gap-3 py-1">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center text-4xl font-black text-white"
            style={{
              background: spaceData ? SPACE_COLOR[spaceData.type] : '#d4a93e',
              transition: 'background 0.2s ease',
            }}
          >
            {digits || '—'}
          </div>

          {spaceData ? (
            <div className="text-center">
              <div className="text-xl font-black">{SPACE_LABEL[spaceData.type]}</div>
              <div className="text-sm font-semibold mt-1" style={{ color: 'rgba(27,39,69,0.5)' }}>
                {SPACE_DESC[spaceData.type]}
              </div>
            </div>
          ) : digits ? (
            <div className="text-sm font-bold" style={{ color: '#e05252' }}>
              Space {digits} doesn&apos;t exist
            </div>
          ) : (
            <div className="text-sm font-semibold" style={{ color: 'rgba(27,39,69,0.4)' }}>
              Tap a number below
            </div>
          )}
        </div>
      </div>

      {/* Bottom — numpad */}
      <div className="flex flex-col gap-2.5 px-6 pt-4"
        style={{ background: '#1b2745', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <div className="grid grid-cols-3 gap-2.5">
          {['1','2','3','4','5','6','7','8','9'].map(d => (
            <NumKey key={d} label={d} onPress={() => press(d)} />
          ))}
          <div />
          <NumKey label="0" onPress={() => press('0')} />
          <NumKey label="⌫" onPress={backspace} />
        </div>

        {error && (
          <p className="text-center text-sm font-bold" style={{ color: '#e05252' }}>{error}</p>
        )}

        <button
          onClick={confirm}
          disabled={!spaceData || submitting}
          className="cc-btn py-3.5 text-lg font-black mt-1"
        >
          {submitting ? 'Saving…' : 'Confirm'}
        </button>
      </div>
    </div>
  );
}
