import { describe, expect, it } from 'vitest';
import type { Filters, SavedState, TradeIndex } from '../types';
import { cardOk, deckTotals, pickCard, recordCard, streak, type Card } from './flash';

const ALL: Filters = { fTod: 'all', fSetup: 'all', fTk: 'all', fYr: 'all', fSeen: 'unseen' };
const tr = (id: number, extra: Partial<TradeIndex> = {}) => ({ id, t: 0, d: '2026-11-10', hm: '10:00', setup: 'Daytrade', tk: 'SPY', r: 'C', k: 1, exp: '', dte: 0, e: 1, note: '', ci: 'SPX500', mx: 0, mxm: 0, img: '', tod: 'morning', b4: null, bd: null, ...extra }) as TradeIndex;
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('flashcards: picking', () => {
  const trades = [tr(1), tr(2, { tk: 'QQQ' }), tr(3), tr(4)];
  it('prefers trades you have not answered, honours filters and skips cards already in the deck', () => {
    const s: SavedState = { a: { 1: { g: 'C', match: true } } };
    for (let i = 0; i < 20; i++) {
      const c = pickCard(trades, s, { ...ALL, fTk: 'SPY' }, new Set([3]), 0);
      expect(c?.id).toBe(4);
    }
  });
  it('falls back to answered trades once new ones run out, then to null', () => {
    const s: SavedState = { a: { 1: { g: 'C', match: true } } };
    expect(pickCard([tr(1)], s, ALL, new Set(), 0)?.id).toBe(1);
    expect(pickCard([tr(1)], s, ALL, new Set([1]), 0)).toBeNull();
  });
  it('mixes in due pile trades at the mix share, and always when nothing new is left', () => {
    const s: SavedState = { a: { 1: { g: 'P', match: false } }, pile: { 1: { n: 0, ts: 0, due: 5 } } };
    expect(pickCard(trades, s, ALL, new Set(), 10, seq(0.1, 0))?.id).toBe(1); // under 25%: the due one
    expect(pickCard(trades, s, ALL, new Set(), 10, seq(0.9, 0))?.id).not.toBe(1);
    expect(pickCard(trades, s, ALL, new Set(), 1, seq(0.1, 0))?.id).not.toBe(1); // not due yet
    expect(pickCard([tr(1)], s, ALL, new Set(), 10, seq(0.9, 0))?.id).toBe(1);
  });
});

describe('flashcards: recording', () => {
  it('a miss goes on the pile and is saved as a flashcard answer', () => {
    const { saved, card } = recordCard({ a: {}, skips: { 1: 5 } }, tr(1), 'P', 'Daytrade', 100);
    expect(card).toEqual({ id: 1, side: false, size: true, pile: 'added' });
    expect(saved.a[1]).toMatchObject({ g: 'P', match: false, sizeOk: true, fc: true, ts: 100 });
    expect(saved.pile?.[1]).toBeDefined();
    expect(saved.skips?.[1]).toBeUndefined();
  });
  it('wrong size is a miss; unlabelled setups are graded on side only', () => {
    expect(cardOk(recordCard({ a: {} }, tr(1), 'C', 'Lotto', 0).card)).toBe(false);
    const sw = recordCard({ a: {} }, tr(2, { setup: 'Swing' }), 'C', null, 0).card;
    expect(sw.size).toBeNull(); expect(cardOk(sw)).toBe(true);
  });
  it('never overwrites an answer from the full game, but still moves the pile', () => {
    const prev = { g: 'P' as const, match: false, exit: -40, ts: 1 };
    const { saved, card } = recordCard({ a: { 1: prev }, pile: { 1: { n: 0, ts: 1 } }, cleared: 0 }, tr(1), 'C', 'Daytrade', 50);
    expect(saved.a[1]).toBe(prev);
    expect(card.pile).toBe('progress'); expect(saved.pile?.[1]?.n).toBe(1);
  });
});

describe('flashcards: totals', () => {
  const c = (side: boolean, size: boolean | null, pile: Card['pile'] = null): Card => ({ id: 0, side, size, pile });
  it('counts score, streaks and pile moves', () => {
    const cards = [c(true, true), c(true, null), c(false, true, 'added'), c(true, true, 'cleared'), c(true, false, 'reset'), c(true, true), c(true, null)];
    expect(streak(cards)).toBe(2);
    expect(deckTotals(cards)).toEqual({ ok: 5, n: 7, side: 6, size: 4, sized: 5, added: 2, cleared: 1, bestStreak: 2 });
  });
});
