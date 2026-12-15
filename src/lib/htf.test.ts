import { describe, expect, it } from 'vitest';
import type { HtfFile, Series } from '../types';
import { htfBars, htfKey, htfStart, nyOffset } from './indicators';

const day = (iso: string) => Date.parse(iso + 'T12:00:00Z') / 86400e3;
const min = (iso: string) => Date.parse(iso) / 60e3;
const ANCHOR = 18 * 60;

describe('New York anchoring', () => {
  it('switches daylight time on the 2nd Sunday of March and the 1st Sunday of November', () => {
    expect(nyOffset(day('2026-03-07'))).toBe(-300); expect(nyOffset(day('2026-03-08'))).toBe(-240);
    expect(nyOffset(day('2026-10-31'))).toBe(-240); expect(nyOffset(day('2026-11-01'))).toBe(-300);
    expect(nyOffset(day('2023-03-12'))).toBe(-240); expect(nyOffset(day('2023-03-11'))).toBe(-300);
  });
  it('4h candles start at 18:00, 22:00, 02:00, 06:00, 10:00 and 14:00 New York time', () => {
    // 2026-11-10 is EST (UTC-5): 10:00 ET = 15:00 UTC
    const g = htfKey(min('2026-11-10T15:59:00Z'), 240, ANCHOR);
    expect(htfStart(g, 240, ANCHOR)).toBe(min('2026-11-10T15:00:00Z') * 60);
    expect(htfKey(min('2026-11-10T14:59:00Z'), 240, ANCHOR)).toBe(g - 1);
    // in summer (EDT, UTC-4) 10:00 ET = 14:00 UTC
    const s = htfKey(min('2026-07-15T14:00:00Z'), 240, ANCHOR);
    expect(htfStart(s, 240, ANCHOR)).toBe(min('2026-07-15T14:00:00Z') * 60);
  });
  it('the daily candle runs from 18:00 to 18:00 New York time', () => {
    const g = htfKey(min('2026-11-10T22:59:00Z'), 1440, ANCHOR); // 17:59 ET Tuesday
    expect(htfStart(g, 1440, ANCHOR)).toBe(min('2026-11-09T23:00:00Z') * 60); // 18:00 ET Monday
    expect(htfKey(min('2026-11-10T23:00:00Z'), 1440, ANCHOR)).toBe(g + 1);
  });
});

describe('htfBars', () => {
  // stored 4h candles for 06:00 and 10:00 ET on Nov 10 (EST); 5-minute bars from 10:30 ET to 14:20 ET
  const g10 = htfKey(min('2026-11-10T15:00:00Z'), 240, ANCHOR);
  const F: HtfFile = { tf: 240, anchor: ANCHOR, g: [g10 - 1, g10, g10 + 1], o: [1, 2, 3], h: [10, 20, 30], l: [0, 1, 2], c: [5, 6, 7] };
  const S: Series = { base: 5, t: [], o: [], h: [], l: [], c: [] };
  for (let m = min('2026-11-10T15:30:00Z'); m < min('2026-11-10T19:25:00Z'); m += 5) { S.t.push(m / 5); S.o.push(100); S.h.push(101 + (m % 7)); S.l.push(99); S.c.push(m); }
  it('uses stored candles before the 5-minute window, then builds the rest, with the last one still forming', () => {
    const cursor = min('2026-11-10T19:12:00Z') * 60; // 14:12 ET: the 14:00 candle has two complete 5-minute bars
    const B = htfBars(F, S, cursor);
    // 06:00 and 10:00 from the file (the 5-minute window starts mid-candle at 10:30), 14:00 from the 5-minute bars
    expect(B.t).toEqual([htfStart(g10 - 1, 240, ANCHOR), htfStart(g10, 240, ANCHOR), htfStart(g10 + 1, 240, ANCHOR)]);
    expect(B.c.slice(0, 2)).toEqual([5, 6]);
    expect(B.o[2]).toBe(100);
    expect(B.c[2]).toBe(min('2026-11-10T19:05:00Z')); // the 14:05 bar is the last one complete by 14:12
  });
  it('shows nothing of a candle whose first 5-minute bar is not complete yet', () => {
    expect(htfBars(F, S, min('2026-11-10T19:03:00Z') * 60).t.length).toBe(2);
  });
});
