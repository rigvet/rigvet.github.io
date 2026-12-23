/* Small DOM helpers shared by every page. Text always goes in through textContent, never innerHTML.
   Labels passed to these helpers are already translated by the caller (t() from i18n.js). */
import { t, locale } from './i18n.js';

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
}

/** Page header with the red title rule. */
export function page(view, title, lead) {
  view.append(h('header', null, h('h1', { text: title }), lead ? h('p', { class: 'lead', text: lead }) : null));
  return view;
}

/** A flat section with a title and an optional row of buttons on the right. */
export function card(title, opts = {}) {
  const head = opts.actions?.length
    ? h('div', { class: 'card-head' }, h('h2', { text: title }), h('div', { class: 'btn-row' }, opts.actions))
    : h('h2', { text: title });
  const body = h('div');
  const el = h('section', { class: 'card' + (opts.wide ? ' wide' : '') }, head, body);
  return { el, body };
}

/** Key/value list. Rows are [label, value, tone?]; a null value is shown as "not available". */
export function kv(rows) {
  const dl = h('dl', { class: 'kv' });
  for (const row of rows) {
    if (!row) continue;
    const [label, value, tone] = row;
    const dd = h('dd');
    if (value == null || value === '') { dd.textContent = t('Not available in this browser'); dd.className = 'unavail'; }
    else if (value instanceof Node) dd.append(value);
    else { dd.textContent = String(value); if (tone) dd.className = 'tone-' + tone; }
    dl.append(h('dt', { text: label }), dd);
  }
  return dl;
}

export function pill(text, tone) { return h('span', { class: 'pill tone-' + (tone || 'muted'), text }); }
export function note(text) { return h('p', { class: 'note', text }); }
export function btn(label, onclick, kind = 'secondary', extra = {}) {
  return h('button', { class: `btn btn-${kind} btn-sm`, type: 'button', onclick, ...extra }, label);
}
export function table(headers, rows) {
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
    h('thead', null, h('tr', null, headers.map((x) => h('th', { text: x })))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => (c instanceof Node ? h('td', null, c) : h('td', { text: c ?? '' }))))))));
}
export function stat(label, id, unit) {
  return h('div', { class: 'stat' }, h('span', { text: label }), h('b', { 'data-stat': id, text: '-' }), unit ? h('small', { text: unit }) : null);
}
export function setStat(root, id, value) { const el = root.querySelector(`[data-stat="${id}"]`); if (el) el.textContent = value; }

const n = (v, digits) => Number(v).toLocaleString(locale(), { maximumFractionDigits: digits, minimumFractionDigits: digits });
const unitFmt = (v, unit) => new Intl.NumberFormat(locale(), { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 0 }).format(v);

/** Units that Russian translates (МБ/с, мс); German and English keep the symbols. */
export const U = {
  get MBps() { return t('MB/s'); },
  get Mbps() { return t('Mbps'); },
  get ms() { return t('ms'); },
  get fps() { return t('fps'); },
};

export const fmt = {
  bytes(b, digits = 1) {
    if (b == null || !isFinite(b)) return null;
    const u = [t('B'), t('kB'), t('MB'), t('GB'), t('TB'), t('PB')];
    let i = 0;
    while (Math.abs(b) >= 1000 && i < u.length - 1) { b /= 1000; i++; }
    return n(b, i === 0 ? 0 : digits) + ' ' + u[i];
  },
  ibytes(b, digits = 1) {
    if (b == null || !isFinite(b)) return null;
    const u = [t('B'), t('KiB'), t('MiB'), t('GiB'), t('TiB')];
    let i = 0;
    while (Math.abs(b) >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return n(b, i === 0 || Number.isInteger(b) ? 0 : digits) + ' ' + u[i];
  },
  pct(f, digits = 0) { return f == null || !isFinite(f) ? null : n(f * 100, digits) + ' %'; },
  num(v, digits = 0) { return v == null || !isFinite(v) ? null : n(v, digits); },
  dur(sec) {
    if (sec == null || !isFinite(sec)) return null;
    sec = Math.round(sec);
    const d = Math.floor(sec / 86400), hh = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    if (d) return `${unitFmt(d, 'day')} ${unitFmt(hh, 'hour')}`;
    if (hh) return `${unitFmt(hh, 'hour')} ${unitFmt(m, 'minute')}`;
    if (m) return unitFmt(m, 'minute');
    return unitFmt(sec, 'second');
  },
  yes(v) { return v == null ? null : v ? t('Yes') : t('No'); },
  date(d) { return d ? new Date(d).toLocaleString(locale()) : null; },
};

export async function copyText(text, button) {
  try { await navigator.clipboard.writeText(text); } catch (_) {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) { /* nothing else to try */ }
    ta.remove();
  }
  if (button) {
    const label = button.textContent;
    button.textContent = t('Copied');
    button.classList.add('ok');
    setTimeout(() => { button.textContent = label; button.classList.remove('ok'); }, 1200);
  }
}

export function download(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function stamp() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export function errorLine() { return h('p', { class: 'err', role: 'alert' }); }
