/* Developer toolbox: small converters that run entirely on this device, also offline. */
import { h, page, card, kv, note, btn, copyText, errorLine } from '../ui.js';
import { t, locale } from '../i18n.js';

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

function b64encode(text, urlSafe) {
  let bin = '';
  for (const b of enc.encode(text)) bin += String.fromCharCode(b);
  const s = btoa(bin);
  return urlSafe ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s;
}
function b64decodeBytes(s) {
  s = s.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const b64decode = (s) => dec.decode(b64decodeBytes(s));
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

function io(placeholder, rows = 8) {
  return h('textarea', { placeholder, rows: String(rows), spellcheck: 'false', autocomplete: 'off' });
}
function outBox() {
  const pre = h('pre', { class: 'out' });
  const copy = btn(t('Copy'), (e) => copyText(pre.textContent, e.currentTarget));
  return { pre, el: h('div', null, h('div', { class: 'card-head' }, h('span', { class: 'muted small', text: t('Result') }), copy), pre) };
}

const TOOLS = {
  json: ['JSON', (root) => {
    const input = io('{"paste": "JSON here"}', 10);
    const out = outBox();
    const err = errorLine();
    const run = (indent) => {
      err.textContent = '';
      try { out.pre.textContent = JSON.stringify(JSON.parse(input.value), null, indent); } catch (e) {
        out.pre.textContent = '';
        const m = e.message.match(/position (\d+)/);
        if (m) {
          const pos = +m[1];
          const before = input.value.slice(0, pos);
          const line = before.split('\n').length, col = pos - before.lastIndexOf('\n');
          err.textContent = t('Not valid JSON at line {0}, column {1}: {2}', line, col, e.message);
        } else err.textContent = t('Not valid JSON: {0}', e.message);
      }
    };
    root.append(input, h('div', { class: 'actions' }, btn(t('Format'), () => run(2), 'primary'), btn(t('Minify'), () => run(0)), btn(t('Sort keys'), () => {
      try {
        const sort = (v) => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
        out.pre.textContent = JSON.stringify(sort(JSON.parse(input.value)), null, 2);
        err.textContent = '';
      } catch (e) { err.textContent = t('Not valid JSON: {0}', e.message); }
    })), err, out.el);
  }],
  base64: ['Base64', (root) => {
    const input = io(t('Text or Base64'));
    const urlSafe = h('input', { type: 'checkbox' });
    const out = outBox();
    const err = errorLine();
    root.append(input, h('div', { class: 'actions' },
      btn(t('Encode'), () => { err.textContent = ''; out.pre.textContent = b64encode(input.value, urlSafe.checked); }, 'primary'),
      btn(t('Decode'), () => {
        err.textContent = '';
        try { out.pre.textContent = b64decode(input.value); } catch (e) {
          try { out.pre.textContent = t('Binary data (hex): {0}', hex(b64decodeBytes(input.value))); } catch (_) { err.textContent = t('Not valid Base64.'); }
        }
      }),
      h('label', { class: 'check' }, urlSafe, t('URL-safe (base64url, no padding)'))), err, out.el);
  }],
  url: ['URL', (root) => {
    const input = io('https://example.com/path?q=a%20b#top', 4);
    const out = outBox();
    const parts = h('div');
    const err = errorLine();
    root.append(input, h('div', { class: 'actions' },
      btn(t('Encode component'), () => { out.pre.textContent = encodeURIComponent(input.value); }, 'primary'),
      btn(t('Decode'), () => { err.textContent = ''; try { out.pre.textContent = decodeURIComponent(input.value.replace(/\+/g, ' ')); } catch (_) { err.textContent = t('Not valid percent-encoding.'); } }),
      btn(t('Parse URL'), () => {
        err.textContent = '';
        parts.textContent = '';
        try {
          const u = new URL(input.value.trim());
          parts.append(kv([[t('Scheme'), u.protocol.replace(':', '')], [t('Host'), u.hostname], [t('Port'), u.port || t('(default)')], [t('Path'), decodeURIComponent(u.pathname)],
            [t('Fragment'), u.hash ? decodeURIComponent(u.hash.slice(1)) : '-'], ...[...u.searchParams].map(([k, v]) => ['?' + k, v || t('(empty)')])]));
        } catch (_) { err.textContent = t('Not an absolute URL.'); }
      })), err, out.el, parts);
  }],
  hash: ['Hash', (root) => {
    const input = io(t('Text to hash'), 4);
    const out = h('div');
    const go = async () => {
      const data = enc.encode(input.value);
      const rows = [];
      for (const alg of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
        const v = hex(await crypto.subtle.digest(alg, data));
        rows.push([alg, h('span', null, h('span', { class: 'mono', text: v }), ' ', btn(t('Copy'), (e) => copyText(v, e.currentTarget)))]);
      }
      out.textContent = '';
      out.append(kv(rows));
    };
    input.addEventListener('input', go);
    root.append(input, out, h('p', { class: 'note' }, t('Text is hashed as UTF-8. For a file or disk image, use the Image checksum page:') + ' ', h('a', { href: '#/checksum', text: t('Image checksum') })));
    go();
  }],
  uuid: ['UUID', (root) => {
    const count = h('input', { type: 'number', min: '1', max: '500', value: '5', 'aria-label': t('How many') });
    const kind = h('select', { 'aria-label': t('Version') }, h('option', { value: '4', text: t('Version 4 (random)') }), h('option', { value: '7', text: t('Version 7 (time-ordered)') }));
    const upper = h('input', { type: 'checkbox' });
    const out = outBox();
    const v7 = () => {
      const b = crypto.getRandomValues(new Uint8Array(16));
      let ts = Date.now();
      for (let i = 5; i >= 0; i--) { b[i] = ts % 256; ts = Math.floor(ts / 256); }
      b[6] = (b[6] & 0x0f) | 0x70;
      b[8] = (b[8] & 0x3f) | 0x80;
      const x = hex(b);
      return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
    };
    const gen = () => {
      const n = Math.max(1, Math.min(500, +count.value || 1));
      const list = Array.from({ length: n }, () => (kind.value === '7' ? v7() : crypto.randomUUID()));
      out.pre.textContent = (upper.checked ? list.map((s) => s.toUpperCase()) : list).join('\n');
    };
    root.append(h('div', { class: 'row' }, count, kind, h('label', { class: 'check' }, upper, t('Upper case')), btn(t('Generate'), gen, 'primary')), out.el);
    gen();
  }],
  time: ['Timestamp', (root, ctx) => {
    const now = h('div');
    ctx.every(() => {
      const d = new Date();
      now.textContent = '';
      now.append(kv([[t('Unix seconds'), String(Math.floor(d / 1000))], [t('Unix milliseconds'), String(+d)], [t('ISO 8601 (UTC)'), d.toISOString()]]));
    }, 1000);
    const input = h('input', { type: 'text', class: 'grow mono', placeholder: '1700000000, 1700000000000 or 2024-01-31T12:00:00Z', 'aria-label': t('Timestamp or date') });
    const out = h('div');
    const err = errorLine();
    const conv = () => {
      err.textContent = '';
      out.textContent = '';
      const v = input.value.trim();
      if (!v) return;
      let d;
      if (/^-?\d+(\.\d+)?$/.test(v)) { const n = +v; d = new Date(Math.abs(n) < 1e11 ? n * 1000 : Math.abs(n) < 1e14 ? n : n / 1000); }
      else d = new Date(v);
      if (isNaN(d)) { err.textContent = t('Not a timestamp or date this browser understands.'); return; }
      const diff = (d - Date.now()) / 1000;
      const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
      const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
      const [unit, secs] = units.find(([, s]) => Math.abs(diff) >= s) || units[units.length - 1];
      out.append(kv([[t('UTC'), d.toISOString()], [t('Local'), d.toLocaleString(locale(), { dateStyle: 'full', timeStyle: 'long' })], [t('Unix seconds'), String(Math.floor(d / 1000))], [t('Unix milliseconds'), String(+d)], [t('Relative'), rtf.format(Math.round(diff / secs), unit)]]));
    };
    input.addEventListener('input', conv);
    root.append(now, h('div', { class: 'row', style: 'margin-top:0.75rem' }, input), err, out,
      note(t('Numbers are read as seconds, milliseconds or microseconds by their size.')));
  }],
  jwt: ['JWT', (root) => {
    const input = io('eyJhbGciOi…', 4);
    const out = h('div');
    const err = errorLine();
    const go = () => {
      err.textContent = '';
      out.textContent = '';
      const tok = input.value.trim();
      if (!tok) return;
      const parts = tok.split('.');
      if (parts.length < 2) { err.textContent = t('A JWT has three parts separated by dots.'); return; }
      try {
        const header = JSON.parse(b64decode(parts[0]));
        const payload = JSON.parse(b64decode(parts[1]));
        const when = (s) => (typeof s === 'number' ? `${new Date(s * 1000).toISOString()} (${s * 1000 < Date.now() ? t('past') : t('future')})` : null);
        out.append(kv([
          [t('Algorithm'), header.alg], [t('Type'), header.typ],
          payload.iss ? [t('Issuer'), String(payload.iss)] : null, payload.sub ? [t('Subject'), String(payload.sub)] : null,
          payload.aud ? [t('Audience'), [].concat(payload.aud).join(', ')] : null,
          payload.iat ? [t('Issued'), when(payload.iat)] : null, payload.nbf ? [t('Not before'), when(payload.nbf)] : null,
          payload.exp ? [t('Expires'), when(payload.exp), payload.exp * 1000 < Date.now() ? 'bad' : 'ok'] : null,
        ]), h('pre', { class: 'out', text: t('Header') + '\n' + JSON.stringify(header, null, 2) + '\n\n' + t('Payload') + '\n' + JSON.stringify(payload, null, 2) }));
      } catch (_) { err.textContent = t('The header or payload isn\'t Base64url-encoded JSON.'); }
    };
    input.addEventListener('input', go);
    root.append(input, err, out, note(t('Decoded only; the signature isn\'t checked. Don\'t paste production tokens into tools you don\'t trust; this one runs locally.')));
  }],
  password: ['Password', (root) => {
    const len = h('input', { type: 'number', min: '4', max: '256', value: '24', 'aria-label': t('Length') });
    const sets = [['a–z', 'abcdefghijklmnopqrstuvwxyz', true], ['A–Z', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', true], ['0–9', '0123456789', true], [t('Symbols'), '!#$%&()*+,-./:;<=>?@[]^_{|}~', true]];
    const boxes = sets.map(([label, , on]) => h('input', { type: 'checkbox', checked: on, 'aria-label': t(label) }));
    const noLook = h('input', { type: 'checkbox' });
    const out = outBox();
    const info = h('p', { class: 'note' });
    const gen = () => {
      let alphabet = sets.filter((_, i) => boxes[i].checked).map((s) => s[1]).join('');
      if (noLook.checked) alphabet = alphabet.replace(/[Il1O0o]/g, '');
      if (!alphabet) { out.pre.textContent = ''; info.textContent = t('Pick at least one character set.'); return; }
      const n = Math.max(4, Math.min(256, +len.value || 24));
      const limit = 256 - (256 % alphabet.length); // reject bytes above this so every character is equally likely
      let s = '';
      while (s.length < n) {
        for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) { if (b < limit && s.length < n) s += alphabet[b % alphabet.length]; }
      }
      out.pre.textContent = s;
      info.textContent = t('{0} bits of entropy, from crypto.getRandomValues.', Math.floor(n * Math.log2(alphabet.length)));
    };
    root.append(h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', { text: t('Length') }), len),
      sets.map(([label], i) => h('label', { class: 'check' }, boxes[i], t(label))), h('label', { class: 'check' }, noLook, t('No look-alikes')), btn(t('Generate'), gen, 'primary')), out.el, info);
    gen();
  }],
  number: ['Number base', (root) => {
    const input = h('input', { type: 'text', class: 'grow mono', value: '255', 'aria-label': t('Number'), placeholder: '255, 0xff, 0b1111_1111, 0o377' });
    const out = h('div');
    const err = errorLine();
    const go = () => {
      err.textContent = '';
      out.textContent = '';
      const v = input.value.trim().replace(/_/g, '');
      if (!v) return;
      let n;
      try { n = BigInt(/^-?\d+$/.test(v) ? v : v.replace(/^#/, '0x').replace(/^([0-9a-f]+)h$/i, '0x$1')); } catch (_) { err.textContent = t('Use decimal, 0x hex, 0b binary or 0o octal.'); return; }
      const neg = n < 0n;
      const a = neg ? -n : n;
      const sign = neg ? '-' : '';
      out.append(kv([[t('Decimal'), n.toString()], [t('Hex'), sign + '0x' + a.toString(16).toUpperCase()], [t('Octal'), sign + '0o' + a.toString(8)],
        [t('Binary'), sign + a.toString(2).replace(/\B(?=(\d{4})+(?!\d))/g, ' ')], [t('Bits'), String(a.toString(2).length)]]));
    };
    input.addEventListener('input', go);
    root.append(h('div', { class: 'row' }, input), err, out);
    go();
  }],
};

export function toolbox(view, ctx) {
  page(view, t('Developer toolbox'), t('Converters and generators that run on this device, also offline. Nothing you paste leaves the page.'));
  let current = 'json';
  try { current = localStorage.getItem('rigvet-app-tool') || 'json'; } catch (_) { /* private mode */ }
  if (!TOOLS[current]) current = 'json';
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': t('Tool'), style: 'flex-wrap:wrap' });
  const panel = h('div');
  let sub = null;
  const open = (id) => {
    current = id;
    try { localStorage.setItem('rigvet-app-tool', id); } catch (_) { /* private mode */ }
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tool === id)));
    sub?.leave();
    // Each tool gets its own small lifetime so its timers stop when another tool is picked.
    const cleanups = [];
    sub = {
      every(fn, ms) { const id = setInterval(() => { if (!document.hidden) fn(); }, ms); fn(); cleanups.push(() => clearInterval(id)); },
      leave() { cleanups.splice(0).forEach((f) => f()); },
    };
    panel.textContent = '';
    const c = card(t(TOOLS[id][0]));
    TOOLS[id][1](c.body, sub);
    panel.append(c.el);
  };
  for (const [id, [label]] of Object.entries(TOOLS)) tabs.append(h('button', { role: 'tab', type: 'button', 'data-tool': id, text: t(label), onclick: () => open(id) }));
  ctx.onLeave(() => sub?.leave());
  view.append(h('div', { class: 'actions' }, tabs), panel);
  open(current);
}
