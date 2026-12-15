import { useEffect, useState, type ComponentProps } from 'react';
import type { HtfFile } from '../types';
import { loadHtf } from '../lib/data';
import { Chart } from './Chart';

/** How many charts share the screen: one (with timeframe buttons), or a split of 3 or 4. */
export type Layout = 1 | 3 | 4;
const PHONE = '(max-width: 600px)';

/** Timeframes in each split, top row first. `main` is the 5-minute chart, or 1 minute while playing a trade out. */
export const splitPanes = (layout: Layout, main: number): number[][] =>
  layout === 4 ? [[1440, 240], [15, main]] : layout === 3 ? [[240, 15], [main]] : [[main]];

/** The chosen layout, remembered per browser under `key`. Phones always get one chart. */
export function useLayout(key: string): [Layout, (l: Layout) => void, boolean] {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(PHONE); if (!mq) return;
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const [layout, setL] = useState<Layout>(() => { try { const v = Number(localStorage.getItem(key)); return v === 3 || v === 4 ? v : 1; } catch { return 1; } });
  const set = (l: Layout) => { setL(l); try { localStorage.setItem(key, String(l)); } catch { /* blocked */ } };
  return [phone ? 1 : layout, set, phone];
}

/** 4h and daily candle files for the timeframes in `tfs`, loaded as needed. */
export function useHtf(ci: string | undefined, tfs: number[]): Partial<Record<number, HtfFile>> {
  const [files, setFiles] = useState<Partial<Record<number, HtfFile>>>({});
  const want = tfs.filter((tf) => tf >= 240).sort().join(',');
  useEffect(() => {
    setFiles({});
    if (!ci || !want) return;
    let live = true;
    for (const tf of want.split(',').map(Number)) loadHtf(ci, tf).then((f) => { if (live && f) setFiles((m) => ({ ...m, [tf]: f })); });
    return () => { live = false; };
  }, [ci, want]);
  return files;
}

/** The 1 / 3 / 4 switch. Hidden on phones. */
export function LayoutSwitch({ layout, onLayout }: { layout: Layout; onLayout: (l: Layout) => void }) {
  return (
    <span className="layoutsw" role="group" aria-label="Charts on screen">
      {([1, 3, 4] as Layout[]).map((l) => (
        <button key={l} className={layout === l ? 'on' : ''} aria-pressed={layout === l} onClick={() => onLayout(l)}
          title={l === 1 ? 'One chart, pick its timeframe' : l === 3 ? '4h and 15m on top, 5m below' : '1D, 4h, 15m and 5m'}>
          <i className={'ico l' + l} aria-hidden="true" />{l === 1 ? '1 chart' : l + ' charts'}
        </button>
      ))}
    </span>
  );
}

type ChartProps = ComponentProps<typeof Chart>;
interface Props extends Omit<ChartProps, 'tf' | 'series' | 'etf' | 'htf' | 'divs' | 'fill' | 'canvasId'> {
  layout: 3 | 4;
  main: number; // 5, or 1 while playing out with 1-minute bars
  seriesFor: (tf: number) => ChartProps['series'];
  etfFor: (tf: number) => ChartProps['etf'];
  divsFor?: (tf: number) => ChartProps['divs'];
  htf: Partial<Record<number, HtfFile>>;
}

/** Several timeframes of the same trade at once, all following the same replay cursor. */
export function ChartGrid({ layout, main, seriesFor, etfFor, divsFor, htf, ...common }: Props) {
  const rows = splitPanes(layout, main);
  const fills = layout === 3 ? [0.42, 1] : [0.5, 1]; // top row takes a share; the bottom row fills the rest
  return (
    <div className={'split split' + layout}>
      {rows.map((row, ri) => (
        <div key={ri} className={'srow' + (ri === 0 && rows.length > 1 ? ' top' : '')}>
          {row.map((tf) => (
            <div key={tf} className="pane">
              <Chart {...common} tf={tf} series={seriesFor(tf)} etf={etfFor(tf)} htf={htf[tf] || null} divs={divsFor?.(tf)}
                fill={fills[ri]} canvasId={tf === main ? 'chart' : 'chart-' + tf} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
