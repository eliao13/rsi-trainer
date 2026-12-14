"""Adds RSI Trader's Divergence Den alerts (his server since Nov 10, 2026) to the trade and event
exports the build reads, in the same columns as the Tailored Trades export.

    python scripts/import_divergence_den.py RAW_DIR

RAW_DIR holds bear-ideas_trades_with_charts.csv, bear-ideas_alert_events.csv and divergence-den/
(divergence-den_alert_events.csv from parse_dd.py). Both CSVs are rewritten with the new rows
appended (Divergence Den rows from an earlier run are replaced, so it is safe to run again).

Trade ids continue after the last Tailored Trades id. Trims and updates are linked to a trade the
way parse_dd.py does: by the contract they name, else the latest trade that day whose ticker the
message mentions. Setups "LOTTO:" become "Lotto". An expiry earlier than the entry day (a typo in
his post) is read as the entry day.
"""
import csv, os, re, sys
from datetime import datetime, date

raw = sys.argv[1]
TR = os.path.join(raw, 'bear-ideas_trades_with_charts.csv')
EV = os.path.join(raw, 'bear-ideas_alert_events.csv')
DD = os.path.join(raw, 'divergence-den', 'divergence-den_alert_events.csv')
TAG = 'DD:'  # marks rows this script added (in entry_message_id / message_id)

def read(p):
    with open(p, encoding='utf-8-sig') as f:
        r = csv.DictReader(f); return r.fieldnames, list(r)

tcols, trades = read(TR)
ecols, events = read(EV)
trades = [t for t in trades if not t['entry_message_id'].startswith(TAG)]
events = [e for e in events if not e['message_id'].startswith(TAG)]
next_id = max(int(t['trade_id']) for t in trades) + 1
_, dd = read(DD)

def pct_of(x):
    p = [int(v) for v in x['pcts'].split(';') if v]
    return p[-1] if p else None

new_t, new_e, open_ = [], [], {}
for x in sorted(dd, key=lambda r: r['time_utc']):
    when = x['time_utc']; day = when[:10]
    if x['type'] == 'entry':
        d0 = date.fromisoformat(day)
        m, dd_ = (int(v) for v in x['exp'].split('/'))
        exp = date(d0.year, m, dd_)
        if (d0 - exp).days > 180: exp = date(d0.year + 1, m, dd_)  # posted in late December for a January expiry
        if exp < d0: exp = d0  # typo in his post (e.g. "11/23" on Nov 24)
        setup = 'Lotto' if x['head'].upper().startswith('LOTTO') else x['head'].rstrip(':') or 'Daytrade'
        strike = x['strike'].rstrip('0').rstrip('.') if '.' in x['strike'] else x['strike']
        t = {c: '' for c in tcols}
        t.update(trade_id=str(next_id), entry_time_utc=when, setup=setup, ticker=x['ticker'], right=x['right'], strike=strike,
                 expiry=exp.isoformat(), contract=f"{x['ticker']} {exp.isoformat()} {strike}{x['right']}", entry_price=x['entry'],
                 trims='0', updates='0', entry_message_id=TAG + x['id'])
        t['_key'] = f"{x['ticker']} {x['exp']} {x['strike']}{x['right']}"; t['_pcts'] = []; t['_trims'] = []
        next_id += 1; new_t.append(t); open_[t['_key']] = t
        e = {c: '' for c in ecols}
        e.update(message_id=TAG + x['id'], time_utc=when, type='entry', setup=setup, ticker=x['ticker'], right=x['right'], strike=strike,
                 expiry=exp.isoformat(), contract=t['contract'], price=x['entry'], trade_id=t['trade_id'], text=x['text'])
        new_e.append(e); continue
    if x['type'] not in ('trim', 'update', 'close'): continue
    t = open_.get(f"{x['ticker']} {x['exp']} {x['strike']}{x['right']}") if x['ticker'] else None
    if not t:
        up = x['text'].upper()
        for k in reversed(new_t):
            if k['entry_time_utc'][:10] == day and (k['ticker'] in up or (k['ticker'] in ('SPY', 'SPX') and 'SPX' in up)): t = k; break
    p = pct_of(x)
    kind = 'trim' if x['type'] == 'trim' else 'update' if p is not None else 'note'
    e = {c: '' for c in ecols}
    e.update(message_id=TAG + x['id'], time_utc=when, type=kind, text=x['text'])
    if t:
        e.update(ticker=t['ticker'], right=t['right'], strike=t['strike'], expiry=t['expiry'], trade_id=t['trade_id'])
        if kind != 'note': e['contract'] = t['contract']
        if p is not None and kind != 'note':
            e['pct'] = str(p); t['_pcts'].append(p)
            if kind == 'trim': t['_trims'].append(p); t['trims'] = str(int(t['trims']) + 1)
            else: t['updates'] = str(int(t['updates']) + 1)
            t['last_event_time_utc'] = when
    new_e.append(e)

for t in new_t:
    tr, ps = t.pop('_trims'), t.pop('_pcts'); t.pop('_key')
    if tr: t.update(first_trim_pct=str(tr[0]), max_trim_pct=str(max(tr)), last_trim_pct=str(tr[-1]), trim_pcts=' | '.join(map(str, tr)))
    if ps: t.update(best_pct=str(max(ps)), last_pct=str(ps[-1]))
    best = max(ps) if ps else 0
    t['outcome'] = ('1_trimmed_100pct_plus' if tr and best >= 100 else '2_trimmed_under_100pct' if tr
                    else '2b_green_update_no_trim' if best > 0 else '5_no_follow_up')

def write(p, cols, rows):
    with open(p, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rows)

write(TR, tcols, trades + new_t)
write(EV, ecols, events + new_e)
print('added', len(new_t), 'trades (ids', new_t[0]['trade_id'], '-', new_t[-1]['trade_id'], ') and', len(new_e), 'events')
from collections import Counter
print('tickers', Counter(t['ticker'] for t in new_t), 'setups', Counter(t['setup'] for t in new_t))
print('outcomes', Counter(t['outcome'] for t in new_t))
