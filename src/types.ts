export type Side = 'C' | 'P';
export type Size = 'Daytrade' | 'Lotto';
export type Stage = 'guess' | 'replay' | 'done';

/** One of RSI Trader's messages on the trade's day, `m` minutes after entry. */
export interface BearEvent {
  m: number;
  k: 'trim' | 'update' | 'note';
  p?: number | null; // percent gain he posted, for trims/updates
  x?: string; // message text
}

/** [rsi, median, upper band, lower band] */
export type RsiState = [number, number, number, number];

export interface Trade {
  id: number;
  t: number; // entry time, unix seconds
  d: string; // entry date YYYY-MM-DD (ET)
  hm: string; // entry time HH:MM (ET)
  setup: string; // Daytrade | Lotto | Swing | From note
  tk: string; // QQQ, SPY, SPX, IWM
  r: Side; // RSI Trader's side
  k: number; // strike
  exp: string;
  dte: number;
  e: number; // entry price ($)
  note: string;
  ci: string; // chart instrument (NDQ100, SPX500, US2000)
  mx: number; // best % the modelled option reached
  mxm: number; // minutes until that best
  path: [number, number][]; // [minutes after entry, modelled option price in cents]
  ev: BearEvent[];
  img: string; // relative path of RSI Trader's chart screenshot, '' if none
  tod: string; // open | morning | midday | late
  b4: RsiState | null; // 4-hour RSI at entry
  bd: RsiState | null; // daily RSI at entry
  t1?: number | null; // RSI Trader's first posted trim %, if any (in the index, so History works without detail)
}

/** A trade as listed in the index: everything except per-minute prices and messages, loaded on demand. */
export type TradeIndex = Omit<Trade, 'path' | 'ev'>;

/** Price bars; `t` is the bar index in units of `base` minutes (unix seconds / (base*60)). */
/** ETF bars (SPY/QQQ/IWM, regular hours, consolidated volume) for VWAP. t = bar start in epoch minutes. */
export interface EtfSeries { base: number; t: number[]; h: number[]; l: number[]; c: number[]; v: number[] }
export interface EtfFile { sym: string; t: number[]; h: number[]; l: number[]; c: number[]; v: number[] }

/** 4-hour or daily candles, anchored in New York time (see build_data.py export_htf). g = candle key. */
export interface HtfFile { tf: number; anchor: number; g: number[]; o: number[]; h: number[]; l: number[]; c: number[] }

export interface Series {
  base?: number; // minutes per bar index; 5 when omitted
  t: number[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
}

export type ExitWhy = 'manual' | 'target' | 'stop';
export interface UserExit {
  m: number;
  p: number;
  why?: ExitWhy;
}

/** What the player did on one trade (persisted). */
export interface Answer {
  g: Side;
  match: boolean;
  size?: Size | null;
  sizeOk?: boolean | null;
  ts?: number;
  note?: string;
  exit?: number;
  exitM?: number;
  exitWhy?: ExitWhy;
  fc?: boolean; // answered as a flashcard (no replay, so no exit)
}

export interface Filters {
  fTod: string;
  fSetup: string;
  fTk: string;
  fYr: string;
  fSeen: string;
}

export interface ExitPlan {
  t: number; // target %, 0 = off
  s: number; // stop %, 0 = off, -1 = chart stop (5m close past the entry swing)
}
export const CHART_STOP = -1;

export interface SavedState {
  a: Record<string, Answer>;
  skips?: Record<string, number>; // trade id -> when you skipped it
  f?: Filters | null;
  plan?: ExitPlan;
  pile?: Record<string, { n: number; ts: number; due?: number }>; // mistakes pile (lib/pile.ts); missing until first seeded
  cleared?: number; // trades cleared from the pile so far
  session?: { ts: number; reps: { id: number; skip?: boolean; side?: boolean; size?: boolean | null; pile?: 'added' | 'reset' | 'progress' | 'cleared' | null }[] }; // a 20-trade session in progress
}

declare global {
  interface Window {
    BEAR_TRADES?: TradeIndex[];
    BEAR_DETAIL?: Record<string, Record<string, [Trade['path'], Trade['ev']]>>;
    BEAR_M1?: Record<string, { scale: number; dt: number[]; o: number[]; h: number[]; l: number[]; c: number[] }>;
    BEAR_M1_KEYS?: string[];
    RSI_ETF?: Record<string, EtfFile>;
    RSI_ETF_KEYS?: string[];
    RSI_ETF_M1?: Record<string, EtfFile>;
    BEAR_BARS?: Record<string, { scale: number; t: number[]; o: number[]; h: number[]; l: number[]; c: number[] }>;
    BEAR_HTF?: Record<string, { tf: number; anchor: number; scale: number; g: number[]; o: number[]; h: number[]; l: number[]; c: number[] }>;
  }
}
