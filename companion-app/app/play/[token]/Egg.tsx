'use client';
// A spotted egg for Yoshi's Egg, in three stages:
//   idle     – bobs gently, waiting for a tap
//   cracking – wobbles while a crack runs across it
//   open     – the top flies off and the prize pops out
import { useId } from 'react';

export type EggStage = 'idle' | 'cracking' | 'open';

const EGG = 'M50 6 C76 6 92 48 92 76 C92 101 73 116 50 116 C27 116 8 101 8 76 C8 48 24 6 50 6 Z';
const CRACK = '8,66 20,58 31,68 42,57 53,68 64,57 75,67 86,58 92,63';
const TOP_CLIP = `0,0 100,0 100,63 ${CRACK.split(' ').reverse().join(' ')} 0,66`;
const BOTTOM_CLIP = `0,66 ${CRACK} 100,63 100,120 0,120`;
const SPOTS = [[35, 34, 7], [64, 27, 6], [71, 52, 8], [27, 80, 9], [56, 94, 8], [80, 86, 6], [45, 64, 5]];

function EggShape({ clip, crack }: { clip?: string; crack?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full overflow-visible">
      {clip && <defs><clipPath id={id}><polygon points={clip} /></clipPath></defs>}
      <g clipPath={clip ? `url(#${id})` : undefined}>
        <path d={EGG} fill="#fbf8ef" stroke="#d9d0b8" strokeWidth="2" />
        {SPOTS.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill="#5cbc6b" />)}
        <ellipse cx="34" cy="22" rx="6" ry="10" fill="#ffffff" opacity="0.7" transform="rotate(-25 34 22)" />
        {clip && <polyline points={CRACK} fill="none" stroke="#b9ad8e" strokeWidth="2.5" strokeLinejoin="round" />}
      </g>
      {crack && (
        <polyline points={CRACK} fill="none" stroke="#6b5a35" strokeWidth="3" strokeLinejoin="round"
          strokeLinecap="round" className="cc-egg-crack" />
      )}
    </svg>
  );
}

export default function Egg({ stage, prize, size = 160 }: {
  stage: EggStage; prize?: React.ReactNode; size?: number;
}) {
  const box = { width: size, height: size * 1.2 };
  if (stage !== 'open') {
    return (
      <div className="relative mx-auto" style={box}>
        <div className={`absolute inset-0 ${stage === 'idle' ? 'cc-egg-bob' : 'cc-egg-wobble'}`}>
          <EggShape crack={stage === 'cracking'} />
        </div>
      </div>
    );
  }
  return (
    <div className="relative mx-auto" style={box}>
      <div className="absolute inset-0 cc-egg-top"><EggShape clip={TOP_CLIP} /></div>
      <div className="absolute inset-x-0 flex justify-center cc-egg-prize"
        style={{ top: size * 0.3, fontSize: size * 0.4, lineHeight: 1 }}>
        {prize}
      </div>
      <div className="absolute inset-0"><EggShape clip={BOTTOM_CLIP} /></div>
    </div>
  );
}
