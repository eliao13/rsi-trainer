import { useCallback, useEffect, useRef, useState } from 'react';

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
const fsElement = () => (document as FsDoc).fullscreenElement || (document as FsDoc).webkitFullscreenElement || null;

/**
 * Full screen: hides the app's header and filters, and the browser's own bars where the browser allows it
 * (desktop, Android, iPad). iPhone Safari can't hide its bars, so there it only fills the window;
 * opening the trainer from the home screen hides them.
 */
export function useFullScreen(): [boolean, () => void, (on: boolean) => void] {
  const [full, setFull] = useState(false);
  const viaApi = useRef(false), cur = useRef(false);
  const set = useCallback((on: boolean) => {
    cur.current = on; setFull(on);
    if (on && !fsElement()) {
      const el = document.documentElement as FsEl;
      try {
        const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.();
        viaApi.current = !!(el.requestFullscreen || el.webkitRequestFullscreen);
        Promise.resolve(p).catch(() => { viaApi.current = false; }); // refused: keep the in-page full screen
      } catch { viaApi.current = false; }
    } else if (!on && fsElement()) {
      const d = document as FsDoc;
      try { Promise.resolve(d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.()).catch(() => {}); } catch { /* not allowed */ }
    }
  }, []);
  // Leaving the browser's full screen (Esc, swipe, the browser's own button) leaves ours too.
  useEffect(() => {
    const on = () => { if (!fsElement() && viaApi.current) { viaApi.current = false; cur.current = false; setFull(false); } };
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('webkitfullscreenchange', on);
    return () => { document.removeEventListener('fullscreenchange', on); document.removeEventListener('webkitfullscreenchange', on); };
  }, []);
  useEffect(() => { document.body.classList.toggle('full', full); }, [full]);
  const toggle = useCallback(() => set(!cur.current), [set]);
  return [full, toggle, set];
}

/** Expand / shrink icon for the full screen button. */
export const FULL_ICON = { on: 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6', off: 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' };
