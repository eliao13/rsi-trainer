"""Monthly data update, in one command: new Divergence Den trades, prices, option paths, VWAP.

    python scripts/update_data.py [EXPORT.json ...] [--data DIR] [--to YYYY-MM-DD] [--no-download] [--no-etf] [--no-tests]

EXPORT.json  Discord exports of his Divergence Den "bears-ideas" channel. Each is copied into the data
             repo's divergence-den/ (named by the dates it covers); every export there is used, and
             overlapping exports are fine. With none, the update reruns on what's already there.
--data DIR   the private rsi-trainer-data checkout (default: ../rsi-trainer-data, or $RSI_DATA)
--to DAY     last day of prices to download (default: yesterday, New York time)

Steps:
 1. Parse every export into trades and events, appended to the Tailored Trades history (ids from 3349).
 2. Download the Dukascopy 1-minute bars missing since the last day in the data repo's zips, appending
    each day to raw/dukascopy_<INST>_<YEAR>_1min.zip. Safe to stop and rerun: it resumes.
 3. Price every trade's option path (the data repo's backtest.py).
 4. Rebuild public/data (build_data.py, then its 1-minute bars).
 5. Fetch the SPY/QQQ/IWM bars for VWAP (scripts/fetch_etf_bars.py; needs Alpaca keys, see README).
 6. Run the tests and a production build.
Then it prints what changed. Nothing is committed: review the summary, then commit and push both repos.
"""
import argparse, collections, csv, datetime as dt, glob, json, os, shutil, subprocess, sys, time, urllib.error, urllib.request, zipfile
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import parse_divergence_den as pdd  # noqa: E402

ET = ZoneInfo('America/New_York')
INSTS = ['USA500IDXUSD', 'USATECHIDXUSD', 'USSC2000IDXUSD', 'SPYUSUSD', 'QQQUSUSD', 'IWMUSUSD']
FIRST_DD_ID = 3349  # Divergence Den trades continue after the Tailored Trades ids
URL = 'https://datafeed.dukascopy.com/datafeed/{inst}/{y}/{m:02d}/{d:02d}/BID_candles_min_1.bi5'  # month is 0-based
UA = {'User-Agent': 'Mozilla/5.0 (rsi-trainer data update)'}


def step(n, text):
    print(f'\n== {n}. {text}', flush=True)


def run(*cmd, cwd=REPO):
    print('$', ' '.join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True)


def read_index():
    p = os.path.join(REPO, 'public', 'data', 'trades_index.js')
    if not os.path.exists(p):
        return {}
    src = open(p, encoding='utf-8').read()
    return {t['id']: t for t in json.loads(src[src.index('=') + 1:].rstrip().rstrip(';'))}


# ---------- 1. exports -> trades ----------
def add_exports(data, paths):
    dd = os.path.join(data, 'divergence-den')
    os.makedirs(dd, exist_ok=True)
    for p in paths:
        a, b = pdd.export_span(p)
        if not a:
            print('  skipped (no messages):', p); continue
        dst = os.path.join(dd, f'{a}_to_{b}.json')
        if os.path.exists(dst) and open(dst, 'rb').read() == open(p, 'rb').read():
            print('  already there:', os.path.basename(dst)); continue
        if os.path.exists(dst):
            dst = dst[:-5] + time.strftime('_%Y%m%d%H%M%S') + '.json'
        shutil.copyfile(p, dst)
        print('  added', os.path.basename(dst))
    return sorted(glob.glob(os.path.join(dd, '*.json')))


def workspace(data, exports):
    """The folder layout build_data.py and backtest.py expect, built in <data>/.work."""
    w = os.path.join(data, '.work')
    shutil.rmtree(w, ignore_errors=True)
    os.makedirs(os.path.join(w, 'bear-backtest'))
    os.makedirs(os.path.join(w, 'divergence-den'))
    os.symlink(os.path.abspath(os.path.join(data, 'raw')), os.path.join(w, 'bear-backtest', 'raw'))
    shutil.copyfile(os.path.join(data, 'backtest.py'), os.path.join(w, 'bear-backtest', 'backtest.py'))
    for f in ('bear-ideas_trades_with_charts.csv', 'bear-ideas_alert_events.csv'):
        shutil.copyfile(os.path.join(data, 'tailored-trades', f), os.path.join(w, f))
    ev = pdd.parse(exports)
    pdd.write(os.path.join(w, 'divergence-den', 'divergence-den_alert_events.csv'), ev)
    print(f'  {len(exports)} export(s): {len(ev)} messages, {sum(e["type"] == "entry" for e in ev)} entries')
    return w


# ---------- 2. Dukascopy prices ----------
def last_day(raw, inst):
    best = None
    for z in glob.glob(os.path.join(raw, f'dukascopy_{inst}_*_1min.zip')):
        for n in zipfile.ZipFile(z).namelist():
            d = dt.date.fromisoformat(n.split('/')[-1][:10])
            best = d if best is None or d > best else best
    return best


def fetch_day(inst, d, tries=15):
    url = URL.format(inst=inst, y=d.year, m=d.month - 1, d=d.day)
    for a in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return b''
            err = f'HTTP {e.code}'
        except Exception as e:  # timeouts, resets: Dukascopy is flaky, so retry with growing waits
            err = type(e).__name__
        wait = min(60, 3 + 4 * a)
        print(f'  {inst} {d} {err}, retry {a + 1} in {wait}s', flush=True)
        time.sleep(wait)
    raise SystemExit(f'Dukascopy kept failing for {inst} {d}. Run the same command again later: it resumes where it stopped.')


def download(raw, end):
    got, empty, first_new = collections.Counter(), [], None
    for inst in INSTS:
        last = last_day(raw, inst)
        if last is None:
            raise SystemExit(f'No price zips for {inst} in {raw}.')
        d = last + dt.timedelta(days=1)
        while d <= end:
            if d.weekday() < 5:
                data = fetch_day(inst, d)
                if data:
                    with zipfile.ZipFile(os.path.join(raw, f'dukascopy_{inst}_{d.year}_1min.zip'), 'a') as z:
                        z.writestr(f'{inst}/{d.isoformat()}.bi5', data)
                    got[inst] += 1
                    first_new = d if first_new is None or d < first_new else first_new
                else:
                    empty.append(f'{inst} {d}')
                time.sleep(0.4)
            d += dt.timedelta(days=1)
        print(f'  {inst}: {got[inst]} new day(s), now to {last_day(raw, inst)}', flush=True)
    if empty:
        print('  no data (market holiday, or not published yet):', ', '.join(empty))
    return first_new


# ---------- summary ----------
def summary(before, after, work):
    new = [after[i] for i in sorted(set(after) - set(before))]
    gone = sorted(set(before) - set(after))
    print(f'\n== Summary\n  trades in the app: {len(before)} -> {len(after)}')
    if new:
        print(f'  new: {len(new)}, {new[0]["d"]} to {new[-1]["d"]}; by ticker {dict(collections.Counter(t["tk"] for t in new))}; '
              f'by setup {dict(collections.Counter(t["setup"] for t in new))}')
    if gone:
        print(f'  no longer in the app: {len(gone)} (ids {gone[:10]}{"…" if len(gone) > 10 else ""})')
    bt = list(csv.DictReader(open(os.path.join(work, 'bear-backtest', 'backtest_trades.csv'), encoding='utf-8-sig')))
    left = collections.Counter((x['status'], x.get('ticker', '')) for x in bt if int(x['trade_id']) >= FIRST_DD_ID and x['status'] != 'priced')
    if left:
        print('  Divergence Den trades left out:', ', '.join(f'{n} {s}{" (" + tk + ")" if tk else ""}' for (s, tk), n in sorted(left.items())))
    print('  prices end:', ', '.join(f'{i} {last_day(os.path.join(work, "bear-backtest", "raw"), i)}' for i in INSTS))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('exports', nargs='*')
    ap.add_argument('--data', default=os.environ.get('RSI_DATA') or os.path.join(os.path.dirname(REPO), 'rsi-trainer-data'))
    ap.add_argument('--to', type=dt.date.fromisoformat, default=dt.datetime.now(ET).date() - dt.timedelta(days=1))
    ap.add_argument('--no-download', action='store_true')
    ap.add_argument('--no-etf', action='store_true')
    ap.add_argument('--no-tests', action='store_true')
    a = ap.parse_args()
    data = os.path.abspath(a.data)
    for need in ('raw', 'tailored-trades', 'backtest.py'):
        if not os.path.exists(os.path.join(data, need)):
            raise SystemExit(f'{data} has no {need}: point --data at the rsi-trainer-data checkout.')
    py = sys.executable
    before = read_index()

    step(1, "Divergence Den trades")
    exports = add_exports(data, a.exports)
    work = workspace(data, exports)
    run(py, os.path.join(HERE, 'import_divergence_den.py'), work)

    step(2, f'Prices from Dukascopy, up to {a.to}')
    first_new = None if a.no_download else download(os.path.join(data, 'raw'), a.to)

    step(3, 'Option prices for every trade')
    run(py, os.path.join(work, 'bear-backtest', 'backtest.py'), cwd=work)

    step(4, "The app's data")
    run(py, 'build_data.py', '--raw', work)
    run(py, 'build_data.py', '--raw', work, '--m1-only')
    after = read_index()

    if not a.no_etf:
        step(5, 'SPY/QQQ/IWM bars for VWAP')
        new_days = [after[i]['d'] for i in set(after) - set(before)]
        since = min([d.isoformat() for d in [first_new] if d] + new_days, default=None)
        run(py, os.path.join('scripts', 'fetch_etf_bars.py'), *(['--since', since[:7]] if since else []))
        run(py, os.path.join('scripts', 'fetch_etf_bars.py'), '--m1')

    if not a.no_tests:
        step(6, 'Tests and build')
        run('npx', 'vitest', 'run')
        run('npm', 'run', 'build')

    summary(before, after, work)
    print('\nNext: check a few new trades in the app (npm run dev), then commit and push')
    print(f'  {data}  (new price days, new exports)')
    print(f'  {REPO}  (public/data, plus a version bump and CHANGELOG entry)')


if __name__ == '__main__':
    main()
