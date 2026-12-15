import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EtfSeries, Filters, RsiState, SavedState, Series, Side, Size, Trade, TradeIndex } from '../types';
import { loadEtf, loadSeries, loadTrade } from '../lib/data';
import { FLASH_LEN, cardOk, deckTotals, pickCard, recordCard, streak, type Card } from '../lib/flash';
import { bandStateAt, rsiAt, tramaSideAt } from '../lib/indicators';
import { lessonLines, maxStep, pctAt, sideName, sizeable, type FadeStat } from '../lib/trade';
import { fmtDay, pct, tone } from '../lib/format';
import { Chart } from './Chart';
import { FullButton } from './FullButton';
import { ChartGrid, LayoutSwitch, splitPanes, useHtf, useLayout } from './ChartGrid';

interface Props {
  trades: TradeIndex[]; saved: SavedState; update: (fn: (s: SavedState) => SavedState) => void; filters: Filters; fade?: FadeStat;
  showTrama: boolean; showVwap: boolean; onTrama: (on: boolean) => void; onVwap: (on: boolean) => void; onClose: () => void; full: boolean; onFull: () => void;
}
interface Face { ti: TradeIndex; trade: Trade | null; series: Series | null; etf: EtfSeries | null }

const sideWord = (s: string) => (s === 'C' ? 'Calls' : 'Puts');

/** One-line read of a higher-timeframe RSI: side of the median, and whether it's outside the bands. */
function Bias({ name, b }: { name: string; b: RsiState | null }) {
  if (!b) return <div className="fc-bias"><span className="dim">{name}</span><span className="dim">–</span></div>;
  const above = b[0] >= b[1], out = b[0] > b[2] ? 'above upper band' : b[0] < b[3] ? 'below lower band' : 'inside bands';
  return <div className="fc-bias"><span className="dim">{name} RSI <span className="mono">{b[0].toFixed(1)}</span></span><span><span className={above ? 'good' : 'bad'}>{above ? 'Above median' : 'Below median'}</span> · <span className={out === 'inside bands' ? '' : 'warn'}>{out}</span></span></div>;
}

/** Flashcards: a deck of 20 entries. Make the call, flip, see what he did and why, next. */
export function Flashcards({ trades, saved, update, filters, fade, showTrama, showVwap, onTrama, onVwap, onClose, full, onFull }: Props) {
  const [cards, setCards] = useState<Card[]>([]);
  const [face, setFace] = useState<Face | null>(null);
  const [answer, setAnswer] = useState<{ g: Side; size: Size | null; card: Card } | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [needSize, setNeedSize] = useState(false);
  const [tf, setTf] = useState(5);
  const [layout, setLayout, phone] = useLayout('rsiFlashLayout');
  const [started, setStarted] = useState(Date.now());
  const [empty, setEmpty] = useState(false);
  const used = useRef(new Set<number>());
  const savedRef = useRef(saved); savedRef.current = saved;
  const done = !face && (cards.length >= FLASH_LEN || empty); // the last card's back shows before the summary

  const show = useCallback((ti: TradeIndex) => {
    used.current.add(ti.id);
    setFace({ ti, trade: null, series: null, etf: null }); setAnswer(null); setSize(null); setNeedSize(false); setPend(null);
    loadTrade(ti).then((trade) => setFace((f) => (f && f.ti.id === ti.id ? { ...f, trade } : f)));
    loadSeries(ti).then((series) => setFace((f) => (f && f.ti.id === ti.id ? { ...f, series } : f)));
    loadEtf(ti).then((etf) => setFace((f) => (f && f.ti.id === ti.id ? { ...f, etf } : f))).catch(() => {});
  }, []);
  const deal = useCallback(() => {
    const ti = pickCard(trades, savedRef.current, filters, used.current, Date.now());
    if (ti) show(ti); else { setFace(null); setEmpty(true); }
  }, [trades, filters, show]);
  useEffect(() => { deal(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Warm the next card's files while this one is on screen, so flipping to it is instant.
  useEffect(() => {
    if (!answer) return;
    const n = pickCard(trades, savedRef.current, filters, used.current, Date.now());
    if (n) { loadTrade(n).catch(() => {}); loadSeries(n).catch(() => {}); loadEtf(n).catch(() => {}); }
  }, [answer, trades, filters]);

  const t = face?.ti;
  const [pend, setPend] = useState<Side | null>(null); // side picked before a size: answered once the size comes
  const call = (g: Side, sz: Size | null = size) => {
    if (!t || answer) return;
    if (sizeable(t) && !sz) { setPend(g); setNeedSize(true); return; }
    setPend(null); setNeedSize(false);
    const size = sz;
    const now = Date.now();
    const res = recordCard(savedRef.current, t, g, sizeable(t) ? size : null, now);
    update(() => res.saved);
    setAnswer({ g, size, card: res.card });
    setCards((c) => [...c, res.card]);
  };
  const pick = (s: Size) => { if (!answer && t && sizeable(t)) { setSize(s); setNeedSize(false); if (pend) call(pend, s); } };
  const next = () => { if (!answer) return; if (cards.length >= FLASH_LEN) { setFace(null); return; } deal(); };
  const skip = () => { if (!answer && face) deal(); };
  const again = () => { setCards([]); used.current = new Set(); setStarted(Date.now()); setEmpty(false); deal(); };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') onClose();
    else if (done) { if (k === 'enter') again(); else return; }
    else if (!answer) { if (k === 'c') call('C'); else if (k === 'p') call('P'); else if (k === 'd') pick('Daytrade'); else if (k === 'l') pick('Lotto'); else if (k === 'k') skip(); else return; }
    else if (k === 'enter' || k === ' ' || k === 'n') next();
    else return;
    e.preventDefault();
  };
  useEffect(() => { const h = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const htf = useHtf(face?.ti.ci, layout === 1 ? [tf] : splitPanes(layout, 5).flat());

  const trade = face?.trade, series = face?.series || null;
  const r15 = useMemo(() => (trade && series ? rsiAt(series, trade.t, 15) : null), [trade, series]);
  const lessons = useMemo(() => {
    if (!answer || !trade || !series) return [];
    const facts = { band15: bandStateAt(series, trade.t, 15), trama5: tramaSideAt(series, trade.t, 5), trama15: tramaSideAt(series, trade.t, 15) };
    return lessonLines(trade, r15, facts, fade).slice(0, -1); // the last line points at his chart, not shown here
  }, [answer, trade, series, r15, fade]);

  const tot = deckTotals(cards), run = streak(cards);
  const mins = Math.max(1, Math.round((Date.now() - started) / 60000));
  return (
    <div id="history" className="flash" role="dialog" aria-modal="true" aria-labelledby="fcTitle">
      <div className="hist-head">
        <h2 id="fcTitle">Flashcards</h2>
        <span className="fc-count mono">{done ? 'DONE' : <>CARD <b>{Math.min(cards.length + (answer ? 0 : 1), FLASH_LEN)}</b> / {FLASH_LEN}</>}</span>
        <div className="deck fc-deck" aria-hidden="true">{Array.from({ length: FLASH_LEN }, (_, i) => <span key={i} className={'cell ' + (cards[i] ? (cardOk(cards[i]) ? 'ok' : 'miss') : i === cards.length && !answer && !done ? 'cur' : '')} />)}</div>
        {run > 1 && !done && <span className="fc-streak mono">{run} in a row</span>}
        <FullButton full={full} onToggle={onFull} />
        <button onClick={onClose}>Close<kbd>Esc</kbd></button>
      </div>

      {done ? (
        <div className="fc-end">
          <div className="ss-score"><b>{tot.ok}</b><span>/{tot.n}</span></div>
          <div className="small">cards where you matched his side{tot.sized ? ' and size' : ''} · {mins} min{empty && tot.n < FLASH_LEN ? ' · no more trades match your filters' : ''}</div>
          <div className="kpis ss-kpis">
            <div><span>Side</span><b>{tot.side}/{tot.n}</b><em>same side as RSI Trader</em></div>
            <div><span>Size</span><b>{tot.sized ? tot.size + '/' + tot.sized : '–'}</b><em>where he labelled it</em></div>
            <div><span>Best streak</span><b>{tot.bestStreak}</b><em>right in a row</em></div>
            <div><span>Mistakes pile</span><b>{tot.added} / {tot.cleared}</b><em>added / cleared</em></div>
          </div>
          <p className="small">Misses come back in later decks and in normal practice. Cards you hadn't played before are saved to History, without an exit.</p>
          <div className="row"><button className="primary" onClick={again}>Another {FLASH_LEN} cards<kbd>Enter</kbd></button><button onClick={onClose}>Back to practice</button></div>
        </div>
      ) : (
        <div className="fc-body">
          <section className="fc-chart">
            <div id="head">{t ? <><span className="big">{t.tk}</span><span>{fmtDay.format(new Date(t.t * 1000))} · {t.hm} ET</span></> : <span className="dim">Dealing…</span>}</div>
            <div className="tf">{layout === 1 && <><span className="tflbl">Chart:</span><button className={tf === 1440 ? 'on' : ''} onClick={() => setTf(1440)}>1D</button><button className={tf === 240 ? 'on' : ''} onClick={() => setTf(240)}>4h</button><button className={tf === 15 ? 'on' : ''} onClick={() => setTf(15)}><span className="long">15 min</span><span className="short">15m</span></button><button className={tf === 5 ? 'on' : ''} onClick={() => setTf(5)}><span className="long">5 min</span><span className="short">5m</span></button></>}
              {!phone && <LayoutSwitch layout={layout} onLayout={setLayout} />}
              <span className="legend"><button className="tr" aria-pressed={showTrama} onClick={() => onTrama(!showTrama)}>━ TRAMA 34</button>{face?.etf && (layout !== 1 || tf < 240) && <button className="vw" aria-pressed={showVwap} onClick={() => onVwap(!showVwap)}>━ VWAP</button>}</span></div>
            {layout !== 1
              ? <ChartGrid layout={layout} main={5} htf={htf} trade={trade || null} seriesFor={() => series} etfFor={() => face?.etf || null} step={answer && trade ? maxStep(trade) : 0} stage={answer ? 'done' : 'guess'} userExit={null}
                  showTrama={showTrama} showVwap={showVwap} noHold message={!trade || !series ? 'Loading the chart…' : undefined} />
              : <Chart htf={htf[tf] || null} trade={trade || null} series={series} tf={tf} step={answer && trade ? maxStep(trade) : 0} stage={answer ? 'done' : 'guess'} userExit={null}
                  showTrama={showTrama} showVwap={showVwap} etf={face?.etf || null} noHold message={!trade || !series ? 'Loading the chart…' : undefined} />}
          </section>
          <aside className="fc-side">
            {t && <div className="fc-biases"><Bias name="4-hour" b={t.b4} /><Bias name="Daily" b={t.bd} /></div>}
            {!answer ? (
              <div className="fc-q">
                <h3>What did RSI Trader take here?</h3>
                {t && sizeable(t) && <div className={'fc-row' + (needSize ? ' flash-need' : '')}>
                  <button aria-pressed={size === 'Daytrade'} onClick={() => pick('Daytrade')}>Daytrade<kbd>D</kbd></button>
                  <button aria-pressed={size === 'Lotto'} onClick={() => pick('Lotto')}>Lotto<kbd>L</kbd></button></div>}
                {needSize && <div className="small warn">{pend === 'C' ? 'Calls' : 'Puts'}: now pick Daytrade or Lotto, he labelled this one.</div>}
                {t && !sizeable(t) && <div className="small">He called this one "{t.setup}", so only the side counts.</div>}
                <div className="fc-row">
                  <button className="calls" disabled={!t} aria-pressed={pend === 'C'} onClick={() => call('C')}>Calls<kbd>C</kbd></button>
                  <button className="puts" disabled={!t} aria-pressed={pend === 'P'} onClick={() => call('P')}>Puts<kbd>P</kbd></button>
                  <button disabled={!t} onClick={skip} title="Deal a different card; not scored">Skip<kbd>K</kbd></button>
                </div>
              </div>
            ) : t && (
              <div className="fc-a">
                <div className={'fc-verdict ' + (cardOk(answer.card) ? 'good' : 'bad')}>{cardOk(answer.card) ? '✓ Right' : '✗ ' + (!answer.card.side ? 'Wrong side' : 'Wrong size')}</div>
                <p>He took <b>{sideWord(t.r)}</b>{sizeable(t) ? <> · <b>{t.setup}</b></> : <> · {t.setup}</>}. You said {sideWord(answer.g).toLowerCase()}{answer.size ? ', ' + answer.size : ''}.
                  {answer.card.pile === 'added' || answer.card.pile === 'reset' ? <span className="pile-note"> Added to your mistakes pile.</span> : answer.card.pile === 'cleared' ? <span className="pile-note"> Cleared from your mistakes pile.</span> : answer.card.pile === 'progress' ? <span className="pile-note"> One step closer to clearing it from the pile.</span> : null}</p>
                {trade && <div className="fc-out">
                  <div><span>His 1st trim</span><b className={t.t1 != null ? tone(t.t1) : 'dim'}>{t.t1 != null ? pct(t.t1) : '–'}</b></div>
                  <div><span>Best</span><b className={tone(trade.mx)}>{pct(trade.mx)}</b><em>after {trade.mxm} min</em></div>
                  <div><span>Close</span><b className={tone(pctAt(trade, maxStep(trade)))}>{pct(pctAt(trade, maxStep(trade)))}</b></div>
                </div>}
                <div className="small dim">Option % on his {t.k}{t.r} ({sideName(t.r)}), modelled from the index price.</div>
                <div className="lesson fc-lesson">{lessons.map((h, i) => <p key={i} dangerouslySetInnerHTML={{ __html: h }} />)}</div>
                <button className="primary fc-next" onClick={next}>{cards.length >= FLASH_LEN ? 'See the deck' : 'Next card'}<kbd>Enter</kbd></button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
