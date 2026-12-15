/** "How to play" and the keyboard shortcuts. Opens by itself on a first visit, then from "?" (button or key). */
const K = ({ k }: { k: string }) => <kbd>{k}</kbd>;

const SHORTCUTS: [string, [string[], string][]][] = [
  ['Anywhere', [[['?'], 'This help'], [['H'], 'History'], [['F'], 'Flashcards: quick calls, no replay'], [['Z'], 'Full screen on or off'], [['Esc'], 'Close History, help or a summary']]],
  ['The question', [[['D'], 'Size: Daytrade'], [['L'], 'Size: Lotto'], [['C'], 'Calls'], [['P'], 'Puts'], [['K'], 'Skip this trade']]],
  ['The replay', [[['→'], 'Forward 5 minutes'], [['Shift', '→'], 'Forward 15 minutes'], [['S'], 'Sell here'], [['E'], 'Jump to the close']]],
  ['The review', [[['Enter'], 'Next trade (also N or Space)'], [['Drag', 'Wheel'], 'Scroll back and zoom the chart; double-click resets']]],
  ['History', [[['↑', '↓'], 'Move through your trades'], [['Enter'], 'Open that trade\'s review'], [['X'], 'Drill the mistakes pile']]],
  ['Flashcards', [[['D', 'L'], 'Size'], [['C', 'P'], 'Calls or puts'], [['K'], 'Deal another card'], [['Enter'], 'Next card (also N or Space)']]],
  ['Session summary', [[['Enter'], 'Start a new 20-trade session']]],
];

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <div id="history" className="help" role="dialog" aria-modal="true" aria-labelledby="helpTitle">
      <div className="hist-head">
        <h2 id="helpTitle">How to play</h2>
        <span className="small">Practise reading RSI Trader's setups, one real trade at a time.</span>
        <button onClick={onClose} autoFocus>Got it<kbd>Esc</kbd></button>
      </div>
      <div className="help-body">
        <section className="help-steps">
          <ol>
            <li>
              <h3>1 · Make the call</h3>
              <p>You see the chart up to the dashed line, where RSI Trader entered, and nothing after it. Pick the size, then the side:</p>
              <ul>
                <li><b>Daytrade</b>: all his confluences line up (4h bias, a pattern, a 15m divergence into a key level, a 5m trigger). Full size.</li>
                <li><b>Lotto</b>: only one or two are there. Small size.</li>
                <li><b>Calls</b> or <b>Puts</b>, or <b>Skip</b> if you'd pass on it.</li>
              </ul>
            </li>
            <li>
              <h3>2 · Read it his way</h3>
              <ul>
                <li><b>Bias from the 4h:</b> RSI above its median, look for calls; below, puts. The "RSI at entry" panel shows each timeframe, and the <b>4h</b> and <b>1D</b> buttons show those charts (candles from 18:00 New York, as on TradingView; the last one is still forming at entry). On a wider screen, <b>3 charts</b> shows 4h, 15m and 5m together and <b>4 charts</b> adds the daily; the 5m pane switches to 1 minute while you play a trade out.</li>
                <li><b>The RSI bands</b> (Bollinger Bands on the RSI): <i>expanding</i> = room to move, the trend is strong; <i>flat</i> = that side is running out; <i>curling in</i> = a move is building.</li>
                <li><b>Divergence:</b> price makes a lower low while RSI makes a higher low (bullish), or the mirror (bearish). Possible ones are drawn after you answer.</li>
                <li><b>TRAMA</b> (purple) is his trend line: calls above it, puts below. <b>VWAP</b> (teal) is a level he trims at. Turn either off next to the timeframe buttons.</li>
              </ul>
            </li>
            <li>
              <h3>3 · Play it out</h3>
              <p>Step forward a minute at a time, or 5 or 15. His posts appear as he made them. <b>Sell</b> when you'd get out, or set an exit plan (a target and a stop, under "Exit plan") and it sells for you.</p>
            </li>
            <li>
              <h3>4 · Review</h3>
              <p>See your calls next to his and what each exit would have paid. Trades you get wrong go on the <b>mistakes pile</b>: they come back a day later, and leave after two right answers in a row. Try a <b>Session</b> of 20 trades for a summary at the end.</p>
              <p>Short on time? <b>Flashcards</b> (the F key) skip the replay: make the call, flip, see what he took, how it went and why, next. 20 cards take a few minutes, and misses go on the same pile.</p>
              <p><b>Full screen</b> (the corner-arrows button, or Z) hides the header and filters, and the browser's bars where it allows. On iPhone, Safari keeps its bars: add the trainer to your home screen (Share, then Add to Home Screen) and open it from there for full screen.</p>
            </li>
          </ol>
          <p className="small">Option prices are model estimates and his results are his own posts; this is a practice tool, not trading advice. Your progress stays in this browser; use Export in History to back it up.</p>
        </section>
        <aside className="help-keys">
          <h3>Keyboard shortcuts</h3>
          {SHORTCUTS.map(([group, rows]) => (
            <div key={group} className="key-group">
              <div className="key-group-name">{group}</div>
              <table><tbody>{rows.map(([keys, what]) => (
                <tr key={what}><td className="keys">{keys.map((k) => <K key={k} k={k} />)}</td><td>{what}</td></tr>
              ))}</tbody></table>
            </div>
          ))}
          <p className="small">On a phone, use the buttons; the chart scrolls with a swipe and zooms with a pinch after a trade ends.</p>
        </aside>
      </div>
    </div>
  );
}
