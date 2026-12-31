'use client';
// The public screen (`/display`): fits its layout to the window, and offers full screen.
//
// The screens were laid out for a 1280 × 720 view. A computer screen at 1920 × 1080
// shows the same layout zoomed to 1.5×, so everything (photos, text, the QR code, the
// Bowser wheel) grows together and still fits the screen. Any other window size is
// fitted the same way, by whichever of its width or height runs out first.
//
// While full screen (the button, or the browser's own full screen filling the whole
// screen) it holds a screen wake lock, so the computer doesn't dim, lock or start its
// screensaver during the party. Needs https (the live site; on the LAN over http the
// browser refuses it and nothing happens).
import { useEffect, useState } from 'react';

const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 720;

// The zoom in use, for code that measures the screen (getBoundingClientRect gives
// screen pixels, while positions set inside the zoomed layout are multiplied by it).
let currentZoom = 1;
export function displayZoom(): number {
  return currentZoom;
}

/** Full screen: the page asked for it, or the browser window covers the whole screen (F11, ⌃⌘F). */
function isFullScreen(): boolean {
  return !!document.fullscreenElement
    || (window.innerWidth >= window.screen.width && window.innerHeight >= window.screen.height);
}

/** Keeps the screen awake while `on`; asks again when the tab comes back (the browser drops the lock when it is hidden). */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      navigator.wakeLock.request('screen')
        .then(l => { if (stopped) l.release().catch(() => {}); else lock = l; })
        .catch(() => {}); // refused (http, battery saver…): the screen may still lock
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

function fitZoom(): number {
  return Math.max(0.5, Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT));
}

export default function DisplayFrame({ children }: { children: React.ReactNode }) {
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [covers, setCovers] = useState(false);
  useWakeLock(covers);

  useEffect(() => {
    const fit = () => { currentZoom = fitZoom(); setZoom(currentZoom); setCovers(isFullScreen()); };
    const onFull = () => { setFull(!!document.fullscreenElement); setCovers(isFullScreen()); };
    fit();
    onFull();
    window.addEventListener('resize', fit);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      currentZoom = 1;
      window.removeEventListener('resize', fit);
      document.removeEventListener('fullscreenchange', onFull);
    };
  }, []);

  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  return (
    <>
      {/* The layout is drawn in a 1280 × 720-style box, zoomed to fill the window. */}
      <div style={{
        zoom,
        width: `${100 / zoom}vw`,
        height: `${100 / zoom}vh`,
        overflow: 'hidden',
      }}>
        {children}
      </div>
      {/* Hidden while full screen (Esc leaves it), so the screen shows only the game. */}
      {!full && (
        <button onClick={toggleFull}
          className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 rounded-full px-4 py-2 text-sm font-black"
          style={{ background: '#0f1830', color: 'rgba(255,255,255,0.85)', boxShadow: '0 0 0 1px rgba(255,255,255,0.15)' }}>
          <span aria-hidden>⛶</span> Full screen
        </button>
      )}
    </>
  );
}
