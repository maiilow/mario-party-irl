'use client';
// The TV (`/display`) before the game starts: who has joined so far, and where
// to join (a QR code that signs the phone in, and the address). Nothing to tap here; guests join on
// their phones at `/`. Sized to fit one screen without scrolling.
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { GUESTS } from '@/lib/game.config';
import { Avatar, PlayerAvatar } from '../PlayerAvatar';
import type { GameState } from '@/lib/game.types';

export default function LobbyDisplay({ state }: { state: GameState }) {
  // Where guests join: this site's own address, without /display.
  const [site, setSite] = useState<{ host: string; url: string } | null>(null);
  // The QR code carries the party password (?key=…), so scanning it signs the phone in.
  useEffect(() => {
    const plain = { host: window.location.host, url: `${window.location.origin}/` };
    setSite(plain);
    fetch('/api/party-key', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then((d: { key?: string | null } | null) => {
        if (d?.key) setSite({ ...plain, url: `${plain.url}?key=${encodeURIComponent(d.key)}` });
      })
      .catch(() => {});
  }, []);

  const players = Object.values(state.players);
  const byName = new Map(players.map(p => [p.realName, p]));
  const joined = players.length;
  const everyone = joined >= GUESTS.length;

  return (
    <div className="h-screen overflow-hidden flex flex-col px-12 py-8" style={{ background: '#1b2745' }}>
      <div className="flex items-center justify-between gap-6">
        <h1 className="text-5xl font-black whitespace-nowrap" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
        <span className="px-6 py-2 rounded-full font-black text-2xl shrink-0" style={{ background: '#0f1830', color: 'white' }}>
          {joined} of {GUESTS.length} joined
        </span>
      </div>
      <p className="text-lg font-bold text-white/60 mt-2">
        {everyone ? 'Everyone is in. The game starts soon!'
          : <>Join on your phone: scan the code or open <span className="text-white">{site?.host}</span></>}
      </p>

      {/* Cards in the middle; the QR code centred in the space to their right. */}
      <div className="flex-1 min-h-0 flex items-center">
        <div className="flex-1 min-w-0" />
        <div className="grid grid-cols-5 gap-4 shrink-0">
          {GUESTS.map(g => {
            const p = byName.get(g);
            return (
              <div key={g}
                className={`cc-card w-[min(10rem,12vw)] flex flex-col items-center gap-1.5 py-4 px-2 ${p ? 'cc-pop' : ''}`}
                style={{ background: p ? '#223060' : '#18223f', color: 'white' }}>
                <div style={{ opacity: p ? 1 : 0.3 }}>
                  {p
                    ? <PlayerAvatar player={p} size={76} ring={3} />
                    : <Avatar realName={g} character={g} color="#5b6684" size={76} ring={3} />}
                </div>
                <div className="font-black text-xl leading-tight truncate max-w-full" style={{ opacity: p ? 1 : 0.35 }}>{g}</div>
                <div className="text-sm font-bold truncate max-w-full" style={{ opacity: p ? 0.7 : 0.3 }}>
                  {p ? p.character : 'not joined yet'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="@container flex-1 min-w-[230px] flex justify-center">
        {!everyone && site && (
          <div className="cc-card flex flex-col items-center gap-2 p-3" style={{
            background: '#fbf1dc', color: '#1b2745',
            // Half its own width to the right of centre, but never closer than 16 px to the screen's edge.
            transform: 'translateX(min(50%, max(0px, calc((100cqw - 100%) / 2 - 16px))))',
          }}>
            <div className="font-black text-base">Scan to join</div>
            <div className="bg-white p-2 rounded-lg">
              <QRCodeSVG value={site.url} size={150} level="M" />
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
