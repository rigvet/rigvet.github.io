/* Rigvet web app: top bar (language, theme), sidebar, hash router and page lifecycle.
   Like the desktop app, a page is created when it is opened and released when it is left: its timers, streams and
   workers stop, and only the visible page polls (and not while the tab is hidden). */
import { GROUPS, ROUTES, BACK_ICON, load } from './routes.js';
import { h } from './ui.js';
import { initInstall, refreshInstallText } from './install.js';
import { initI18n, initTheme, applyStatic, t, LANGS, getLang, setLang, onLangChange, toggleTheme, getTheme } from './i18n.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const view = document.getElementById('view');
const menu = document.getElementById('app-menu');
const toggle = document.querySelector('.nav-toggle');

function svgEl(cls, viewBox, d, attrs) {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  for (const part of [].concat(d)) {
    const p = document.createElementNS(SVGNS, part.tag || 'path');
    for (const [k, v] of Object.entries(part.tag ? part.attrs : { d: part, ...attrs })) p.setAttribute(k, v);
    svg.append(p);
  }
  return svg;
}
const icon = (d) => svgEl('nav-icon', '0 0 16 16', d, { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const chevron = () => svgEl('chev', '0 0 10 10', 'M3 1.5 6.5 5 3 8.5', { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

/* Flags: vector drawings with the same geometry as Flag.US / Flag.DE / Flag.RU in the desktop app's Icons.axaml. */
const rect = (fill, d) => ({ tag: 'path', attrs: { d, fill } });
const FLAGS = {
  en: [rect('#FFFFFF', 'M0,0 H21 V14 H0 Z'), rect('#B22234', 'M0,0 H21 V2 H0 Z M0,4 H21 V6 H0 Z M0,8 H21 V10 H0 Z M0,12 H21 V14 H0 Z'), rect('#3C3B6E', 'M0,0 H9 V8 H0 Z'),
    rect('#FFFFFF', 'M1.5,1.5 h1 v1 h-1 Z M4,1.5 h1 v1 h-1 Z M6.5,1.5 h1 v1 h-1 Z M2.75,3.5 h1 v1 h-1 Z M5.25,3.5 h1 v1 h-1 Z M1.5,5.5 h1 v1 h-1 Z M4,5.5 h1 v1 h-1 Z M6.5,5.5 h1 v1 h-1 Z')],
  de: [rect('#000000', 'M0,0 H21 V4.667 H0 Z'), rect('#DD0000', 'M0,4.667 H21 V9.333 H0 Z'), rect('#FFCE00', 'M0,9.333 H21 V14 H0 Z')],
  ru: [rect('#FFFFFF', 'M0,0 H21 V4.667 H0 Z'), rect('#0039A6', 'M0,4.667 H21 V9.333 H0 Z'), rect('#D52B1E', 'M0,9.333 H21 V14 H0 Z')],
};
const flag = (code) => { const s = svgEl('', '0 0 21 14', FLAGS[code]); s.setAttribute('preserveAspectRatio', 'none'); return s; };

/* ---------- Sidebar ---------- */
function buildNav() {
  let collapsed = {};
  try { collapsed = JSON.parse(localStorage.getItem('rigvet-app-nav') || '{}'); } catch (_) { /* default: all open */ }
  menu.textContent = '';
  for (const g of GROUPS) {
    const list = h('ul', { class: 'nav-list' }, g.items.map((r) =>
      h('li', null, h('a', { href: '#/' + r.id, 'data-route': r.id }, icon(r.icon), t(r.title)))));
    if (!g.title) { menu.append(list); continue; }
    const d = h('details', { class: 'nav-group', open: !collapsed[g.title] },
      h('summary', { title: t('Show or hide this section') }, chevron(), t(g.title)), list);
    d.addEventListener('toggle', () => {
      collapsed[g.title] = !d.open;
      try { localStorage.setItem('rigvet-app-nav', JSON.stringify(collapsed)); } catch (_) { /* private mode */ }
    });
    menu.append(d);
  }
  menu.append(h('ul', { class: 'nav-list app-back' }, h('li', null, h('a', { href: '../' }, icon(BACK_ICON), t('Rigvet website')))));
  markCurrent();
}

function markCurrent() {
  const id = currentId();
  for (const a of menu.querySelectorAll('a[data-route]')) {
    if (a.dataset.route === id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

/* ---------- Top bar: language and theme ---------- */
const CHECK = 'M9,16.2 L4.8,12 L3.4,13.4 L9,19 L21,7 L19.6,5.6 Z';

function buildTopBar() {
  const btn = document.getElementById('lang-btn');
  const list = document.getElementById('lang-menu');
  const close = () => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const open = () => { list.hidden = false; btn.setAttribute('aria-expanded', 'true'); list.querySelector('[aria-checked="true"]')?.focus(); };
  for (const l of LANGS) {
    const item = h('button', { type: 'button', role: 'menuitemradio', 'data-lang': l.code },
      h('span', { class: 'flag' }, flag(l.code)), h('b', { text: l.code.toUpperCase() }), h('span', { text: l.name }), svgEl('check', '0 0 24 24', CHECK, { fill: 'currentColor' }));
    item.addEventListener('click', async () => { close(); btn.focus(); await setLang(l.code); });
    list.append(h('li', { role: 'none' }, item));
  }
  btn.addEventListener('click', (e) => { e.stopPropagation(); list.hidden ? open() : close(); });
  document.addEventListener('click', (e) => { if (!list.hidden && !list.contains(e.target)) close(); });
  list.addEventListener('keydown', (e) => {
    const items = [...list.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { close(); btn.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  const theme = document.getElementById('theme-btn');
  theme.addEventListener('click', () => { toggleTheme(); refreshTopBar(); });
}

function refreshTopBar() {
  const code = getLang();
  const f = document.getElementById('lang-flag');
  f.textContent = '';
  f.append(flag(code));
  document.getElementById('lang-code').textContent = code.toUpperCase();
  for (const b of document.querySelectorAll('#lang-menu button')) b.setAttribute('aria-checked', String(b.dataset.lang === code));
  const theme = document.getElementById('theme-btn');
  const tip = getTheme() === 'dark' ? t('Switch to light theme') : t('Switch to dark theme');
  theme.title = tip;
  theme.setAttribute('aria-label', tip);
}

/* ---------- Page lifecycle ---------- */
let current = null;

function makeContext() {
  const ac = new AbortController();
  const cleanups = [];
  return {
    signal: ac.signal,
    onLeave(fn) { cleanups.push(fn); },
    /** Runs fn now and every ms while this page is open and the tab is visible. */
    every(fn, ms) {
      let timer = 0;
      const tick = () => { if (!document.hidden) fn(); };
      const start = () => { if (!timer) timer = setInterval(tick, ms); };
      const stop = () => { clearInterval(timer); timer = 0; };
      const vis = () => (document.hidden ? stop() : (fn(), start()));
      document.addEventListener('visibilitychange', vis);
      tick();
      start();
      cleanups.push(() => { stop(); document.removeEventListener('visibilitychange', vis); });
    },
    leave() {
      ac.abort();
      for (const fn of cleanups.splice(0)) { try { fn(); } catch (e) { console.error(e); } }
    },
  };
}

function currentId() {
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('?')[0];
  return ROUTES.has(id) ? id : '';
}

async function navigate({ keepScroll = false } = {}) {
  const route = ROUTES.get(currentId());
  if (current) current.leave();
  const ctx = makeContext();
  current = ctx;

  markCurrent();
  menu.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
  document.title = route.id ? `${t(route.title)} · ${t('Rigvet web app')}` : t('Rigvet web app');

  const y = window.scrollY;
  view.textContent = '';
  try {
    const render = await load(route);
    if (current !== ctx) return; // the user moved on while the module loaded
    await render(view, ctx);
  } catch (e) {
    console.error(e);
    if (current !== ctx) return;
    view.textContent = '';
    view.append(h('header', null, h('h1', { text: t(route.title) })),
      h('p', { class: 'err', text: t('This page failed to load: {0}', e && e.message ? e.message : e) }));
  }
  if (keepScroll) { window.scrollTo(0, y); return; }
  if (current === ctx && document.activeElement !== document.body) view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

/* ---------- Offline support ---------- */
function registerWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker not registered:', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install: nothing to refresh
    const banner = document.getElementById('app-banner');
    banner.textContent = t('A new version of the Rigvet web app is ready.');
    banner.append(h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: () => location.reload() }, t('Reload')));
    banner.hidden = false;
  });
}

initTheme();
await initI18n();
applyStatic();
buildTopBar();
refreshTopBar();
buildNav();
initInstall();
registerWorker();
window.addEventListener('hashchange', () => navigate());
// Phone layout: the Menu button shows and hides the sidebar.
toggle.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
});
// Switching the language redraws the sidebar, the static text and the open page (which restarts its readings).
onLangChange(() => { applyStatic(); refreshTopBar(); buildNav(); refreshInstallText(); navigate({ keepScroll: true }); });
navigate();
