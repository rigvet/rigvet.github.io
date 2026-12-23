/* Network tools. Same method and endpoints as the desktop app (src/Rigvet.Core/Network/SpeedTest.cs).
   Requests go out only when the user presses a button: speed.cloudflare.com (speed test, connection),
   cloudflare-dns.com (DNS), and the host the user types (HTTP ping). */
import { h, page, card, kv, note, btn, table, copyText, errorLine, pill, fmt, U } from '../ui.js';
import * as P from '../probes.js';
import { saveResult } from '../report.js';
import { t, tn, locale } from '../i18n.js';

const CF = 'https://speed.cloudflare.com';
const CFG = {
  latencySamples: 20,
  warmupFrac: 0.25,
  windowMs: 800,
  down: { duration: 10000, streams: 6, startBytes: 1e6, maxBytes: 1e8 },
  up: { duration: 10000, streams: 4, startBytes: 5e5, maxBytes: 5e7 },
};
const SCALE = [0, 1, 5, 10, 25, 50, 100, 250, 500, 1000];
const now = () => performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtSpeed = (v) => (v > 0 ? v : 0).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const unreachable = (host) => t('{0} is unreachable (offline, or blocked by a content blocker?)', host);
const ms = (v, d = 0) => `${fmt.num(v, d)} ${U.ms}`;

/* ---------- Gauge ---------- */
const G = { CX: 120, CY: 118, R: 92, A0: -120, A1: 120 };
const SVGNS = 'http://www.w3.org/2000/svg';
function polar(r, deg) { const a = (deg * Math.PI) / 180; return [G.CX + r * Math.sin(a), G.CY - r * Math.cos(a)]; }
function fracOf(v) {
  if (!(v > 0)) return 0;
  const n = SCALE.length - 1;
  for (let i = 1; i <= n; i++) if (v <= SCALE[i]) return (i - 1 + (v - SCALE[i - 1]) / (SCALE[i] - SCALE[i - 1])) / n;
  return 1;
}
function svg(tag, attrs, text) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}

class Gauge {
  constructor(el, label) {
    this.value = 0; this.shown = 0; this.shownNum = 0; this.peak = 0; this.raf = 0;
    const [x0, y0] = polar(G.R, G.A0), [x1, y1] = polar(G.R, G.A1);
    const arc = `M${x0.toFixed(2)} ${y0.toFixed(2)}A${G.R} ${G.R} 0 1 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    const root = svg('svg', { viewBox: '0 0 240 200', role: 'img', 'aria-label': label });
    root.append(svg('path', { class: 'track', d: arc }));
    this.valueEl = svg('path', { class: 'value', d: arc, pathLength: '1000', 'stroke-dasharray': '0 1000' });
    root.append(this.valueEl);
    SCALE.forEach((v, i) => {
      const deg = G.A0 + (i / (SCALE.length - 1)) * (G.A1 - G.A0);
      const [ax, ay] = polar(G.R - 9, deg), [bx, by] = polar(G.R - 14, deg), [lx, ly] = polar(G.R - 24, deg);
      root.append(svg('line', { class: 'tick', x1: ax.toFixed(1), y1: ay.toFixed(1), x2: bx.toFixed(1), y2: by.toFixed(1) }));
      root.append(svg('text', { class: 'scale', x: lx.toFixed(1), y: ly.toFixed(1) }, String(v)));
    });
    this.peakEl = svg('line', { class: 'peak', x1: G.CX, y1: G.CY - G.R - 8, x2: G.CX, y2: G.CY - G.R + 8 });
    this.readout = svg('text', { class: 'readout', x: G.CX, y: G.CY + 10 }, fmtSpeed(0));
    root.append(this.peakEl, this.readout, svg('text', { class: 'unit', x: G.CX, y: G.CY + 28 }, U.Mbps.toUpperCase()),
      svg('text', { class: 'glabel', x: G.CX, y: G.CY + 66 }, label.toUpperCase()));
    this.peakText = h('b', { text: '-' });
    this.bytesText = h('b', { text: '-' });
    el.append(root, h('figcaption', null, h('span', null, t('Peak') + ' ', this.peakText), h('span', null, t('Data') + ' ', this.bytesText)));
  }
  set(v) { this.value = Math.max(0, v || 0); this.animate(); }
  setPeak(v) {
    if (v <= this.peak) return;
    this.peak = v;
    const deg = G.A0 + fracOf(v) * (G.A1 - G.A0);
    this.peakEl.setAttribute('transform', `rotate(${deg.toFixed(2)} ${G.CX} ${G.CY})`);
    this.peakEl.classList.add('show');
    this.peakText.textContent = `${fmtSpeed(v)} ${U.Mbps}`;
  }
  setBytes(b) { this.bytesText.textContent = b ? fmt.bytes(b) : '-'; }
  reset() { this.set(0); this.peak = 0; this.peakEl.classList.remove('show'); this.peakText.textContent = '-'; this.setBytes(0); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  animate() {
    if (this.raf) return;
    const step = () => {
      const target = fracOf(this.value);
      this.shown += (target - this.shown) * 0.18;
      this.shownNum += (this.value - this.shownNum) * 0.22;
      const settled = Math.abs(target - this.shown) < 0.001 && Math.abs(this.value - this.shownNum) < 0.005;
      if (settled) { this.shown = target; this.shownNum = this.value; }
      this.valueEl.setAttribute('stroke-dasharray', `${(this.shown * 1000).toFixed(1)} 1000`);
      const text = fmtSpeed(this.shownNum);
      if (this.readout.textContent !== text) {
        this.readout.textContent = text;
        this.readout.style.fontSize = ({ 4: 32, 5: 30, 6: 27, 7: 22 })[text.length] + 'px';
      }
      this.raf = settled ? 0 : requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}

/* ---------- Measurement ---------- */
function cfMeta(headers) {
  const get = (k) => headers.get('cf-meta-' + k) || null;
  return { ip: get('ip'), city: get('city'), country: get('country'), colo: get('colo'), asn: get('asn'), lat: get('latitude'), lon: get('longitude'), timezone: get('timezone') };
}

async function measureLatency(n, signal, onSample) {
  const samples = [];
  let meta = null;
  for (let i = 0; i <= n; i++) {
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    const t0 = now();
    const r = await fetch(`${CF}/__down?bytes=0`, { cache: 'no-store', signal });
    await r.arrayBuffer();
    const dt = now() - t0;
    if (i === 0) { meta = cfMeta(r.headers); continue; } // the first request pays for the connection setup
    samples.push(dt);
    onSample(i / n, summarize(samples));
  }
  return { ...summarize(samples), meta };
}

function summarize(s) {
  const sorted = [...s].sort((a, b) => a - b);
  let jitter = 0;
  for (let i = 1; i < s.length; i++) jitter += Math.abs(s[i] - s[i - 1]);
  return { ping: sorted[Math.floor((sorted.length - 1) / 2)], jitter: s.length > 1 ? jitter / (s.length - 1) : 0, min: sorted[0], max: sorted[sorted.length - 1] };
}

let uploadBase = null;
function uploadBlob(size) {
  if (!uploadBase) {
    uploadBase = new Uint8Array(1 << 20);
    for (let o = 0; o < uploadBase.length; o += 65536) crypto.getRandomValues(uploadBase.subarray(o, o + 65536));
  }
  const parts = [];
  for (let left = size; left > 0; left -= uploadBase.length) {
    const n = Math.min(left, uploadBase.length);
    parts.push(n === uploadBase.length ? uploadBase : uploadBase.subarray(0, n));
  }
  return new Blob(parts, { type: 'application/octet-stream' });
}

async function runTransfer(kind, signal, { onLive, onProgress }) {
  const c = CFG[kind];
  const start = now(), end = start + c.duration;
  let total = 0, errors = 0;
  const aborters = new Set();
  const samples = [{ t: start, b: 0 }];
  const stopAll = () => { for (const a of aborters) a(); };
  signal.addEventListener('abort', stopAll);
  const over = () => now() >= end || signal.aborted;

  async function downStream() {
    let size = c.startBytes;
    while (!over()) {
      const ac = new AbortController();
      const abort = () => ac.abort();
      aborters.add(abort);
      const t0 = now();
      try {
        const r = await fetch(`${CF}/__down?bytes=${size}`, { cache: 'no-store', signal: ac.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const reader = r.body.getReader();
        for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; }
      } catch (_) {
        if (over()) break;
        errors++;
        await sleep(250);
      }
      aborters.delete(abort);
      if (now() - t0 < 1500) size = Math.min(size * 2, c.maxBytes);
      if (errors > 20) break;
    }
  }

  function upOnce(size) {
    return new Promise((resolve) => {
      const x = new XMLHttpRequest();
      let sent = 0;
      const abort = () => x.abort();
      aborters.add(abort);
      x.open('POST', `${CF}/__up`);
      x.upload.onprogress = (e) => { total += e.loaded - sent; sent = e.loaded; };
      x.onloadend = () => {
        aborters.delete(abort);
        if (x.status === 200) { total += size - sent; sent = size; } else if (!over()) errors++;
        resolve();
      };
      x.send(uploadBlob(size));
    });
  }

  async function upStream() {
    let size = c.startBytes;
    while (!over()) {
      const t0 = now();
      await upOnce(size);
      if (now() - t0 < 1500) size = Math.min(size * 2, c.maxBytes);
      if (errors > 20) break;
    }
  }

  const streams = Array.from({ length: c.streams }, (_, i) => sleep(i * 60).then(kind === 'down' ? downStream : upStream));
  const sampler = setInterval(() => {
    const tt = now();
    samples.push({ t: tt, b: total });
    let j = samples.length - 1;
    while (j > 0 && tt - samples[j - 1].t <= CFG.windowMs) j--;
    const ref = samples[Math.max(0, j - 1)];
    onLive(tt > ref.t ? ((total - ref.b) * 8) / (tt - ref.t) / 1000 : 0, total);
    onProgress(Math.min(1, (tt - start) / c.duration));
    if (over()) stopAll();
  }, 100);

  try {
    await Promise.all(streams);
  } finally {
    clearInterval(sampler);
    stopAll();
    signal.removeEventListener('abort', stopAll);
  }
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
  const tEnd = now();
  if (total === 0) throw new Error(t(kind === 'down' ? 'Download failed: {0}' : 'Upload failed: {0}', unreachable('speed.cloudflare.com')));
  const warmT = start + c.duration * CFG.warmupFrac;
  const warm = samples.find((s) => s.t >= warmT) || samples[0];
  return { mbps: ((total - warm.b) * 8) / (tEnd - warm.t) / 1000, bytes: total };
}

function countryName(cc) {
  try { return new Intl.DisplayNames([locale()], { type: 'region' }).of(cc); } catch (_) { return cc; }
}

function connRows(m) {
  const coords = m.lat != null && m.lon != null && !isNaN(m.lat) && !isNaN(m.lon)
    ? h('a', { href: `https://www.openstreetmap.org/?mlat=${+m.lat}&mlon=${+m.lon}#map=10/${+m.lat}/${+m.lon}`, target: '_blank', rel: 'noopener', text: `${fmt.num(+m.lat, 3)}, ${fmt.num(+m.lon, 3)}` })
    : null;
  const ip = m.ip ? h('span', null, h('span', { class: 'mono', text: m.ip }), ' ', pill(m.ip.includes(':') ? 'IPv6' : 'IPv4'), ' ',
    btn(t('Copy'), (e) => copyText(m.ip, e.currentTarget))) : null;
  return [
    [t('Public IP'), ip],
    [t('Network'), m.asn ? 'AS' + m.asn : null],
    [t('Location'), [m.city, m.country && countryName(m.country)].filter(Boolean).join(', ') || null],
    [t('Time zone'), m.timezone],
    [t('Coordinates'), coords],
    [t('Test server'), m.colo ? 'Cloudflare ' + m.colo : null],
  ];
}

/* ---------- Speed test ---------- */
export function speedtest(view, ctx) {
  page(view, t('Speed test'), t('Measures your connection against Cloudflare\'s network, the same way the Rigvet app does. Results depend on this device, the browser and Wi-Fi as well as your line.'));
  const c = card(t('Speed test'));
  const down = h('figure', { class: 'gauge' });
  const up = h('figure', { class: 'gauge' });
  const ping = h('b', { text: '-' }), jitter = h('b', { text: '-' });
  const startBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', text: t('Start') });
  const steps = h('ol', { class: 'steps', 'aria-label': t('Test progress') },
    h('li', { 'data-step': 'latency', text: t('Ping') }), h('li', { 'data-step': 'down', text: t('Download') }), h('li', { 'data-step': 'up', text: t('Upload') }));
  const bar = h('i');
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite', text: t('Ready. Nothing is sent until you press Start.') });
  c.body.append(h('div', { class: 'dash' }, down,
    h('div', { class: 'center' },
      h('div', { class: 'metrics' },
        h('div', { class: 'metric' }, h('span', { text: t('Ping') }), ping, h('small', { text: U.ms })),
        h('div', { class: 'metric' }, h('span', { text: t('Jitter') }), jitter, h('small', { text: U.ms }))),
      startBtn, steps, h('div', { class: 'progress', 'aria-hidden': 'true' }, bar), status),
    up));
  const conn = card(t('Your connection'));
  conn.body.append(kv(connRows({}).map(([k]) => [k, '-'])), note(t('Filled in from Cloudflare\'s reply during the test. The location is estimated from your IP address and often points to your provider\'s hub.')));
  view.append(c.el, conn.el);
  const gDown = new Gauge(down, t('Download')), gUp = new Gauge(up, t('Upload'));
  ctx.onLeave(() => { gDown.stop(); gUp.stop(); });

  const setStep = (step) => {
    const order = ['latency', 'down', 'up'];
    const idx = order.indexOf(step);
    steps.querySelectorAll('li').forEach((li) => {
      const i = order.indexOf(li.dataset.step);
      li.classList.toggle('active', i === idx);
      li.classList.toggle('done', step === 'done' || (idx >= 0 && i < idx));
    });
  };
  const phase = (p, f) => {
    const w = { latency: [0, 0.08], down: [0.08, 0.54], up: [0.54, 1] }[p];
    bar.style.width = ((w[0] + (w[1] - w[0]) * f) * 100).toFixed(1) + '%';
  };

  let running = false;
  startBtn.addEventListener('click', async () => {
    if (running) return;
    running = true;
    startBtn.disabled = true;
    startBtn.textContent = t('Testing…');
    gDown.reset(); gUp.reset();
    ping.textContent = '-'; jitter.textContent = '-'; bar.style.width = '0';
    status.classList.remove('error');
    try {
      setStep('latency');
      status.textContent = t('Measuring latency…');
      const lat = await measureLatency(CFG.latencySamples, ctx.signal, (f, s) => { phase('latency', f); ping.textContent = fmt.num(s.ping, 0); jitter.textContent = fmt.num(s.jitter, 1); });
      ping.textContent = fmt.num(lat.ping, 0);
      jitter.textContent = fmt.num(lat.jitter, 1);
      conn.body.firstChild.replaceWith(kv(connRows(lat.meta)));
      const res = {};
      for (const kind of ['down', 'up']) {
        const gauge = kind === 'down' ? gDown : gUp;
        setStep(kind);
        status.textContent = tn(CFG[kind].streams, kind === 'down' ? 'Testing download, {n} parallel stream…' : 'Testing upload, {n} parallel stream…',
          kind === 'down' ? 'Testing download, {n} parallel streams…' : 'Testing upload, {n} parallel streams…');
        const r = await runTransfer(kind, ctx.signal, {
          onLive: (mbps, bytes) => { gauge.set(mbps); gauge.setPeak(mbps); gauge.setBytes(bytes); },
          onProgress: (f) => phase(kind, f),
        });
        gauge.set(r.mbps);
        gauge.setBytes(r.bytes);
        res[kind] = r;
      }
      setStep('done');
      bar.style.width = '100%';
      status.textContent = t('Done: ↓ {0} / ↑ {1} {2}', fmtSpeed(res.down.mbps), fmtSpeed(res.up.mbps), U.Mbps) + (lat.meta.colo ? ', ' + t('via Cloudflare {0}', lat.meta.colo) : '');
      saveResult('speedTest', {
        server: 'speed.cloudflare.com' + (lat.meta.colo ? ' (' + lat.meta.colo + ')' : ''),
        downloadMbps: +res.down.mbps.toFixed(2), uploadMbps: +res.up.mbps.toFixed(2),
        pingMs: +lat.ping.toFixed(1), jitterMs: +lat.jitter.toFixed(1),
        downloadBytes: res.down.bytes, uploadBytes: res.up.bytes,
      });
    } catch (e) {
      if (ctx.signal.aborted) return;
      status.textContent = e && e.message ? e.message.replace('Failed to fetch', unreachable('speed.cloudflare.com')) : t('Test failed');
      status.classList.add('error');
      setStep('none');
    } finally {
      running = false;
      startBtn.disabled = false;
      startBtn.textContent = t('Run again');
    }
  });
}

/* ---------- Connection ---------- */
export function connection(view, ctx) {
  page(view, t('Connection'), t('What the browser knows about the connection, and what Cloudflare sees when you ask.'));
  const local = card(t('This device'));
  const renderLocal = () => {
    const c = P.connection();
    local.body.textContent = '';
    local.body.append(kv([
      [t('Status'), c.online ? t('Online') : t('Offline'), c.online ? 'ok' : 'warn'],
      [t('Connection type'), c.type],
      [t('Behaves like'), c.effectiveType ? c.effectiveType.toUpperCase() : null],
      [t('Bandwidth estimate'), c.downlinkMbps != null ? `${fmt.num(c.downlinkMbps, 1)} ${U.Mbps}` : null],
      [t('Round-trip estimate'), c.rttMs != null ? ms(c.rttMs) : null],
      [t('Data saver'), c.saveData == null ? null : c.saveData ? t('On') : t('Off')],
    ]), note(t('The estimates come from the browser\'s recent traffic and are rounded (bandwidth is capped at 10 Mbps in Chrome). Only Chromium browsers report them.')));
  };
  ctx.every(renderLocal, 2000);
  const out = h('div', null, note(t('Press Look up to ask speed.cloudflare.com once. No other service is asked.')));
  const err = errorLine();
  const pub = card(t('Public address'), { actions: [btn(t('Look up'), async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    err.textContent = '';
    try {
      const url = `${CF}/__down?bytes=0&r=${Math.random().toString(36).slice(2)}`;
      const r = await fetch(url, { cache: 'no-store', signal: ctx.signal });
      const meta = cfMeta(r.headers);
      const entry = performance.getEntriesByName(url).pop();
      const proto = entry?.nextHopProtocol ? ({ h3: 'HTTP/3', h2: 'HTTP/2', 'http/1.1': 'HTTP/1.1' })[entry.nextHopProtocol] || entry.nextHopProtocol : null;
      out.textContent = '';
      out.append(kv([...connRows(meta), [t('HTTP version'), proto]]));
    } catch (ex) {
      if (!ctx.signal.aborted) err.textContent = ex.message === 'Failed to fetch' ? unreachable('speed.cloudflare.com') : ex.message;
    } finally { b.disabled = false; }
  })] });
  pub.body.append(out, err);
  view.append(local.el, pub.el, note(t('Local addresses, adapters, gateway, DNS servers and Wi-Fi signal are hidden from websites; the Windows app shows them.')));
}

/* ---------- HTTP ping ---------- */
export function ping(view, ctx) {
  page(view, t('HTTP ping'), t('Times HTTPS requests to a site. Browsers can\'t send real (ICMP) pings, so this includes the server\'s response time and is a little higher than ping would show.'));
  const c = card(t('Ping'));
  const input = h('input', { type: 'text', class: 'grow', value: '1.1.1.1', 'aria-label': t('Host or URL'), autocomplete: 'off', spellcheck: 'false' });
  const count = h('select', { 'aria-label': t('Number of requests') }, [5, 10, 20, 50].map((n) => h('option', { value: String(n), text: tn(n, '{n} request', '{n} requests'), selected: n === 10 })));
  const go = h('button', { class: 'btn btn-primary', type: 'submit', text: t('Ping') });
  const out = h('div');
  const err = errorLine();
  const form = h('form', { class: 'row' }, input, count, go);
  c.body.append(form, out, err, note(t('Sends plain HTTPS requests (no cookies, nothing is read) only to the host you enter. The first request includes DNS, TCP and TLS setup and is shown separately.')));
  view.append(c.el);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    let raw = input.value.trim();
    if (!raw) return;
    if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
    let url;
    try { url = new URL(raw); } catch (_) { err.textContent = t('Enter a host name, IP address or https:// URL.'); return; }
    if (url.protocol !== 'https:' && location.protocol === 'https:') { err.textContent = t('Only https:// works from this page.'); return; }
    go.disabled = true;
    const n = +count.value;
    const tbody = h('tbody');
    const summary = h('div');
    out.textContent = '';
    out.append(summary, h('div', { class: 'table-wrap' }, h('table', { class: 'data' }, h('thead', null, h('tr', null, h('th', { text: '#' }), h('th', { text: t('Time') }), h('th', { text: t('Result') }))), tbody)));
    const one = async (i) => {
      const t0 = now();
      const label = i === 0 ? t('setup') : String(i);
      try {
        await fetch(url.href, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.any ? AbortSignal.any([ctx.signal, AbortSignal.timeout(5000)]) : ctx.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
        const v = now() - t0;
        tbody.append(h('tr', null, h('td', { text: label }), h('td', { text: ms(v, 1) }), h('td', { text: t('reply') })));
        return v;
      } catch (ex) {
        if (ctx.signal.aborted) throw ex;
        tbody.append(h('tr', null, h('td', { text: label }), h('td', { text: '-' }), h('td', { class: 'tone-bad', text: ex.name === 'TimeoutError' ? t('timeout') : t('failed') })));
        return null;
      }
    };
    try {
      const setup = await one(0);
      const times = [];
      let lost = 0;
      for (let i = 1; i <= n; i++) {
        const v = await one(i);
        if (v == null) lost++; else times.push(v);
        const s = times.length ? summarize(times) : null;
        summary.textContent = '';
        summary.append(kv([
          [t('Host'), url.host],
          [t('Connection setup'), setup != null ? ms(setup) : t('failed')],
          [t('Round trip'), s ? t('{0} min / {1} median / {2} max {3}', fmt.num(s.min, 0), fmt.num(s.ping, 0), fmt.num(s.max, 0), U.ms) : '-'],
          [t('Jitter'), s ? ms(s.jitter, 1) : '-'],
          [t('Failed'), t('{0} of {1}', lost, i), lost ? 'warn' : null],
        ]));
        await sleep(400);
      }
      if (times.length) saveResult('httpPing', { host: url.host, requests: n, failed: lost, setupMs: setup && +setup.toFixed(1), ...Object.fromEntries(Object.entries(summarize(times)).map(([k, v]) => [k + 'Ms', +v.toFixed(1)])) });
    } catch (_) { /* left the page */ } finally { go.disabled = false; }
  });
}

/* ---------- DNS ---------- */
const DNS_TYPES = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 15: 'MX', 16: 'TXT', 28: 'AAAA', 33: 'SRV', 46: 'RRSIG', 65: 'HTTPS', 257: 'CAA' };
const DNS_STATUS = { 0: 'OK', 1: 'Format error', 2: 'Server failure', 3: 'No such domain (NXDOMAIN)', 4: 'Not implemented', 5: 'Refused' };
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const HOSTNAME = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9-_]{0,61}[a-z0-9])?)(\.[a-z0-9_]([a-z0-9-_]{0,61}[a-z0-9])?)*$/;

function reverseName(ip) {
  if (IPV4.test(ip)) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  if (ip.includes(':')) {
    const [head, tail = ''] = ip.split('::');
    const hh = head ? head.split(':') : [], tt = tail ? tail.split(':') : [];
    if (!ip.includes('::') && hh.length !== 8) return null;
    const groups = [...hh, ...Array(8 - hh.length - tt.length).fill('0'), ...tt];
    if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
    return groups.map((g) => g.padStart(4, '0')).join('').split('').reverse().join('.') + '.ip6.arpa';
  }
  return null;
}
function normalizeHost(input) {
  let s = input.trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '');
  if (s.startsWith('[')) s = s.slice(1, s.indexOf(']'));
  else if ((s.match(/:/g) || []).length === 1) s = s.split(':')[0];
  return s.replace(/\.$/, '');
}

export function dns(view, ctx) {
  page(view, t('DNS lookup'), t('Looks up any record through Cloudflare\'s public resolver (1.1.1.1) over HTTPS.'));
  const c = card(t('Lookup'));
  const name = h('input', { type: 'text', class: 'grow', value: 'example.com', 'aria-label': t('Host name or IP address'), autocomplete: 'off', spellcheck: 'false' });
  const type = h('select', { 'aria-label': t('Record type') }, ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'HTTPS', 'SRV', 'PTR'].map((x) => h('option', { text: x })));
  const go = h('button', { class: 'btn btn-primary', type: 'submit', text: t('Look up') });
  const form = h('form', { class: 'row' }, name, type, go);
  const out = h('div');
  const err = errorLine();
  c.body.append(form, out, err, note(t('The answer can differ from what your own DNS server says. An IP address is looked up in reverse (PTR).')));
  view.append(c.el);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    out.textContent = '';
    const host = normalizeHost(name.value);
    let rt = type.value, q = host;
    const rev = reverseName(host);
    if (rev) { q = rev; rt = 'PTR'; type.value = 'PTR'; } else if (!HOSTNAME.test(host)) { err.textContent = t('Enter a host name such as example.com, or an IP address.'); return; }
    go.disabled = true;
    try {
      const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(q)}&type=${rt}`, { headers: { accept: 'application/dns-json' }, cache: 'no-store', signal: ctx.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      const answers = d.Answer || [];
      out.append(note(answers.length
        ? tn(answers.length, '{n} record', '{n} records') + (d.AD ? ' · ' + t('DNSSEC validated') : '')
        : t('{0}: no {1} records for {2}.', t(DNS_STATUS[d.Status] || 'Status {0}', d.Status), rt, q)));
      if (answers.length) out.append(table([t('Name'), t('Type'), 'TTL', t('Value')], answers.map((a) => [a.name.replace(/\.$/, ''), DNS_TYPES[a.type] || String(a.type), t('{0} s', a.TTL), a.data])));
    } catch (ex) {
      if (!ctx.signal.aborted) err.textContent = t('Lookup failed: {0}', ex.message === 'Failed to fetch' ? unreachable('cloudflare-dns.com') : ex.message);
    } finally { go.disabled = false; }
  });
}

/* ---------- Network commands ---------- */
const T1 = '1.1.1.1';
const COMMANDS = [
  { t: 'Network configuration', d: 'Interfaces, local IP, gateway, DNS servers', win: 'ipconfig /all', mac: 'ifconfig', linux: 'ip addr show' },
  { t: 'Public IP from the terminal', d: 'What the internet sees you as', win: 'curl.exe -s ifconfig.me', mac: 'curl -s ifconfig.me', linux: 'curl -s ifconfig.me' },
  { t: 'Ping', d: 'Reachability and round-trip time', win: `ping -n 10 ${T1}`, mac: `ping -c 10 ${T1}`, linux: `ping -c 10 ${T1}` },
  { t: 'Traceroute', d: 'Every hop between you and a host', win: `tracert ${T1}`, mac: `traceroute ${T1}`, linux: `traceroute ${T1}` },
  { t: 'Packet loss per hop', d: 'Ping and traceroute combined, over time', win: `pathping ${T1}`, mac: `sudo mtr ${T1}`, linux: `mtr -rw ${T1}` },
  { t: 'DNS lookup', d: 'Resolve a name with a specific resolver', win: `nslookup example.com ${T1}`, mac: `dig @${T1} example.com`, linux: `dig @${T1} example.com` },
  { t: 'Flush the DNS cache', d: 'Clear stale DNS entries', win: 'ipconfig /flushdns', mac: 'sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder', linux: 'resolvectl flush-caches' },
  { t: 'Routing table', d: 'Default gateway and routes', win: 'route print', mac: 'netstat -rn', linux: 'ip route' },
  { t: 'Listening ports and connections', d: 'What is open and talking on this machine', win: 'netstat -ano', mac: 'lsof -i -P -n | grep LISTEN', linux: 'ss -tulpn' },
  { t: 'Test a TCP port', d: 'Is a remote port reachable?', win: 'Test-NetConnection example.com -Port 443', mac: 'nc -vz example.com 443', linux: 'nc -vz example.com 443' },
  { t: 'Wi-Fi details', d: 'Signal, channel, link rate', win: 'netsh wlan show interfaces', mac: 'system_profiler SPAirPortDataType', linux: 'nmcli dev wifi' },
  { t: 'Renew the DHCP lease', d: 'Get a fresh address from the router', win: 'ipconfig /release; ipconfig /renew', mac: 'sudo ipconfig set en0 DHCP', linux: 'sudo dhclient -r; sudo dhclient' },
  { t: 'ARP table', d: 'Devices seen on your local network', win: 'arp -a', mac: 'arp -a', linux: 'ip neigh' },
  { t: 'Speed test from the terminal', d: 'Download throughput (macOS: full test)',
    win: 'curl.exe -o NUL -w "%{speed_download} bytes/s" "https://speed.cloudflare.com/__down?bytes=100000000"',
    mac: 'networkQuality -v',
    linux: 'curl -o /dev/null -w "%{speed_download} bytes/s\\n" "https://speed.cloudflare.com/__down?bytes=100000000"' },
];

export function detectOS() {
  const p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent;
  if (/win/i.test(p)) return 'win';
  if (/mac|iphone|ipad/i.test(p)) return 'mac';
  return 'linux';
}

/** A copy-ready command list with a Windows / macOS / Linux switch. Shared with the OS tools page. */
export function commandList(commands, storageKey) {
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': t('Operating system') },
    [['win', 'Windows'], ['mac', 'macOS'], ['linux', 'Linux']].map(([os, label]) => h('button', { role: 'tab', type: 'button', 'data-os': os, text: label })));
  const list = h('ul', { class: 'cmds' });
  const render = (os) => {
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.os === os)));
    list.textContent = '';
    for (const c of commands) {
      if (!c[os]) continue;
      list.append(h('li', null, h('div', { class: 't', text: t(c.t) }), h('div', { class: 'd', text: t(c.d) }),
        h('div', { class: 'line' }, h('code', { text: c[os] }), btn(t('Copy'), (e) => copyText(c[os], e.currentTarget)))));
    }
    try { localStorage.setItem(storageKey, os); } catch (_) { /* private mode */ }
  };
  tabs.addEventListener('click', (e) => { const b = e.target.closest('button[data-os]'); if (b) render(b.dataset.os); });
  let saved = null;
  try { saved = localStorage.getItem(storageKey); } catch (_) { /* private mode */ }
  render(['win', 'mac', 'linux'].includes(saved) ? saved : detectOS());
  return { tabs, list };
}

export function commands(view) {
  page(view, t('Network commands'), t('What the browser can\'t do, your terminal can. Copy a command and run it in Terminal, PowerShell or Command Prompt.'));
  const { tabs, list } = commandList(COMMANDS, 'rigvet-web-os');
  const c = card(t('Commands'), { actions: [tabs] });
  c.body.append(list);
  view.append(c.el);
}
