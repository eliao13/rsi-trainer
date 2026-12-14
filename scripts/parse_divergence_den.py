"""Reads Discord exports of RSI Trader's Divergence Den "bears-ideas" channel (JSON: a list of messages
with id, time, author, content, embed, imgs) into one event per message, the rows that
import_divergence_den.py reads.

    python scripts/parse_divergence_den.py OUT.csv EXPORT.json [EXPORT.json ...]

Exports may overlap: a message in two files is kept once. Each event: id, time_utc, author (bot or
Bearish), type (entry, trim, close, update, empty), head (first line, e.g. "Daytrade:"), the contract
it names (ticker, exp m/d, strike, right), entry price, pcts (every "NN%" in the text) and the text.
"""
import csv, json, re, sys

DISC = 'These are ONLY my opinions'
FIELDS = ['id', 'time_utc', 'author', 'type', 'head', 'ticker', 'exp', 'strike', 'right', 'entry', 'pcts', 'text', 'imgs']


def clean(e):
    e = e.split(' | ')[0]; e = e.split(DISC)[0]; e = re.sub(r'Discord: bearish\.? •.*', '', e)
    return e.strip()


def event(m):
    bot = m['author'].startswith("Bear's Ideas")
    txt = clean(m['embed']) if bot and m['embed'] else m['content'].replace("@Bear's Ideas", '').strip()
    head = txt.split('\n')[0].strip() if txt else ''
    c = re.search(r'Contract:\s*\$?([A-Z]+)\s+(\d{1,2}/\d{1,2})\s+([\d.]+)\s*([CP])', txt)
    e = re.search(r'Entry:\s*@?\s*\$?([\d.]+)', txt)
    pct = [int(x) for x in re.findall(r'(\d{1,4})\s*%', txt)]
    typ = ('entry' if (c and e and 'Trim' not in head and 'Exit' not in head and 'Close' not in head)
           else 'trim' if re.search(r'trim', txt, re.I)
           else 'close' if re.search(r'clos|exit|stopp?ed|cut', txt, re.I)
           else 'update' if txt else 'empty')
    return dict(id=m['id'], time_utc=m['time'], author='bot' if bot else 'Bearish', type=typ, head=head,
                ticker=c.group(1) if c else '', exp=c.group(2) if c else '', strike=c.group(3) if c else '', right=c.group(4) if c else '',
                entry=e.group(1) if e else '', pcts=';'.join(map(str, pct)), text=txt.replace('\n', ' / ')[:600], imgs=len(m.get('imgs') or []))


def parse(paths):
    """Events from all exports, one per message id, oldest first."""
    seen = {}
    for p in paths:
        with open(p, encoding='utf-8') as f:
            for m in json.load(f):
                seen[m['id']] = m
    return sorted((event(m) for m in seen.values()), key=lambda x: (x['time_utc'], x['id']))


def export_span(path):
    """(first day, last day) of the messages in one export, as YYYY-MM-DD."""
    with open(path, encoding='utf-8') as f:
        t = sorted(m['time'][:10] for m in json.load(f))
    return (t[0], t[-1]) if t else (None, None)


def write(out, events):
    with open(out, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=FIELDS); w.writeheader(); w.writerows(events)


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    ev = parse(sys.argv[2:])
    write(sys.argv[1], ev)
    print(len(ev), 'events,', sum(e['type'] == 'entry' for e in ev), 'entries')
