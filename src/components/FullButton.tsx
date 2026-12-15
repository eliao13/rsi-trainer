import { FULL_ICON } from '../lib/fullscreen';

/** Enter or leave full screen. */
export function FullButton({ full, onToggle, id, label }: { full: boolean; onToggle: () => void; id?: string; label?: boolean }) {
  return (
    <button id={id} className="fullbtn" onClick={onToggle} aria-pressed={full} aria-label={full ? 'Leave full screen' : 'Full screen'} title={(full ? 'Leave full screen' : 'Full screen') + ' (Z)'}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d={full ? FULL_ICON.off : FULL_ICON.on} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {label && <span className="hidemob">{full ? 'Exit' : 'Full screen'}</span>}<kbd>Z</kbd>
    </button>
  );
}
