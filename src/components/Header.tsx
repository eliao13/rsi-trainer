import { useState } from 'react';
import type { Answer, Filters } from '../types';
import { pct, tone } from '../lib/format';
import { APP_BUILT, VERSION_LABEL } from '../version';
import { FullButton } from './FullButton';

interface Props { filters: Filters; onFilter: (f: Filters) => void; answers: Record<string, Answer>; chartCount: number; onHistory: () => void; onCharts: () => void; inSession: boolean; onSession: () => void; onHelp: () => void; onFlash: () => void; full: boolean; onFull: () => void }

export function Header({ filters, onFilter, answers, chartCount, onHistory, onCharts, inSession, onSession, onHelp, onFlash, full, onFull }: Props) {
  const [open, setOpen] = useState(false);
  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) => onFilter({ ...filters, [k]: e.target.value });
  return (
    <header>
      <h1>RSI Trainer <span id="appVersion" title={'Built ' + (APP_BUILT ? new Date(APP_BUILT).toLocaleString() : 'locally') + '. Quote this when reporting a bug.'}>{VERSION_LABEL}</span></h1>
      <div className="hbtns">
        <button id="filterToggle" onClick={() => setOpen(!open)}>Filters</button>
        {!inSession && <button id="bSession" onClick={onSession} title="Play 20 trades, then see a summary">Session</button>}
        <button id="bFlash" onClick={onFlash} title="Quick calls on his entries, 20 cards, no replay"><span className="long">Flashcards</span><span className="short">Cards</span><kbd>F</kbd></button>
        <button id="bHistory" onClick={onHistory}>History<kbd>H</kbd></button>
        <button id="bHelp" onClick={onHelp} aria-label="How to play and keyboard shortcuts" title="How to play (?)">?</button>
        <FullButton id="bFull" full={full} onToggle={onFull} />
        <button id="bCharts" onClick={onCharts} title="Load RSI Trader's chart screenshots from your device">{chartCount ? `Charts (${chartCount})` : 'Load charts'}</button>
      </div>
      <div id="filters" className={open ? 'open' : ''}>
        <label>Entry time<select id="fTod" value={filters.fTod} onChange={set('fTod')}><option value="all">All times</option><option value="open">Opening bell (9:30–9:45)</option><option value="morning">Morning (9:45–12)</option><option value="midday">Midday (12–2)</option><option value="late">Late (2–4)</option></select></label>
        <label>Setup<select id="fSetup" value={filters.fSetup} onChange={set('fSetup')}><option value="all">All</option><option>Daytrade</option><option>Lotto</option><option>Swing</option><option value="From note">Mentioned in a note</option></select></label>
        <label>Ticker<select id="fTk" value={filters.fTk} onChange={set('fTk')}><option value="all">All</option><option>QQQ</option><option>SPY</option><option>SPX</option><option>IWM</option></select></label>
        <label>Year<select id="fYr" value={filters.fYr} onChange={set('fYr')}><option value="all">All</option><option>2026</option><option>2025</option><option>2024</option><option>2023</option><option>2022</option></select></label>
        <label>Show<select id="fSeen" value={filters.fSeen} onChange={set('fSeen')}><option value="unseen">Trades I haven't done</option><option value="miss">Mistakes pile</option><option value="skipped">Ones I skipped</option><option value="any">Any trade</option></select></label>
      </div>
      <Stats answers={answers} />
    </header>
  );
}

/** Header numbers. Average exit counts only trades where you picked RSI Trader's side. */
function Stats({ answers }: { answers: Record<string, Answer> }) {
  let n = 0, same = 0, sz = 0, szOk = 0;
  const ex: number[] = [];
  for (const a of Object.values(answers)) {
    if (!a.g) continue;
    n++; if (a.match) same++;
    if (a.sizeOk != null) { sz++; if (a.sizeOk) szOk++; }
    if (a.match && typeof a.exit === 'number') ex.push(a.exit);
  }
  const avg = ex.length ? ex.reduce((s, v) => s + v, 0) / ex.length : null;
  return (
    <div id="stats">
      <div><b>{n}</b>done</div>
      <div><b>{n ? Math.round((same / n) * 100) + '%' : '–'}</b><span className="long">same side</span><span className="short">side</span></div>
      <div><b>{sz ? Math.round((szOk / sz) * 100) + '%' : '–'}</b><span className="long">size right</span><span className="short">size</span></div>
      <div><b className={avg === null ? '' : tone(avg)}>{avg === null ? '–' : pct(avg)}</b><span className="long">avg exit</span><span className="short">exit</span></div>
    </div>
  );
}
