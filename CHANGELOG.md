# Changelog

The version and build are shown next to the title (e.g. `v2.3.0 · a0ad476`) and in History. Quote both when reporting a bug.

## 2.21.0
- IWM trades now use the US2000 (Russell 2000 index) chart, like SPY on SPX500 and QQQ on NDQ100. It trades around the clock, so the charts show overnight moves and the 4h and daily candles start at 18:00 New York. The 4h and daily RSI at entry for IWM trades was recalculated from US2000, so some readings moved. Option results are unchanged: they still come from IWM itself, and VWAP still uses IWM's volume

## 2.20.0
- Full screen (the corner-arrows button in the header, or Z): hides the header and filters, and the browser's own bars on desktop, Android and iPad, so the chart gets the room. Esc or the Exit button next to the trade's name leaves. Works in Flashcards too
- Add to Home Screen: the trainer now has an icon and opens without the browser's bars when started from the home screen. On iPhone this is the way to get full screen, since Safari won't hide its bars for a website
- Phones show shorter timeframe labels (15m, 5m, 1m) so the row fits on one line

## 2.19.0
- Split charts: next to the timeframe buttons, pick 1, 3 or 4 charts. 3 shows 4h and 15m on top with 5m below; 4 shows 1D, 4h, 15m and 5m. In the game the 5m pane switches to 1 minute while you play the trade out. The game and Flashcards remember their own choice; phones always show one chart
- Timeframe buttons now run from highest to lowest: 1D, 4h, 15 min, 5 min, 1 min
- Calls/Puts and Daytrade/Lotto can be picked in either order: pick a side first and it's answered as soon as you pick the size
- Bigger text on the chart labels and in the Flashcards answer panel

## 2.18.0
- 4h and daily charts (the 4h and 1D buttons, in the game and in Flashcards): candles from 18:00 New York like TradingView's CFD charts (09:30 for IWM), with TRAMA 34 and the RSI bands, about 25 trading days of 4h and 5 months of daily. Up to entry, the last candle is still forming, built only from what had printed; after you answer they run to the close
- Matches the "RSI at entry" panel: completed candles are identical; the forming candle can differ slightly because the chart uses whole 5-minute bars

## 2.17.0
- Flashcards (the F key, or Flashcards / Cards in the header): 20 quick calls on RSI Trader's entries with no replay. The front shows the 5m chart at his entry (TRAMA, VWAP, 15 min view) and the 4h and daily bias; flip to see what he took, his first trim, the best and the close, and his reasons
- Cards use your Ticker, Setup, Entry time and Year filters, put trades you haven't played first, and mix in due mistakes-pile trades. Misses go on the same pile; right answers move pile trades toward clearing
- A card you hadn't played before is saved to History as "card" (no exit); an answer from the full game is never overwritten

## 2.16.0
- 53 new trades from RSI Trader's Divergence Den server, Nov 10–30, 2026 (SPY, QQQ, SPX, IWM; his TSLA and NVDA calls aren't covered). 2,777 trades in all
- Index prices and 1-minute charts through Dec 1, 2026; 4h and daily RSI bias, SPY/QQQ/IWM VWAP updated to match

## 2.15.0
- "How to play": opens on a first visit, then from the ? button in the header or the ? key. Four steps: make the call (size and side), read it his way (4h bias, the RSI bands, divergence, TRAMA and VWAP), play it out, review (mistakes pile, sessions)
- Every keyboard shortcut in one list, grouped by screen

## 2.14.0
Checked against RSI Trader's own teaching (the June and September refreshers, his live streams and the playbook):
- 15m band lesson now reads the band's shape: RSI outside an expanding band is a strong trend he doesn't fade; outside a flat or curling band is his "discount" / "expensive" zone, where he looks for the turn
- New lesson line on TRAMA, his trend line: calls want price above the 5m and 15m TRAMA, puts below; on the wrong side, TRAMA is the first target until price closes through it. TRAMA is in the checklist too
- 4h rule worded as he teaches it: don't fight a 4h RSI outside its bands until it's back inside and the bands flatten
- The rule-based exit says it's simplified and gives his actual plan (20% at the first level, 40% at the second then stop to break-even, 20–30%, about 10% runners)

## 2.13.0
- Chart: your hold is a soft blue band from the entry to your exit (or the close if you held), growing as the replay plays
- At review, an amber strip under the price shows how long RSI Trader held (entry to when he said he was out, or his last trim); a small legend sits by the zoom buttons
- Chart: a date label no longer prints over the previous one when two days start close together

## 2.12.0
- 20-trade sessions: the Session button starts one; a strip under the header shows "REP 7 / 20" and one cell per trade (right, missed, skipped, current); End finishes early
- After the 20th trade, a summary: your score, the deck of cards (tap one to review it, "Next trade" comes back), side, size and average exit, what happened on the mistakes pile, and one thing to work on, picked from your most common miss that session
- New session (Enter), Drill the pile, or Back to practice from the summary; a session in progress survives a reload

## 2.11.0
- Mistakes pile is spaced out: a missed trade comes back a day later, then three days after a right answer; two rights in a row clear it, a miss starts it over
- Due pile trades turn up in normal practice (about one in four new trades while any are due), marked "From your mistakes pile"
- "Show: Mistakes pile" drills only the due ones; when none are due it says when the next one is back and offers "Drill them anyway"
- History shows when each pile trade is back ("due now", "back in 3 days")

## 2.10.2
- Bold words inside sentences (the takeaway, the result line, notes) use the normal text font; only numbers and contracts are monospace
- README: an "Updating the data" section with the VWAP fetch steps; RSI Trader naming throughout
- `scripts/fetch_etf_bars.py` can read Alpaca keys from `ALPACA_KEY_ID` / `ALPACA_SECRET`

## 2.10.1
- Chart: the "Entry" label drops a line instead of running into the instrument label when the entry is near the left edge
- Chart: the instrument label has a dark backing, so the swing-stop line passes behind it

## 2.10.0
- Review chart: drag (or swipe) to scroll back through earlier bars, zoom with the mouse wheel, pinch or the −/+ buttons, double-click or "Reset view" to return
- Only after the trade ends, so nothing ahead of the replay is shown; the last-price tag hides while scrolled back

## 2.9.0
- Mistakes pile: trades you get wrong (side, or size where he labelled it) come back until you get them right twice in a row; a miss on a retry starts the count again
- "Show: Mistakes pile" (replaces "Ones I got wrong") drills it; History lists the pile with progress and a "Drill the pile" button (X)
- The result line says when a trade joins, moves along or clears the pile
- Trades you'd already missed, and misses in imported progress, are added to the pile

## 2.8.0
- Phones: shorter header (version moved to History), no extra rule above the chart, timeframes and the TRAMA/VWAP toggles on one line
- Replay: Sell is outlined in blue so it stands out from the time steps
- Wide screens: the header's contents line up with the page instead of running to the window edges
- History: "No trades yet" has the same side spacing as the rest of the page

## 2.7.0
- History in the Desk layout: headline numbers (played, side match, size match, your average exit, sold below his first trim)
- Trade table with All / Missed / Against 4h / Lotto filters, a 4h-bias column and tinted misses; ↑ ↓ to move, Enter or tap opens the review
- Hit rate by situation (with or against the 4h bias, Daytrade or Lotto, time of day) with a 50% tick
- List of missed trades with what differed; skipped trades, version info and export/import kept

## 2.6.0
- Review screen in the Desk layout: "Your calls vs RSI Trader" (side, size and exit side by side, with ✓/✗)
- "Exits · same entry, different rules": your exit, his posted trims, the rule-based exit, the chart stop, the best possible (hindsight) and holding to the close, each with a bar from a shared zero line
- Same numbers and notes as before; on phones the descriptions hide so the bars fit

## 2.5.1
- Dropdown lists (filters, exit plan) are dark with readable text instead of light grey on white

## 2.5.0
- New look ("Desk"): graphite background, IBM Plex fonts, hairline panels instead of rounded cards, keycap-style buttons, one amber accent
- Candles are hollow blue going up and solid orange going down (readable with red-green colour blindness); calls are blue, puts orange
- TRAMA (length 34, RSI Trader's setting, same maths as the TradingView script) on every timeframe, with an on/off toggle
- VWAP on the 1, 5 and 15-minute charts, built like TradingView's default (session from 09:30, hlc3 x volume) from real SPY/QQQ/IWM bars with full-market volume, and placed on the chart's index prices; on/off toggle

## 2.4.2
- Renamed: the app is now "RSI Trainer", and the trader is "RSI Trader" throughout (saved progress and loaded charts carry over)

## 2.4.1
- Trim posts like "TRIMMM!" or a bare "TRIM!" count in Bear's result
- Bear's exit is read from his messages ("close it out here", "all out", "taking full profit", "stopped out"), so "Best the option reached" says when the peak came after he was out, even with no trims posted
- The "Sold" label moves aside when it would cover the "swing stop" label
- Desktop: the chart height is measured from where it starts on the page, so the gap below it is the same at every window size (and large monitors fill up to 1400px)
- While playing, the chart's right edge is labelled with its time (e.g. "12:00 →")

## 2.4.0
- Desktop: the chart sizes to the window instead of a fixed 560px, so there's no empty space under it while playing
- While playing, the chart shows one hour past the replay cursor (growing as you step) instead of a mostly empty rest of day; the full day appears at review
- Review: "How it played out" sits under the chart; your journal and Bear's chart screenshot sit beside his messages, so the two columns balance
- "How it played out": explanations sit on their own full-width line under each number instead of ragged right-aligned text
- Tablets (701–1000px): answer bar pinned to the bottom, filters behind the Filters button, chart sized to the screen
- Replay controls stay on one row on desktop

## 2.3.0
- Version and build shown in the header and History, and included in progress exports
- Clicking Calls or Puts before picking a size now says "Pick Daytrade or Lotto first" until you do
- Rule-based exit trims half at Bear's own first trim for that trade (his +23% median when he posted none) and shows the arithmetic
- Trim posts without a % (e.g. "Trimming to runners here") count in Bear's result
- "Best the option reached" says when the peak came after his last post
- Divergence and swing-stop labels moved off the price action

## 2.2.0
- Bear's posted result comes first; model numbers grouped as estimates, with a "Model vs Bear" note when they disagree
- Swing stop ignores the candle Bear entered in
- 4h band rule shown with how often he actually went against it (~70%)
- Faster first load: trade index plus per-month detail and bar files; loading state instead of an empty chart
- "You sold" marker shows time and result; exit plan shown before every round with Change / Clear
- Swing and note trades say size isn't graded; skips are recorded, counted and filterable

## 2.1.0
- Swing-break stop, possible divergence markers, optional 1-minute chart
- Fixes for long links and header stats overflowing phone screens

## 2.0.0
- Rebuilt in React + TypeScript with tests, deployed by GitHub Actions
