/* Languages and theme, like the desktop app's top bar: English, German and Russian, dark or light, switched live.
   Strings are keyed by their English text, so English needs no dictionary; js/locales/{de,ru}.js translate them.
   A missing translation falls back to English. Plurals use Intl.PluralRules (Russian has three forms). */

export const LANGS = [
  { code: 'en', name: 'English', locale: 'en' },
  { code: 'de', name: 'Deutsch', locale: 'de' },
  { code: 'ru', name: 'Русский', locale: 'ru' },
];
const LANG_KEY = 'rigvet-app-lang';
const THEME_KEY = 'rigvet-app-theme';

let lang = 'en';
let dict = {};
let rules = new Intl.PluralRules('en');
const listeners = new Set();

function stored(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
function store(key, v) { try { localStorage.setItem(key, v); } catch (_) { /* private mode */ } }

/** The saved language, else the browser's if it is one of ours, else English. */
function initialLang() {
  const saved = stored(LANG_KEY);
  if (LANGS.some((l) => l.code === saved)) return saved;
  for (const l of navigator.languages || [navigator.language]) {
    const c = String(l).slice(0, 2).toLowerCase();
    if (LANGS.some((x) => x.code === c)) return c;
  }
  return 'en';
}

async function load(code) {
  if (code === 'en') return {};
  const mod = await import(`./locales/${code}.js`);
  return mod.default;
}

export async function initI18n() {
  lang = initialLang();
  try { dict = await load(lang); } catch (_) { lang = 'en'; dict = {}; }
  rules = new Intl.PluralRules(lang);
  document.documentElement.lang = lang;
}

export function getLang() { return lang; }
export function locale() { return LANGS.find((l) => l.code === lang).locale; }

export async function setLang(code) {
  if (code === lang || !LANGS.some((l) => l.code === code)) return;
  dict = await load(code);
  lang = code;
  rules = new Intl.PluralRules(code);
  document.documentElement.lang = code;
  store(LANG_KEY, code);
  for (const fn of listeners) fn();
}

export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function fill(s, args) {
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[i] == null ? m : String(args[i]))) : s;
}

/** Translates an English string; {0}, {1}, ... are replaced by the arguments. */
export function t(text, ...args) {
  const v = dict[text];
  if (v === undefined) missing(text);
  return fill(typeof v === 'string' ? v : text, args);
}

/** True when the current language has a translation for this exact text (used for data values in reports). */
export function has(text) { return typeof dict[text] === 'string'; }

/* Tests set window.__i18nMissing to a Set to collect strings without a translation. */
function missing(text) {
  if (lang !== 'en' && typeof window !== 'undefined' && window.__i18nMissing) window.__i18nMissing.add(text);
}

/** Plural-aware: `one` and `other` are the English forms with {n} for the count; the dictionary entry under `one`
    holds the forms of the current language ({ one, few, many, other }). */
export function tn(n, one, other, ...args) {
  const forms = dict[one];
  const cat = rules.select(n);
  let s;
  if (forms && typeof forms === 'object') s = forms[cat] || forms.other || forms.many || one;
  else { missing(one); s = n === 1 ? one : other; }
  return fill(s.replace(/\{n\}/g, num(n)), args);
}

export function num(n, digits) {
  if (n == null || !isFinite(n)) return '';
  const o = digits == null ? { maximumFractionDigits: 2 } : { maximumFractionDigits: digits, minimumFractionDigits: digits };
  return Number(n).toLocaleString(locale(), o);
}

/** Translates the static markup: data-i18n (text), data-i18n-html (fixed markup from our own dictionaries),
    data-i18n-aria and data-i18n-title (attributes). The English source stays in the attribute. */
export function applyStatic(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.setAttribute('title', t(el.dataset.i18nTitle));
}

/* ---------- Theme ---------- */
export function getTheme() { return document.documentElement.dataset.theme || 'dark'; }

export function initTheme() {
  const saved = stored(THEME_KEY);
  applyTheme(saved === 'light' || saved === 'dark' ? saved : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
}

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  store(THEME_KEY, next);
  return next;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  // One theme colour for the browser and installed-app title bar, matching the page background.
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.remove();
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (theme === 'dark' ? '#0F0F0F' : '#FFFFFF');
  document.head.append(meta);
}
