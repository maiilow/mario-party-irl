'use client';
// Seconds left of a countdown that started at `startedAt` (server time, ms).
// null before it has started. Ticks a few times a second.
import { useEffect, useState } from 'react';
import { serverNow } from '@/lib/serverClock';

export function useCountdown(startedAt: number | undefined, seconds: number): number | null {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(timer);
  }, [startedAt]);
  if (!startedAt) return null;
  // Clamped, in case this screen's clock is a little behind the server's
  return Math.min(seconds, Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000)));
}
