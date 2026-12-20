import { needsInstallHint, showInstallHint, INSTALL_HINT } from '../static/install_hint';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';

describe('needsInstallHint', () => {
  test('iPhone in the browser needs the hint', () => {
    expect(needsInstallHint({ ua: IPHONE, touchPoints: 5, installed: false })).toBe(true);
  });
  test('iPad that reports itself as a Mac needs it too', () => {
    expect(needsInstallHint({ ua: MAC, touchPoints: 5, installed: false })).toBe(true);
  });
  test('installed from the home screen: no hint', () => {
    expect(needsInstallHint({ ua: IPHONE, touchPoints: 5, installed: true })).toBe(false);
  });
  test('Android and desktop Mac: no hint (Android has real fullscreen)', () => {
    expect(needsInstallHint({ ua: ANDROID, touchPoints: 5, installed: false })).toBe(false);
    expect(needsInstallHint({ ua: MAC, touchPoints: 0, installed: false })).toBe(false);
  });
});

describe('showInstallHint', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="status"></div>';
    localStorage.clear();
  });

  test('shows once, clears on the first tap and never comes back', () => {
    const el = document.getElementById('status');
    showInstallHint(el, true);
    expect(el.textContent).toBe(INSTALL_HINT);
    document.dispatchEvent(new Event('pointerdown'));
    expect(el.textContent).toBe('');
    showInstallHint(el, true);
    expect(el.textContent).toBe('');
  });

  test('does nothing when the hint is not needed', () => {
    const el = document.getElementById('status');
    showInstallHint(el, false);
    expect(el.textContent).toBe('');
  });
});
