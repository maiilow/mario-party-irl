import { describe, it, expect } from 'vitest';
import { wheelClickTimes } from '../sound';

describe('Bowser wheel clicks', () => {
  const edges = [0, 90, 200, 300];
  const easing: [number, number, number, number] = [0.12, 0.8, 0.2, 1];

  it('one click per slice edge passing the pointer, in order, within the spin', () => {
    const final = 360 * 6 + 45; // six turns and a bit
    const times = wheelClickTimes(final, 6000, edges, easing);
    // 6 full turns pass each of the 4 edges 6 times (24); the extra 45° may add the one edge it crosses
    expect(times.length).toBeGreaterThanOrEqual(24);
    expect(times.length).toBeLessThanOrEqual(25);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times[times.length - 1]).toBeLessThanOrEqual(6);
  });

  it('slows down: the gaps between clicks grow towards the end', () => {
    const times = wheelClickTimes(360 * 6, 6000, edges, easing);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    expect(gaps[gaps.length - 1]).toBeGreaterThan(gaps[0] * 5);
  });
});
