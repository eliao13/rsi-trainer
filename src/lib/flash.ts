import type { Answer, Filters, SavedState, Side, Size, TradeIndex } from '../types';
import { MIX_SHARE, applyAnswer, isDue, seedPile, type PileStatus } from './pile';
import { sizeable } from './trade';

/** Flashcards: quick calls on RSI Trader's entries, 20 to a deck, no replay. */
export const FLASH_LEN = 20;
export interface Card { id: number; side: boolean; size: boolean | null; pile: PileStatus }

const matches = (t: TradeIndex, f: Filters) =>
  (f.fTod === 'all' || t.tod === f.fTod) && (f.fSetup === 'all' || t.setup === f.fSetup) && (f.fTk === 'all' || t.tk === f.fTk) && (f.fYr === 'all' || t.d.slice(0, 4) === f.fYr);

/**
 * The next card: from trades matching the ticker/setup/time/year filters, not already in this deck.
 * Due pile trades come up at the normal mix share (always, when nothing new is left); otherwise a
 * trade you haven't answered; once those run out, any matching trade.
 */
export function pickCard(trades: TradeIndex[], saved: SavedState, f: Filters, used: Set<number>, now: number, rand: () => number = Math.random): TradeIndex | null {
  const pile = saved.pile || {};
  const pool = trades.filter((t) => !used.has(t.id) && matches(t, f));
  if (!pool.length) return null;
  const due = pool.filter((t) => isDue(pile[t.id], now));
  const fresh = pool.filter((t) => !saved.a[t.id] && !pile[t.id]);
  const from = due.length && (!fresh.length || rand() < MIX_SHARE) ? due : fresh.length ? fresh : pool;
  return from[Math.floor(rand() * from.length)];
}

/** Records one card. Updates the pile; saves the answer only if this trade was never answered. */
export function recordCard(s: SavedState, t: TradeIndex, g: Side, size: Size | null, now: number): { saved: SavedState; card: Card } {
  const sideOk = g === t.r, sizeOk = sizeable(t) ? size === t.setup : null;
  const res = applyAnswer(s.pile || seedPile(s.a), t.id, !sideOk || sizeOk === false, now);
  const a: Record<string, Answer> = s.a[t.id] ? s.a : { ...s.a, [t.id]: { g, match: sideOk, size, sizeOk, ts: now, fc: true } };
  const skips = { ...(s.skips || {}) }; if (!s.a[t.id]) delete skips[t.id];
  return { saved: { ...s, a, skips, pile: res.pile, cleared: (s.cleared || 0) + (res.cleared ? 1 : 0) },
    card: { id: t.id, side: sideOk, size: sizeOk, pile: res.status } };
}

export const cardOk = (c: Card) => c.side && c.size !== false;

/** Right answers in a row, counting back from the latest card. */
export const streak = (cards: Card[]) => { let n = 0; for (let i = cards.length - 1; i >= 0 && cardOk(cards[i]); i--) n++; return n; };

export function deckTotals(cards: Card[]) {
  const graded = cards.filter((c) => c.size != null);
  let best = 0, run = 0;
  for (const c of cards) { run = cardOk(c) ? run + 1 : 0; best = Math.max(best, run); }
  return {
    ok: cards.filter(cardOk).length, n: cards.length,
    side: cards.filter((c) => c.side).length, size: graded.filter((c) => c.size).length, sized: graded.length,
    added: cards.filter((c) => c.pile === 'added' || c.pile === 'reset').length, cleared: cards.filter((c) => c.pile === 'cleared').length,
    bestStreak: best,
  };
}
