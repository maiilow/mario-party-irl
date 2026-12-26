'use client';
// Seconds left of a countdown that started at `startedAt` (server time, ms).
// null before it has started. Ticks a few times a second.
import { useEffect, useState } from 'react';

export function useCountdown(startedAt: number | undefined, seconds: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [startedAt]);
  if (!startedAt) return null;
  return Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000));
}
