import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Answer, EtfSeries, ExitPlan, Filters, Series, Side, Size, Stage, Trade, TradeIndex, UserExit } from './types';
import { loadEtf, loadEtfM1, loadM1, loadM1Keys, loadSeries, loadTrade, loadTrades, m1Key } from './lib/data';
import { useSaved } from './lib/storage';
import { SESSION_LEN } from './lib/session';
import { SessionBar, SessionSummary } from './components/Session';
import { Help } from './components/Help';
import { MIX_SHARE, applyAnswer, dueText, isDue, nextDue, seedPile, type PileStatus } from './lib/pile';
import { aggBars, bandStateAt, rsi, rsiAt, tramaSideAt } from './lib/indicators';
import { entrySwing, swingBreakMinute } from './lib/levels';
import { findDivergences } from './lib/divergence';
import { fade4hStat, firstTouch, maxStep, pctAt, sizeable } from './lib/trade';
import { relevantFor } from './lib/messages';
import { countCharts, importCharts } from './lib/charts';
import { fmtDay } from './lib/format';
import { Header } from './components/Header';
import { Chart } from './components/Chart';
import { FullButton } from './components/FullButton';
import { useFullScreen } from './lib/fullscreen';
import { ChartGrid, LayoutSwitch, splitPanes, useHtf, useLayout } from './components/ChartGrid';
import { BiasPanel } from './components/BiasPanel';
import { ActionBar } from './components/ActionBar';
import { TradePanel } from './components/TradePanel';
import { Journal, Results } from './components/Results';
import { History } from './components/History';
import { ChartsDialog } from './components/ChartsDialog';
import { Flashcards } from './components/Flashcards';

const DEFAULT_FILTERS: Filters = { fTod: 'all', fSetup: 'all', fTk: 'all', fYr: 'all', fSeen: 'unseen' };
const DEFAULT_PLAN: ExitPlan = { t: 0, s: 0 };

function inPool(t: TradeIndex, f: Filters, a: Answer | undefined, skipped: boolean, inPile: boolean) {
  return (f.fTod === 'all' || t.tod === f.fTod) && (f.fSetup === 'all' || t.setup === f.fSetup) && (f.fTk === 'all' || t.tk === f.fTk) && (f.fYr === 'all' || t.d.slice(0, 4) === f.fYr) &&
    (f.fSeen === 'any' || (f.fSeen === 'unseen' && !a && !skipped) || (f.fSeen === 'skipped' && skipped && !a) ||
      (f.fSeen === 'miss' && inPile)); // 'miss' is the mistakes pile
}

/** One round: guess (side + size) → replay minute by minute → done. */
interface Round { trade: Trade; stage: Stage; step: number; guess: Side | null; size: Size | null; userExit: UserExit | null; review: boolean; pile?: PileStatus; pileN?: number; fromPile?: boolean }

export function App() {
  const [trades, setTrades] = useState<TradeIndex[] | null>(null);
  const [pending, setPending] = useState<TradeIndex | null>(null); // trade whose detail is loading
  const [loadError, setLoadError] = useState(false);
  const [saved, updateSaved] = useSaved();
  const [round, setRound] = useState<Round | null>(null);
  const [pileAll, setPileAll] = useState(false); // drilling the pile: include trades that aren't due yet
  // TRAMA overlay on/off, remembered per browser
  const [showTrama, setShowTramaState] = useState(() => { try { return localStorage.getItem('rsiTrama') !== '0'; } catch { return true; } });
  const setShowTrama = (on: boolean) => { setShowTramaState(on); try { localStorage.setItem('rsiTrama', on ? '1' : '0'); } catch { /* blocked */ } };
  const [showVwap, setShowVwapState] = useState(() => { try { return localStorage.getItem('rsiVwap') !== '0'; } catch { return true; } });
  const setShowVwap = (on: boolean) => { setShowVwapState(on); try { localStorage.setItem('rsiVwap', on ? '1' : '0'); } catch { /* blocked */ } };
  const [series, setSeries] = useState<Series | null>(null);
  const [tf, setTf] = useState(5);
  const [m1, setM1] = useState<Series | null>(null);
  const [m1Avail, setM1Avail] = useState(false);
  const [etf5, setEtf5] = useState<EtfSeries | null>(null); // ETF bars for VWAP
  const [etf1, setEtf1] = useState<EtfSeries | null>(null);
  const [poolSize, setPoolSize] = useState(0);
  const [flashSize, setFlashSize] = useState(false);
  const pendSide = useRef<Side | null>(null); // side picked before a size: answered once the size comes
  const [pendShown, setPendShown] = useState<Side | null>(null);
  const [sessionLosses, setSessionLosses] = useState(0);
  const [overlay, setOverlay] = useState<'history' | 'charts' | 'session' | 'help' | 'flash' | null>(null);
  // first visit: open "How to play" once (remembered per browser)
  useEffect(() => { try { if (!localStorage.getItem('rsiHelpSeen')) setOverlay('help'); } catch { /* storage blocked: skip */ } }, []);
  const closeHelp = () => { try { localStorage.setItem('rsiHelpSeen', '1'); } catch { /* blocked */ } setOverlay(null); };
  const [chartCount, setChartCount] = useState(0);
  const [chartsVersion, setChartsVersion] = useState(0);

  const filters = saved.f || DEFAULT_FILTERS;
  const skips = saved.skips || {};
  const fade = useMemo(() => (trades ? fade4hStat(trades) : undefined), [trades]);
  const plan = saved.plan || DEFAULT_PLAN;
  const byId = useMemo(() => new Map((trades || []).map((t) => [t.id, t])), [trades]);
  // What the chart showed at entry: swing level and when a 5m close broke it, possible divergences.
  const shownTrade = round?.trade;
  const facts = useMemo(() => {
    if (!shownTrade || !series) return { swing: null as number | null, swingBreakM: null as number | null, ready: false };
    const divs = (mins: number) => { const B = aggBars(series, shownTrade.t, mins); return findDivergences(B, rsi(B.c)); };
    const swing = entrySwing(series, shownTrade);
    return { swing, swingBreakM: swingBreakMinute(series, shownTrade, swing), div5: divs(5), div15: divs(15),
      band15: bandStateAt(series, shownTrade.t, 15), trama5: tramaSideAt(series, shownTrade.t, 5), trama15: tramaSideAt(series, shownTrade.t, 15), ready: true };
  }, [shownTrade, series]);

  // The latest round, readable synchronously by handlers (keyboard, tests) between renders.
  const roundRef = useRef<Round | null>(null);
  const setR = useCallback((r: Round | null) => { roundRef.current = r; setRound(r); }, []);

  const refreshCharts = useCallback(() => { countCharts().then(setChartCount); setChartsVersion((v) => v + 1); }, []);
  useEffect(() => { countCharts().then(setChartCount); }, []);
  useEffect(() => { loadTrades().then(setTrades).catch(() => setLoadError(true)); }, []);

  // Load the price bars for the trade on screen.
  const tradeOnScreen = round?.trade;
  useEffect(() => {
    if (!tradeOnScreen) return;
    let live = true;
    setSeries(null);
    loadSeries(tradeOnScreen).then((s) => live && setSeries(s));
    setEtf5(null); setEtf1(null);
    loadEtf(tradeOnScreen).then((e) => live && setEtf5(e));
    setM1(null); setM1Avail(false);
    loadM1Keys().then((keys) => live && setM1Avail(keys.has(m1Key(tradeOnScreen))));
    return () => { live = false; };
  }, [tradeOnScreen]);
  // 1-minute bars: fetched only when that view is chosen; fall back to 5 min where there are none.
  // Split view: the 5-minute pane switches to 1 minute while the trade plays out, where there are 1-minute bars.
  const [layout, setLayout, phone] = useLayout('rsiLayout');
  const [full, toggleFull, setFull] = useFullScreen();
  const splitMain = layout !== 1 && round?.stage === 'replay' && m1Avail ? 1 : 5;
  const wantM1 = layout === 1 ? tf === 1 : splitMain === 1;
  useEffect(() => {
    if (!wantM1 || !tradeOnScreen) return;
    if (!m1Avail) { if (tf === 1) setTf(5); return; }
    let live = true;
    loadM1(tradeOnScreen).then((s) => { if (!live) return; if (s) setM1(s); else { setM1Avail(false); if (tf === 1) setTf(5); } });
    loadEtfM1(tradeOnScreen).then((e) => live && setEtf1(e));
    return () => { live = false; };
  }, [wantM1, tradeOnScreen, m1Avail]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4h / daily candles: one small file per instrument and timeframe, loaded when a chart shows them.
  const htf = useHtf(tradeOnScreen?.ci, layout === 1 ? [tf] : splitPanes(layout, splitMain).flat());

  // Starting a round loads the trade's option prices and messages first (one month file, cached).
  const wanted = useRef<number | null>(null);
  const start = useCallback((ti: TradeIndex, extra?: (t: Trade) => Partial<Round>) => {
    wanted.current = ti.id; setPending(ti); setR(null); setSeries(null); setFlashSize(false); pendSide.current = null; setPendShown(null); window.scrollTo(0, 0);
    loadTrade(ti).then((t) => {
      if (wanted.current !== ti.id) return;
      setPending(null);
      setR({ trade: t, stage: 'guess', step: 0, guess: null, size: null, userExit: null, review: false, ...(extra ? extra(t) : {}) });
    }).catch(() => { if (wanted.current === ti.id) { setPending(null); setLoadError(true); } });
  }, [setR]);

  const next = useCallback((f: Filters = filters, all: boolean = pileAll) => {
    if (!trades) return;
    const pile = saved.pile || {}, now = Date.now();
    // the pile filter shows only trades that are due again (or all of them, when asked)
    let P = trades.filter((t) => inPool(t, f, saved.a[t.id], !!skips[t.id], !!pile[t.id] && (all || isDue(pile[t.id], now))));
    const curId = roundRef.current?.trade.id ?? wanted.current;
    if (P.length > 1 && curId != null) P = P.filter((t) => t.id !== curId);
    setPoolSize(P.length);
    // normal practice: now and then, a pile trade that is due comes back (same ticker/setup/time filters)
    if (f.fSeen === 'unseen') {
      const due = trades.filter((t) => t.id !== curId && isDue(pile[t.id], now) && inPool(t, { ...f, fSeen: 'any' }, undefined, false, false));
      if (due.length && (!P.length || Math.random() < MIX_SHARE)) { start(due[Math.floor(Math.random() * due.length)], () => ({ fromPile: true })); return; }
    }
    if (!P.length) { setR(null); return; }
    start(P[Math.floor(Math.random() * P.length)], f.fSeen === 'miss' ? () => ({ fromPile: true }) : undefined);
  }, [trades, filters, pileAll, saved.a, saved.pile, skips, start, setR]);

  // Progress saved before the mistakes pile existed: everything already missed goes on it, once.
  useEffect(() => { if (!saved.pile) updateSaved((s) => (s.pile ? s : { ...s, pile: seedPile(s.a) })); }, [saved.pile, updateSaved]);
  useEffect(() => { if (trades && !roundRef.current) next(); }, [trades]); // eslint-disable-line react-hooks/exhaustive-deps

  const setFilters = (f: Filters, all = false) => { updateSaved((s) => ({ ...s, f })); setPileAll(all); next(f, all); };
  const setPlan = (p: ExitPlan) => updateSaved((s) => ({ ...s, plan: p }));
  /** Skips are recorded, so they show in History and don't come back as "haven't done". */
  const skip = () => {
    const r = roundRef.current, sess = saved.session;
    const counts = !!(r && r.stage === 'guess' && !r.review);
    if (r && counts) updateSaved((s) => ({ ...s, skips: { ...(s.skips || {}), [r.trade.id]: Date.now() },
      session: s.session && s.session.reps.length < SESSION_LEN ? { ...s.session, reps: [...s.session.reps, { id: r.trade.id, skip: true }] } : s.session }));
    if (counts && sess && sess.reps.length + 1 >= SESSION_LEN) { setOverlay('session'); return; }
    next();
  };
  /** Next trade, or the summary once a session's last trade is done. */
  const goNext = () => { if (saved.session && saved.session.reps.length >= SESSION_LEN) { setOverlay('session'); return; } next(); };
  const startSession = () => { updateSaved((s) => ({ ...s, session: { ts: Date.now(), reps: [] } })); setOverlay(null); next(); };
  const endSession = () => updateSaved((s) => ({ ...s, session: undefined }));
  const patchAnswer = useCallback((id: number, patch: Partial<Answer>) => updateSaved((s) => ({ ...s, a: { ...s.a, [id]: { ...s.a[id], ...patch } as Answer } })), [updateSaved]);

  const pickSize = (size: Size) => {
    const r = roundRef.current; if (!r || r.stage !== 'guess' || !sizeable(r.trade)) return;
    setR({ ...r, size }); setFlashSize(false);
    if (pendSide.current) answer(pendSide.current);
  };

  const answer = (g: Side) => {
    const r = roundRef.current; if (!r || r.stage !== 'guess') return;
    const t = r.trade;
    if (sizeable(t) && !r.size) { pendSide.current = g; setPendShown(g); setFlashSize(true); return; } // answered once a size is picked
    pendSide.current = null; setPendShown(null);
    const prevNote = saved.a[t.id]?.note || '', now = Date.now();
    const wrong = g !== t.r || (sizeable(t) && r.size !== t.setup);
    const res = applyAnswer(saved.pile || seedPile(saved.a), t.id, wrong, now);
    updateSaved((s) => {
      const sk = { ...(s.skips || {}) }; delete sk[t.id]; // answering a skipped trade un-skips it
      const session = s.session && s.session.reps.length < SESSION_LEN && !s.session.reps.some((x) => x.id === t.id)
        ? { ...s.session, reps: [...s.session.reps, { id: t.id, side: g === t.r, size: sizeable(t) ? r.size === t.setup : null, pile: res.status }] } : s.session;
      return { ...s, skips: sk, session, pile: res.pile, cleared: (s.cleared || 0) + (res.cleared ? 1 : 0),
        a: { ...s.a, [t.id]: { g, match: g === t.r, size: r.size, sizeOk: sizeable(t) ? r.size === t.setup : null, ts: now, note: prevNote } } };
    });
    setR({ ...r, stage: 'replay', guess: g, pile: res.status, pileN: res.pile[t.id]?.n });
  };

  /** Moves the replay to `step`, applying an exit if given, and finishes at the close. */
  const moveTo = (r: Round, step: number, exit: UserExit | null) => {
    const t = r.trade, end = step >= maxStep(t), userExit = exit || r.userExit;
    if (exit && !r.review) patchAnswer(t.id, { exit: exit.p, exitM: exit.m, exitWhy: exit.why });
    if (end && !r.review) {
      const closeP = pctAt(t, maxStep(t));
      if (!userExit) patchAnswer(t.id, { exit: closeP });
      if (r.guess && (userExit ? userExit.p : closeP) < 0) setSessionLosses((n) => n + 1);
    }
    setR({ ...r, step, userExit, stage: end ? 'done' : 'replay' });
  };

  const advance = (n: number) => {
    const r = roundRef.current; if (!r || r.stage !== 'replay') return;
    const target = Math.min(maxStep(r.trade), r.step + n);
    const hit = !r.userExit && !r.review ? firstTouch(r.trade, r.step, target, plan, facts.swingBreakM) : null;
    if (hit) moveTo(r, hit.m, { m: hit.m, p: hit.p, why: hit.why });
    else moveTo(r, target, null);
  };

  const sell = () => {
    const r = roundRef.current; if (!r || r.stage !== 'replay' || r.userExit) return;
    moveTo(r, r.step, { m: r.step, p: pctAt(r.trade, r.step), why: 'manual' });
  };

  /** Reopen a past trade from History at its close, without changing what was recorded. */
  const reopen = (id: number) => {
    const t = byId.get(id), a = saved.a[id]; if (!t || !a) return;
    setOverlay(null);
    start(t, (full) => ({ stage: 'done', step: maxStep(full), guess: a.g, size: a.size || null, review: true, userExit: typeof a.exitM === 'number' ? { m: a.exitM, p: a.exit!, why: a.exitWhy } : null }));
  };

  const importAnswers = (incoming: Record<string, Answer>, incomingSkips: Record<string, number> = {}) => {
    let n = 0;
    updateSaved((s) => {
      const a = { ...s.a }, sk = { ...(s.skips || {}) };
      for (const id of Object.keys(incoming)) if (!a[id] || (incoming[id].ts || 0) > (a[id].ts || 0)) { a[id] = incoming[id]; n++; }
      for (const id of Object.keys(incomingSkips)) if (!a[id]) sk[id] = Math.max(sk[id] || 0, incomingSkips[id]);
      // imported misses join the pile (ones already on it keep their progress)
      return { ...s, a, skips: sk, pile: { ...seedPile(incoming), ...(s.pile || seedPile(s.a)) } };
    });
    return n;
  };

  // Keyboard shortcuts (desktop).
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), r = roundRef.current;
    if (k === 'z') { toggleFull(); e.preventDefault(); return; }
    if (overlay === 'flash') return; // the deck handles its own keys
    if (overlay === 'session' && k === 'enter') { startSession(); e.preventDefault(); return; }
    if (e.key === '?') { if (overlay === 'help') closeHelp(); else setOverlay('help'); e.preventDefault(); return; }
    if (k === 'escape') { if (overlay === 'help') closeHelp(); else if (overlay) setOverlay(null); else if (full) setFull(false); return; }
    if (k === 'f' && !overlay) { setOverlay('flash'); e.preventDefault(); return; }
    if (k === 'h') { setOverlay(overlay === 'history' ? null : 'history'); return; }
    if (overlay || !r) return;
    if (r.stage === 'guess') { if (k === 'c') answer('C'); else if (k === 'p') answer('P'); else if (k === 'd') pickSize('Daytrade'); else if (k === 'l') pickSize('Lotto'); else if (k === 'k') skip(); else return; }
    else if (r.stage === 'replay') { if (e.key === 'ArrowRight') advance(e.shiftKey ? 15 : 5); else if (k === 's') sell(); else if (k === 'e') advance(99999); else return; }
    else { if (k === 'enter' || k === 'n' || k === ' ') goNext(); else return; }
    e.preventDefault();
  };
  useEffect(() => { const h = (e: KeyboardEvent) => keys.current(e); document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);

  // Hook for automated browser tests.
  useEffect(() => {
    (window as unknown as { __trainer: unknown }).__trainer = {
      get cur() { return roundRef.current?.trade || null; }, series, get stage() { return roundRef.current?.stage; },
      answer, pickSize, advance, next: () => next(), sell, reopen, importCharts, relevantFor,
    };
  });

  const t = round?.trade;
  const r15 = useMemo(() => (t ? rsiAt(series, t.t, 15) : null), [t, series]);
  const r5 = useMemo(() => (t ? rsiAt(series, t.t, 5) : null), [t, series]);

  if (loadError) return <div style={{ padding: 20 }} className="bad">Could not load the trade data. Check your connection and reload the page.</div>;
  const headTrade: TradeIndex | undefined = t || pending || undefined;
  const loadingMsg = !trades ? "Loading RSI Trader's trades…" : pending ? 'Loading trade…' : undefined;
  return (
    <>
      <Header filters={filters} onFilter={setFilters} answers={saved.a} chartCount={chartCount} onHistory={() => setOverlay('history')} onCharts={() => setOverlay('charts')} inSession={!!saved.session} onSession={startSession} onHelp={() => setOverlay('help')} onFlash={() => setOverlay('flash')} full={full} onFull={toggleFull} />
      {saved.session && <SessionBar session={saved.session} onEnd={() => setOverlay('session')} />}
      <main>
        <div className="leftcol">
        <section className="box">
          <div id="head">
            {headTrade ? <>{round?.fromPile && !round.review && <span className="pill pile-pill" title="A trade you got wrong before, back for another try">From your mistakes pile</span>}<span className="big">{headTrade.tk}</span><span>{fmtDay.format(new Date(headTrade.t * 1000))} · {headTrade.hm} ET</span>{!round?.review && <span className="dim hidemob">{poolSize} trades in this set</span>}</>
              : !trades && <span className="dim">Loading RSI Trader's trades…</span>}
            {full && <span className="headfull"><FullButton full onToggle={toggleFull} label /></span>}
          </div>
          <div className="tf">{layout === 1 && <><span className="tflbl">Chart:</span> <button id="tf1440" className={tf === 1440 ? 'on' : ''} onClick={() => setTf(1440)} title="Daily candles, 18:00 to 18:00 New York">1D</button><button id="tf240" className={tf === 240 ? 'on' : ''} onClick={() => setTf(240)} title="4-hour candles from 18:00 New York, as on TradingView">4h</button><button id="tf15" className={tf === 15 ? 'on' : ''} onClick={() => setTf(15)}><span className="long">15 min</span><span className="short">15m</span></button><button id="tf5" className={tf === 5 ? 'on' : ''} onClick={() => setTf(5)}><span className="long">5 min</span><span className="short">5m</span></button>{m1Avail && <button id="tf1" className={tf === 1 ? 'on' : ''} onClick={() => setTf(1)} title="1-minute bars for timing exits"><span className="long">1 min</span><span className="short">1m</span></button>}</>}
            {!phone && <LayoutSwitch layout={layout} onLayout={setLayout} />}
            <span className="tfnote">RSI 14 with Bollinger Bands on the RSI (34-bar median, 2σ). Tap or hover the chart to read a candle.</span>
            <span className="legend"><button className="tr" aria-pressed={showTrama} onClick={() => setShowTrama(!showTrama)} title="Show or hide TRAMA (length 34)">━ TRAMA 34</button>{(layout !== 1 ? etf5 : tf === 1 ? etf1 : etf5) && (layout !== 1 || tf < 240) && <button className="vw" aria-pressed={showVwap} onClick={() => setShowVwap(!showVwap)} title={"Session VWAP from 09:30, from " + t?.tk + " bars with full-market volume"}>━ VWAP</button>}</span></div>
          {layout !== 1 ? <ChartGrid layout={layout} main={splitMain} htf={htf} showTrama={showTrama} showVwap={showVwap} trade={t || null} message={loadingMsg}
            seriesFor={(f) => (f === 1 ? m1 : series)} etfFor={(f) => (f === 1 ? etf1 : etf5)} divsFor={(f) => (f === 5 ? facts.div5 : f === 15 ? facts.div15 : undefined)}
            step={round?.step || 0} stage={round?.stage || 'guess'} userExit={round?.userExit || null} swing={facts.swing} />
          : <Chart htf={htf[tf] || null} showTrama={showTrama} showVwap={showVwap} etf={tf === 1 ? etf1 : etf5} trade={t || null} message={loadingMsg} series={tf === 1 ? m1 : series} step={round?.step || 0} tf={tf} stage={round?.stage || 'guess'} userExit={round?.userExit || null}
            swing={facts.swing} divs={tf === 5 ? facts.div5 : tf === 15 ? facts.div15 : undefined} />}
        </section>
        {round && t && round.stage === 'done' && (<Results trade={t} facts={facts} fade={fade} guess={round.guess} size={round.size} userExit={round.userExit} answer={saved.a[t.id]} review={round.review} r15={r15}
                sessionLosses={sessionLosses} chartsVersion={chartsVersion} onNote={(note) => saved.a[t.id] && patchAnswer(t.id, { note })} onLoadCharts={() => setOverlay('charts')} onChartSaved={() => countCharts().then(setChartCount)} />)}
        </div>
        <aside className={round ? 'stage-' + round.stage : ''}>
          {round && t ? (
            <>
              <ActionBar pile={round.review ? undefined : round.pile} pileN={round.pileN} trade={t} stage={round.stage} step={round.step} guess={round.guess} size={round.size} userExit={round.userExit} review={round.review}
                flashSize={flashSize} pendSide={pendShown} plan={plan} tf={tf} onPlan={setPlan} onSize={pickSize} onAnswer={answer} onSkip={skip} onAdvance={advance} onSell={sell} onNext={goNext} />
              {round.stage !== 'guess' && <TradePanel key={t.id} trade={t} step={round.step} stage={round.stage} />}
              {round.stage === 'done' && <Journal trade={t} answer={saved.a[t.id]} review={round.review} sessionLosses={sessionLosses} chartsVersion={chartsVersion}
                onNote={(note) => saved.a[t.id] && patchAnswer(t.id, { note })} onLoadCharts={() => setOverlay('charts')} onChartSaved={() => countCharts().then(setChartCount)} />}

              <BiasPanel b4={t.b4} bd={t.bd} r15={r15} r5={r5} loading={!series} fade={fade} />
            </>
          ) : !trades || pending ? (
            <div className="box" id="loadingBox"><h3>{!trades ? "Loading RSI Trader's trades…" : 'Loading trade…'}</h3><div className="small">{!trades ? 'About 200 KB. The first trade appears in a moment.' : 'Fetching his messages and the option prices for this day.'}</div></div>
          ) : (
            <div className="box" id="emptyBox">{filters.fSeen === 'miss' && !Object.keys(saved.pile || {}).length ? <>Your mistakes pile is empty: nothing to redo. Set "Show" to "Trades I haven't done" for new ones.</>
              : filters.fSeen === 'miss' && !pileAll ? (() => { const w = nextDue(saved.pile || {}, Date.now()); return <>Nothing on your mistakes pile is due yet{w ? <>: the next one is {dueText(w, Date.now())}</> : null}. Trades come back a day after a miss, so they're a real test of memory.
                  <div className="row"><button className="primary" onClick={() => setFilters(filters, true)}>Drill them anyway ({Object.keys(saved.pile || {}).length})</button></div></>; })()
              : <>No trades match these filters. Change a filter above, or set "Show" to "Any trade".</>}</div>
          )}
        </aside>
      </main>
      {overlay === 'history' && trades && <History trades={byId} answers={saved.a} skips={skips} pile={saved.pile || {}} cleared={saved.cleared || 0} onDrill={(all) => { setOverlay(null); setFilters({ ...DEFAULT_FILTERS, fSeen: 'miss' }, all); }} onClose={() => setOverlay(null)} onOpen={reopen} onImport={importAnswers} />}
      {overlay === 'session' && saved.session && trades && <SessionSummary session={saved.session} answers={saved.a} trades={byId}
        pileDue={Object.values(saved.pile || {}).filter((e) => isDue(e, Date.now())).length}
        onNew={startSession} onDone={() => { endSession(); setOverlay(null); if (!roundRef.current || roundRef.current.stage === 'done') next(); }}
        onPile={() => { endSession(); setOverlay(null); setFilters({ ...DEFAULT_FILTERS, fSeen: 'miss' }); }}
        onOpen={(id) => reopen(id)} />}
      {overlay === 'help' && <Help onClose={closeHelp} />}
      {overlay === 'flash' && trades && <Flashcards full={full} onFull={toggleFull} trades={trades} saved={saved} update={updateSaved} filters={filters} fade={fade}
        showTrama={showTrama} showVwap={showVwap} onTrama={setShowTrama} onVwap={setShowVwap} onClose={() => setOverlay(null)} />}
      {overlay === 'charts' && <ChartsDialog onClose={() => setOverlay(null)} onChanged={refreshCharts} />}
    </>
  );
}
