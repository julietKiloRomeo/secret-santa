// iPhone Safari cannot hide its bars for a web page; only a home-screen install opens fullscreen.
// Show that tip once, in the game's status line, and clear it on the first tap.
export const INSTALL_HINT = 'Tryk på Del → Føj til hjemmeskærm for fuld skærm';
const SEEN_KEY = 'install-hint-seen';

export function needsInstallHint({ ua, touchPoints, installed }) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1); // iPadOS reports a Mac UA
  return ios && !installed;
}

export function showInstallHint(el, needed) {
  if (!needed || !el || localStorage.getItem(SEEN_KEY)) return;
  localStorage.setItem(SEEN_KEY, '1');
  el.textContent = INSTALL_HINT;
  document.addEventListener('pointerdown', () => (el.textContent = ''), { once: true });
}
