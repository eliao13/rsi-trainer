import type { EtfSeries, HtfFile, RsiState, Series } from '../types';

/** Wilder's RSI. Returns null until there is enough history. */
export function rsi(c: number[], n = 14): (number | null)[] {
  const out: (number | null)[] = new Array(c.length).fill(null);
  if (c.length <= n) return out;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n;
  out[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    g = (g * (n - 1) + (d > 0 ? d : 0)) / n;
    l = (l * (n - 1) + (d < 0 ? -d : 0)) / n;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}

/** Bollinger Bands (population SD) over a series that may start with nulls. */
export function bands(v: (number | null)[], n = 34, k = 2) {
  const mid: (number | null)[] = new Array(v.length).fill(null), up = mid.slice(), lo = mid.slice();
  for (let i = 0; i < v.length; i++) {
    if (i < n - 1 || v[i - n + 1] === null) continue;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += v[j] as number;
    const m = s / n;
    let q = 0;
    for (let j = i - n + 1; j <= i; j++) q += ((v[j] as number) - m) ** 2;
    const sd = Math.sqrt(q / n);
    mid[i] = m; up[i] = m + k * sd; lo[i] = m - k * sd;
  }
  return { mid, up, lo };
}

/**
 * Bars completed by `cursorSec`, aggregated to `mins` minutes. `S.t` is a bar index in units of
 * `S.base` minutes (5 for the main series, 1 for the 1-minute series); output `t` is in seconds.
 */
export function aggBars(S: Series, cursorSec: number, mins: number): Series {
  const base = S.base || 5, n = Math.max(1, mins / base), out: Series = { t: [], o: [], h: [], l: [], c: [] };
  let lastG: number | null = null;
  for (let i = 0; i < S.t.length; i++) {
    if ((S.t[i] + 1) * base * 60 > cursorSec) break;
    const g = Math.floor(S.t[i] / n);
    if (g !== lastG) {
      out.t.push(g * n * base * 60); out.o.push(S.o[i]); out.h.push(S.h[i]); out.l.push(S.l[i]); out.c.push(S.c[i]); lastG = g;
    } else {
      const k = out.t.length - 1;
      if (S.h[i] > out.h[k]) out.h[k] = S.h[i];
      if (S.l[i] < out.l[k]) out.l[k] = S.l[i];
      out.c[k] = S.c[i];
    }
  }
  return out;
}

/** New York's offset from UTC in minutes (-240 or -300) on a UTC day (days since 1970), as at 12:00 UTC.
 * US rule since 2007: daylight time from the 2nd Sunday of March to the 1st Sunday of November. */
const offCache = new Map<number, number>();
export function nyOffset(utcDay: number): number {
  let v = offCache.get(utcDay);
  if (v === undefined) {
    const d = new Date(utcDay * 86400e3), y = d.getUTCFullYear();
    const nthSunday = (m: number, n: number) => { const f = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + ((7 - f) % 7) + 7 * (n - 1)) / 86400e3; };
    v = utcDay >= nthSunday(2, 2) && utcDay < nthSunday(10, 1) ? -240 : -300;
    offCache.set(utcDay, v);
  }
  return v;
}
/** Key of the anchored candle (tf minutes, anchor = minutes after New York midnight) holding epoch minute m. */
export const htfKey = (m: number, tf: number, anchor: number) => Math.floor((m + nyOffset(Math.floor(m / 1440)) - anchor) / tf);
/** Start of candle g, in unix seconds. */
export function htfStart(g: number, tf: number, anchor: number): number {
  const local = g * tf + anchor;
  return (local - nyOffset(Math.floor((local + 300) / 1440))) * 60;
}

/**
 * 4-hour or daily candles up to the cursor: the stored candles before the trade's 5-minute window, then
 * candles built from those 5-minute bars (only bars completed by the cursor, so the last one is still
 * forming, as on a live chart). Same shape as aggBars' output.
 */
export function htfBars(F: HtfFile, S: Series | null, cursorSec: number): Series {
  const out: Series = { t: [], o: [], h: [], l: [], c: [] }, { tf, anchor } = F;
  const base = S?.base || 5, n = S ? S.t.length : 0;
  // the first 5-minute candle may start mid-candle, so the stored candles cover up to the next one
  const cut = n ? htfKey(S!.t[0] * base, tf, anchor) + 1 : Infinity;
  for (let i = 0; i < F.g.length && F.g[i] < cut; i++) {
    const t = htfStart(F.g[i], tf, anchor);
    if (t >= cursorSec) break;
    out.t.push(t); out.o.push(F.o[i]); out.h.push(F.h[i]); out.l.push(F.l[i]); out.c.push(F.c[i]);
  }
  let last: number | null = null;
  for (let i = 0; i < n; i++) {
    const m = S!.t[i] * base;
    if ((m + base) * 60 > cursorSec) break;
    const g = htfKey(m, tf, anchor);
    if (g < cut) continue;
    if (g !== last) { out.t.push(htfStart(g, tf, anchor)); out.o.push(S!.o[i]); out.h.push(S!.h[i]); out.l.push(S!.l[i]); out.c.push(S!.c[i]); last = g; }
    else { const k = out.t.length - 1; if (S!.h[i] > out.h[k]) out.h[k] = S!.h[i]; if (S!.l[i] < out.l[k]) out.l[k] = S!.l[i]; out.c[k] = S!.c[i]; }
  }
  return out;
}

/** RSI, its median and bands on a timeframe at the entry candle. */
export function rsiAt(S: Series | null, entrySec: number, mins: number): RsiState | null {
  if (!S) return null;
  const B = aggBars(S, entrySec, mins);
  if (B.c.length < 60) return null;
  const R = rsi(B.c.slice(-300)), bb = bands(R), i = R.length - 1;
  return bb.mid[i] == null ? null : [R[i] as number, bb.mid[i] as number, bb.up[i] as number, bb.lo[i] as number];
}

export function niceStep(v: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}

/**
 * TRAMA, LuxAlgo's Trend Regularity Adaptive Moving Average (same maths as the TradingView script):
 * tc = SMA(new `n`-bar high or new `n`-bar low ? 1 : 0, n)^2, ama += tc * (close - ama).
 * Null until the SMA has a full window (bar 2n-1); RSI Trader uses n = 34.
 */
export function trama(h: number[], l: number[], c: number[], n = 34): (number | null)[] {
  const len = c.length, out: (number | null)[] = new Array(len).fill(null);
  const hit: number[] = new Array(len).fill(0);
  const hiN = (i: number) => { let m = -Infinity; for (let j = i - n + 1; j <= i; j++) if (h[j] > m) m = h[j]; return m; };
  const loN = (i: number) => { let m = Infinity; for (let j = i - n + 1; j <= i; j++) if (l[j] < m) m = l[j]; return m; };
  let prevH = NaN, prevL = NaN, sum = 0, ama: number | null = null;
  for (let i = 0; i < len; i++) {
    if (i >= n - 1) {
      const hh = hiN(i), ll = loN(i);
      if (i >= n) hit[i] = hh > prevH || ll < prevL ? 1 : 0;
      prevH = hh; prevL = ll;
    }
    sum += hit[i]; if (i >= n) sum -= hit[i - n];
    if (i >= 2 * n - 1) {
      const tc = (sum / n) ** 2;
      ama = ama == null ? c[i] : ama + tc * (c[i] - ama);
      out[i] = ama;
    }
  }
  return out;
}

/**
 * Session VWAP on chart bars, as TradingView draws it on the ETF chart: the ETF's bars are grouped into
 * the chart's timeframe, VWAP = cumulative hlc3 x volume / volume from each session's first bar, then
 * moved onto the chart's price scale by the ratio of the two closes on that bar (the chart shows the
 * index; RSI Trader trades the ETF). `bars.t` is bar start in seconds; null where the ETF has no bar.
 */
export function vwapOnChart(bars: Series, etf: EtfSeries | null, mins: number): (number | null)[] {
  const out: (number | null)[] = new Array(bars.t.length).fill(null);
  if (!etf || !etf.t.length || mins < etf.base) return out;
  const at = new Map<number, [number, number]>(); // bar start (s) -> [vwap, etf close]
  let g = NaN, h = 0, l = 0, c = 0, v = 0, pv = 0, vv = 0, last = -Infinity;
  const flush = () => { if (isNaN(g) || v <= 0) return; pv += ((h + l + c) / 3) * v; vv += v; at.set(g * mins * 60, [pv / vv, c]); };
  for (let i = 0; i < etf.t.length; i++) {
    const m = etf.t[i], gi = Math.floor(m / mins);
    if (gi !== g) {
      flush();
      if (m - last > 360) { pv = 0; vv = 0; } // more than 6 hours since the previous bar: new session
      g = gi; h = etf.h[i]; l = etf.l[i]; c = etf.c[i]; v = etf.v[i];
    } else { if (etf.h[i] > h) h = etf.h[i]; if (etf.l[i] < l) l = etf.l[i]; c = etf.c[i]; v += etf.v[i]; }
    last = m;
  }
  flush();
  for (let i = 0; i < bars.t.length; i++) {
    const hit = at.get(bars.t[i]);
    if (hit && hit[1] > 0) out[i] = hit[0] * (bars.c[i] / hit[1]);
  }
  return out;
}

export type BandState = 'expanding' | 'flat' | 'curling';
/**
 * Shape of the RSI's Bollinger Bands at entry on a timeframe: band width now vs 3 bars earlier.
 * More than +5% wider = expanding (room to move, the trend is strong), more than 5% narrower =
 * curling in (volatility being pulled back, a move building), else flat (that side is running out).
 */
export function bandStateAt(S: Series | null, entrySec: number, mins: number): BandState | null {
  if (!S) return null;
  const B = aggBars(S, entrySec, mins);
  if (B.c.length < 60) return null;
  const bb = bands(rsi(B.c.slice(-300))), i = bb.up.length - 1;
  const w = (k: number) => (bb.up[k] == null || bb.lo[k] == null ? null : (bb.up[k] as number) - (bb.lo[k] as number));
  const now = w(i), before = w(i - 3);
  if (now == null || before == null || before <= 0) return null;
  const ch = now / before - 1;
  return ch > 0.05 ? 'expanding' : ch < -0.05 ? 'curling' : 'flat';
}

/** Which side of TRAMA 34 the last completed bar closed on at entry (his trend line). */
export function tramaSideAt(S: Series | null, entrySec: number, mins: number): 'above' | 'below' | null {
  if (!S) return null;
  const B = aggBars(S, entrySec, mins), n = B.c.length;
  if (n < 70) return null;
  const T = trama(B.h, B.l, B.c, 34), v = T[n - 1];
  return v == null ? null : B.c[n - 1] >= v ? 'above' : 'below';
}
