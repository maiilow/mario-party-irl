'use client';
// The Board tab: the printed board, the player's position and the Star. Used on
// the player page and on the numpad page (so a player can count while entering).
import { useState } from 'react';
import { getStarSpot, positionName } from '@/lib/board';
import type { Player } from '@/lib/game.types';

// ── Board tab ─────────────────────────────────────────────────────────────────
// The printed board (public/board.jpg, from design/board.png). Landscape, so on
// a phone it can be zoomed: the image gets wider and the box scrolls both ways.
const ZOOMS = [1, 2] as const;

export default function BoardTab({ player, starSpot }: { player: Player; starSpot: number }) {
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

