/* The "Install as an app" box at the top left. Explains the steps for the browser in use, offers the browser's own
   install prompt when it has one (Chromium), and disappears when the app already runs installed. */

import { t } from './i18n.js';

let deferred = null;
const HIDE_KEY = 'rigvet-app-install-hidden';

export function installHidden() {
  try { return localStorage.getItem(HIDE_KEY) === '1'; } catch (_) { return false; }
}

/** Shows the install box again after the user hid it (from the Home page). */
export function showInstall() {
  try { localStorage.removeItem(HIDE_KEY); } catch (_) { /* private mode */ }
  const box = document.getElementById('install');
  box.hidden = false;
  box.querySelector('details').open = true;
  box.scrollIntoView({ block: 'nearest' });
}

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches
    || matchMedia('(display-mode: window-controls-overlay)').matches
    || matchMedia('(display-mode: minimal-ui)').matches
    || navigator.standalone === true;
}

export function browserKind() {
  const ua = navigator.userAgent;
  const brands = (navigator.userAgentData?.brands || []).map((b) => b.brand).join(' ');
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  if (ios) return 'ios';
  if (/SamsungBrowser/.test(ua)) return 'samsung';
  if (/Firefox\//.test(ua)) return android ? 'firefox-android' : 'firefox';
  if (/Edg\//.test(ua) || /Microsoft Edge/.test(brands)) return android ? 'android' : 'edge';
  if (/OPR\//.test(ua) || /Opera/.test(brands)) return android ? 'android' : 'opera';
  if (/Chrome\//.test(ua) || /Chromium|Google Chrome|Brave/.test(brands)) return android ? 'android' : 'chrome';
  if (/Safari\//.test(ua) && /Macintosh/.test(ua)) return 'safari-mac';
  return 'other';
}

const HOW = {
  chrome: 'In Chrome: click the install icon at the right of the address bar, or the menu ⋮ → <i>Cast, save and share</i> → <i>Install page as app</i>.',
  edge: 'In Edge: click the install icon in the address bar, or the menu … → <i>Apps</i> → <i>Install this site as an app</i>.',
  opera: 'In Opera: click the install icon in the address bar.',
  android: 'Open the browser menu ⋮ and tap <i>Install app</i> or <i>Add to Home screen</i>.',
  samsung: 'Tap the menu ≡ → <i>Add page to</i> → <i>Home screen</i>.',
  ios: 'Tap Share <span aria-hidden="true">⎙</span> in Safari (or in Chrome or Edge on iOS 16.4+), then <i>Add to Home Screen</i>.',
  'safari-mac': 'In Safari: <i>File</i> → <i>Add to Dock</i> (macOS Sonoma or later), or Share → <i>Add to Dock</i>.',
  firefox: 'Firefox can\'t install web apps on most systems. Open this page in Chrome, Edge or Safari to install it, or keep using it here.',
  'firefox-android': 'Tap the menu ⋮ → <i>Add app to Home screen</i>.',
  other: 'Look for <i>Install</i> or <i>Add to Home screen</i> in your browser\'s menu.',
};

/** Fixed strings from HOW (and their translations) only; no user or page data goes into innerHTML. */
export function refreshInstallText() {
  document.getElementById('install-how').innerHTML = t(HOW[browserKind()]);
}

export function initInstall() {
  const box = document.getElementById('install');
  const btn = document.getElementById('install-btn');
  if (isStandalone()) { box.hidden = true; return; }

  refreshInstallText();
  box.hidden = installHidden();
  document.getElementById('install-hide').addEventListener('click', () => {
    box.hidden = true;
    try { localStorage.setItem(HIDE_KEY, '1'); } catch (_) { /* private mode */ }
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    deferred = null;
    btn.hidden = true;
    if (choice && choice.outcome === 'accepted') box.hidden = true;
  });
  window.addEventListener('appinstalled', () => { box.hidden = true; });
}
