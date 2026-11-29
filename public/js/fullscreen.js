// Full screen + landscape on phones and tablets.
// Browsers only allow full screen right after a tap, so we ask on the taps that
// start a match (Play, Practice, Training, Play again...), and show a big
// "Tap for full screen" banner in a match if we're not full screen yet.
// iPhones can't do full screen in Safari: there we show how to add Splat Party
// to the Home Screen, which opens it full screen like an app.

const doc = document, root = doc.documentElement;

export const isTouchDevice = () =>
  (navigator.maxTouchPoints || 0) > 0 && matchMedia('(pointer: coarse)').matches;

export const isStandalone = () =>
  matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;

export const canFullscreen = () =>
  !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen);

export const isFullscreen = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement) || isStandalone();

const isIOS = () => /iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && (navigator.maxTouchPoints || 0) > 1 && !canFullscreen());

let enabled = true;
export function setAutoFullscreen(on) { enabled = on; }

/** Go full screen and lock to landscape (must be called from a tap). */
export async function enterFullscreen() {
  if (isFullscreen() || !canFullscreen()) return false;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else root.webkitRequestFullscreen();
  } catch { return false; }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported (fine) */ }
  return true;
}

export function exitFullscreen() {
  try { (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc); } catch { /* ignore */ }
}

/** Ask for full screen on the taps that start playing. */
export function autoFullscreenOn(selectors) {
  doc.addEventListener('click', e => {
    if (!enabled || !isTouchDevice() || isFullscreen()) return;
    if (e.target.closest?.(selectors)) enterFullscreen();
  }, true);
}

/**
 * In-match helpers: a "tap for full screen" banner (or the iPhone Home Screen
 * tip), and a "turn your phone sideways" cover in portrait.
 */
export function attachMatchOverlay(gameEl) {
  if (!isTouchDevice()) return () => {};
  const banner = doc.createElement('div');
  banner.className = 'fs-banner';
  const rotate = doc.createElement('div');
  rotate.className = 'rotate-cover';
  rotate.innerHTML = '<div class="rot-phone">📱</div><b>Turn your phone sideways</b><span>Splat Party plays in landscape.</span>';
  gameEl.append(banner, rotate);

  const ios = isIOS() && !isStandalone();
  let tipShown = false;
  try { tipShown = localStorage.getItem('sp_ios_tip') === '1'; } catch { /* ignore */ }

  const setHtml = h => { if (banner.dataset.h !== h) { banner.innerHTML = h; banner.dataset.h = h; } };
  const update = () => {
    const portrait = matchMedia('(orientation: portrait)').matches;
    rotate.classList.toggle('on', portrait);
    if (isFullscreen() || !enabled) { banner.classList.remove('on'); return; }
    if (canFullscreen()) {
      setHtml('<button class="fs-go">⛶ Tap for full screen</button>');
      banner.classList.add('on');
    } else if (ios && !tipShown) {
      setHtml('<div class="fs-tip"><b>Want full screen?</b> Tap <span class="shr">Share ⬆️</span> then <b>Add to Home Screen</b>, and open Splat Party from there.<button class="fs-x">Got it</button></div>');
      banner.classList.add('on');
    } else banner.classList.remove('on');
  };
  // Keep these taps away from the game's touch controls (which cancel clicks).
  for (const el of [banner, rotate]) el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  banner.addEventListener('click', e => {
    if (e.target.closest('.fs-go')) enterFullscreen().then(update);
    if (e.target.closest('.fs-x')) {
      tipShown = true;
      try { localStorage.setItem('sp_ios_tip', '1'); } catch { /* ignore */ }
      update();
    }
  });
  const onChange = () => setTimeout(update, 50);
  doc.addEventListener('fullscreenchange', onChange);
  doc.addEventListener('webkitfullscreenchange', onChange);
  window.addEventListener('resize', onChange);
  window.addEventListener('orientationchange', onChange);
  update();
  return () => {
    doc.removeEventListener('fullscreenchange', onChange);
    doc.removeEventListener('webkitfullscreenchange', onChange);
    window.removeEventListener('resize', onChange);
    window.removeEventListener('orientationchange', onChange);
    banner.remove(); rotate.remove();
  };
}
