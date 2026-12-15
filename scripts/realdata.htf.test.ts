// Not part of CI: run with  STATS=1 npx vitest run realdata.htf  to check the 4h / daily chart candles
// against the bias the build computed (trades_index b4 / bd) for every trade.
import { expect, it } from 'vitest';
import fs from 'node:fs';
import type { HtfFile, Series, TradeIndex } from '../src/types';
import { bands, htfBars, htfKey, htfStart, rsi } from '../src/lib/indicators';

const load = (f: string) => { const w: Record<string, unknown> = {}; new Function('window', fs.readFileSync('public/data/' + f, 'utf8'))(w); return w; };

it.runIf(process.env.STATS)('4h and daily candles reproduce the bias panel', () => {
  const index = load('trades_index.js').BEAR_TRADES as TradeIndex[];
  const bars: Record<string, { scale: number; t: number[]; o: number[]; h: number[]; l: number[]; c: number[] }> = {};
  for (const f of fs.readdirSync('public/data/bars')) Object.assign(bars, load('bars/' + f).BEAR_BARS as object);
  const htf = (ci: string, tf: number): HtfFile => {
    const p = (load(`htf/${ci}_${tf}.js`).BEAR_HTF as Record<string, { tf: number; anchor: number; scale: number; g: number[]; o: number[]; h: number[]; l: number[]; c: number[] }>)[ci + '_' + tf];
    let k = 0; const g = p.g.map((d) => (k += d));
    return { tf, anchor: p.anchor, g, o: p.o.map((v) => v / p.scale), h: p.h.map((v) => v / p.scale), l: p.l.map((v) => v / p.scale), c: p.c.map((v) => v / p.scale) };
  };
  const F: Record<string, HtfFile> = {};
  // the app's 5-minute window: about nine days before entry (its months), here sliced from the month files
  const series = (t: TradeIndex): Series => {
    const s: Series = { t: [], o: [], h: [], l: [], c: [] };
    for (const key of Object.keys(bars).filter((k) => k.startsWith(t.ci + '_')).sort()) {
      const p = bars[key];
      for (let i = 0; i < p.t.length; i++) if (p.t[i] * 300 >= t.t - 9 * 86400 && p.t[i] * 300 < t.t + 86400) { s.t.push(p.t[i]); s.o.push(p.o[i] / p.scale); s.h.push(p.h[i] / p.scale); s.l.push(p.l[i] / p.scale); s.c.push(p.c[i] / p.scale); }
    }
    return s;
  };
  // The bias reads the forming candle from 1-minute prices (through the entry minute); the chart's forming
  // candle uses only whole 5-minute bars, so its RSI can differ a little. Completed candles (the median) must match.
  const stat = { n: 0, side: 0, big: 0, worst: 0, medOff: 0, fresh: 0 };
  const pick = index.filter((t, i) => t.b4 && t.bd && i % 7 === 0);
  for (const t of pick) {
    const S = series(t);
    for (const [tf, want] of [[240, t.b4!], [1440, t.bd!]] as const) {
      const key = t.ci + '_' + tf; F[key] ||= htf(t.ci, tf);
      const B = htfBars(F[key], S, t.t), R = rsi(B.c), bb = bands(R), i = R.length - 1;
      const r = R[i] as number, m = bb.mid[i] as number;
      stat.n++;
      // in a candle's first 5 minutes no 5-minute bar of it is complete, so the chart doesn't show it yet
      const fresh = htfStart(htfKey(Math.floor(t.t / 60), tf, F[key].anchor), tf, F[key].anchor) > t.t - 300;
      if (fresh) stat.fresh++; else if (Math.abs(m - want[1]) > 0.3) stat.medOff++;
      if ((r >= m) === (want[0] >= want[1])) stat.side++;
      const d = Math.abs(r - want[0]); stat.worst = Math.max(stat.worst, d); if (d > 1.5) stat.big++;
    }
  }
  console.log(`checked ${stat.n}: same side of the median ${stat.side}; median off by more than 0.3: ${stat.medOff}; RSI off by more than 1.5: ${stat.big} (worst ${stat.worst.toFixed(2)}); in a candle's first 5 minutes: ${stat.fresh}`);
  expect(stat.medOff).toBe(0);
  expect(stat.side / stat.n).toBeGreaterThan(0.97);
});
