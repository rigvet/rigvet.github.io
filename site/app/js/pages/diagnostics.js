import { h, page, card, kv, note, btn, table, stat, setStat, fmt, pill, errorLine, U } from '../ui.js';
import * as P from '../probes.js';
import { saveResult, fieldLabel } from '../report.js';
import { t, tn } from '../i18n.js';

/* ---------- Dashboard ---------- */
export async function dashboard(view, ctx) {
  page(view, t('Dashboard'), t('Live readings while this page is open. Browsers don\'t expose CPU or memory load as numbers; CPU pressure is the browser\'s own estimate.'));
  const live = card(t('Live'));
  const grid = h('div', { class: 'stats' },
    stat(t('Battery'), 'bat'), stat(t('Power'), 'power'), stat(t('CPU pressure'), 'pressure'), stat(t('Frame rate'), 'fps', U.fps),
    stat(t('Main-thread delay'), 'lag', U.ms), stat(t('Page memory'), 'heap'), stat(t('Network'), 'net'), stat(t('Round trip (estimate)'), 'rtt', U.ms),
    stat(t('Open for'), 'open'));
  live.body.append(grid);
  view.append(live.el);
  const started = performance.now();
  const na = t('n/a');

  let batt = null;
  if (navigator.getBattery) {
    try {
      batt = await navigator.getBattery();
      const upd = () => {
        setStat(grid, 'bat', fmt.pct(batt.level) || '-');
        setStat(grid, 'power', batt.charging ? t('Charging') : t('On battery'));
      };
      upd();
      batt.addEventListener('levelchange', upd);
      batt.addEventListener('chargingchange', upd);
      ctx.onLeave(() => { batt.removeEventListener('levelchange', upd); batt.removeEventListener('chargingchange', upd); });
    } catch (_) { batt = null; }
  }
  if (!batt) { setStat(grid, 'bat', na); setStat(grid, 'power', na); }

  // CPU pressure (Chromium): nominal, fair, serious, critical.
  const PRESSURE = { nominal: 'Nominal', fair: 'Fair', serious: 'Serious', critical: 'Critical' };
  if ('PressureObserver' in window) {
    try {
      const obs = new PressureObserver((recs) => setStat(grid, 'pressure', t(PRESSURE[recs[recs.length - 1].state] || recs[recs.length - 1].state)));
      await obs.observe('cpu', { sampleInterval: 1000 });
      setStat(grid, 'pressure', t('Waiting…'));
      ctx.onLeave(() => obs.disconnect());
    } catch (_) { setStat(grid, 'pressure', t('Blocked')); }
  } else setStat(grid, 'pressure', na);

  let frames = 0, raf = 0;
  const loop = () => { frames++; raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  ctx.onLeave(() => cancelAnimationFrame(raf));

  // Main-thread delay: how late a 250 ms timer fires (high when the device or the browser is busy).
  let lagMax = 0, lagTimer = 0, expect = performance.now() + 250;
  const lagTick = () => {
    const now = performance.now();
    lagMax = Math.max(lagMax, now - expect);
    expect = now + 250;
    lagTimer = setTimeout(lagTick, 250);
  };
  lagTimer = setTimeout(lagTick, 250);
  ctx.onLeave(() => clearTimeout(lagTimer));

  let last = performance.now();
  ctx.every(() => {
    const now = performance.now();
    setStat(grid, 'fps', Math.round((frames * 1000) / (now - last)) || '-');
    frames = 0; last = now;
    setStat(grid, 'lag', Math.max(0, Math.round(lagMax)));
    lagMax = 0;
    const m = P.memory();
    setStat(grid, 'heap', m.jsHeapUsed ? fmt.bytes(m.jsHeapUsed) : na);
    const c = P.connection();
    setStat(grid, 'net', c.online ? (c.effectiveType ? c.effectiveType.toUpperCase() : t('Online')) : t('Offline'));
    setStat(grid, 'rtt', c.rttMs ?? na);
    setStat(grid, 'open', fmt.dur((now - started) / 1000));
  }, 1000);
  view.append(note(t('Polling stops when you leave this page or hide the tab.')));
}

/* ---------- System & browser ---------- */
export async function system(view, ctx) {
  page(view, t('System & browser'), t('What any website can read about this device and browser, without asking for a permission.'));
  const s = await P.system();
  if (ctx.signal.aborted) return;
  const support = P.osSupport(s);
  const grid = h('div', { class: 'grid' });
  const os = card(t('Operating system'));
  os.body.append(kv([
    [t('System'), P.osDisplayName(s)],
    support ? [t('Support'), support.text, support.tone] : null,
    [t('Platform version'), s.platformVersion],
    [t('Architecture'), s.architecture ? `${s.architecture}${s.bitness ? ', ' + t('{0}-bit', s.bitness) : ''}` : null],
    s.wow64 ? [t('Browser build'), t('32-bit browser on 64-bit Windows'), 'warn'] : null,
    [t('Device model'), s.model || (s.mobile ? null : t('Not reported for computers'))],
    [t('Form factor'), s.formFactors?.join(', ') || (s.mobile ? t('Mobile') : t('Desktop'))],
  ]));
  const br = card(t('Browser'));
  br.body.append(kv([
    [t('Browser'), `${s.browser} ${s.browserVersion || ''}`],
    [t('Engine'), s.engine],
    [t('Brands'), s.brands?.join(', ')],
    [t('Secure context'), fmt.yes(s.secureContext)],
    [t('Cross-origin isolated'), fmt.yes(s.crossOriginIsolated)],
    [t('Built-in PDF viewer'), fmt.yes(s.pdfViewer)],
    [t('Automated (WebDriver)'), fmt.yes(s.webdriver), s.webdriver ? 'warn' : null],
  ]));
  const loc = card(t('Language & region'));
  loc.body.append(kv([
    [t('Languages'), s.languages.join(', ')],
    [t('Locale'), s.locale],
    [t('Time zone'), s.timeZone],
    [t('Clock'), s.hourCycle === 'h23' || s.hourCycle === 'h24' ? t('24-hour') : s.hourCycle ? t('12-hour') : null],
    [t('Local time'), new Date().toString()],
  ]));
  const priv = card(t('Privacy settings'));
  priv.body.append(kv([
    [t('Cookies'), s.cookies ? t('Allowed') : t('Blocked')],
    [t('Do Not Track'), s.doNotTrack == null ? t('Not set') : fmt.yes(s.doNotTrack)],
    [t('Global Privacy Control'), s.globalPrivacyControl == null ? t('Not supported') : fmt.yes(s.globalPrivacyControl)],
  ]));
  const raw = card(t('User-Agent string'), { wide: true });
  raw.body.append(h('p', { class: 'out', text: s.userAgent }),
    note(t('Browsers freeze parts of this string (for example macOS 10.15.7, Windows NT 10.0 for both 10 and 11), so the values above come from Client Hints where available.')));
  grid.append(os.el, br.el, loc.el, priv.el, raw.el);
  view.append(grid);
}

/* ---------- Battery ---------- */
export async function battery(view, ctx) {
  page(view, t('Battery'), t('Charge level and state, as the browser reports them.'));
  const c = card(t('Battery'));
  view.append(c.el);
  if (!navigator.getBattery) {
    c.body.append(kv([[t('Battery status'), null]]), note(t('Only Chromium browsers (Chrome, Edge, Opera, Samsung Internet) report the battery; Firefox and Safari removed it for privacy.')));
    return;
  }
  let b;
  try { b = await navigator.getBattery(); } catch (_) { c.body.append(kv([[t('Battery status'), t('Blocked by the browser or a policy')]])); return; }
  const render = () => {
    c.body.textContent = '';
    const noBattery = b.charging && b.level === 1 && b.chargingTime === 0 && !isFinite(b.dischargingTime);
    c.body.append(kv([
      [t('Charge'), fmt.pct(b.level), b.level < 0.2 && !b.charging ? 'warn' : null],
      [t('State'), b.charging ? (b.level === 1 ? t('Plugged in, full') : t('Charging')) : t('On battery')],
      [t('Full in'), b.charging && isFinite(b.chargingTime) && b.chargingTime > 0 ? fmt.dur(b.chargingTime) : '-'],
      [t('Empty in'), !b.charging && isFinite(b.dischargingTime) ? fmt.dur(b.dischargingTime) : '-'],
    ]), h('div', { class: 'meter' + (b.level < 0.2 ? ' warn' : '') }, h('i', { style: `width:${(b.level * 100).toFixed(0)}%` })),
    noBattery ? note(t('This looks like a device without a battery (or one that reports it as always full on mains).')) : null);
  };
  render();
  const EVENTS = ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange'];
  for (const ev of EVENTS) b.addEventListener(ev, render);
  ctx.onLeave(() => { for (const ev of EVENTS) b.removeEventListener(ev, render); });
  const m = card(t('Not visible to the browser'));
  m.body.append(note(t('Wear level, design and full-charge capacity, cycle count, chemistry and capacity history need the Rigvet app for Windows.')));
  view.append(m.el);
}

/* ---------- CPU ---------- */
export function cpu(view, ctx) {
  page(view, t('CPU'), t('Browsers don\'t reveal the CPU model or clock speed. This page shows what they do reveal and measures the CPU instead.'));
  const c = P.cpu();
  const info = card(t('Processor'));
  info.body.append(kv([
    [t('Logical processors'), c.logicalProcessors],
    [t('WebAssembly'), fmt.yes(c.wasm)],
    [t('WebAssembly SIMD'), fmt.yes(c.wasmSimd)],
    [t('Shared-memory threads'), c.wasmThreads ? t('Yes') : t('No (needs cross-origin isolation)')],
    [t('CPU pressure readings'), c.computePressure ? t('Yes (see Dashboard)') : t('No')],
  ]), note(t('Browsers may report fewer logical processors than the device has (Safari caps it at 8; privacy modes at 2 or 4).')));
  view.append(info.el);

  const bench = card(t('CPU benchmark'));
  const stats = h('div', { class: 'stats' }, stat(t('Single thread'), 'st', U.MBps), stat(t('All threads'), 'mt', U.MBps), stat(t('Scaling'), 'scale', '×'));
  const status = note(t('SHA-256 hashing in Web Workers, 3 seconds per run. Higher is faster. Close other tabs for a steady result; plug in laptops.'));
  const err = errorLine();
  const workers = new Set();
  ctx.onLeave(() => { for (const w of workers) w.terminate(); });
  const run = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    err.textContent = '';
    try {
      status.textContent = t('Single thread…');
      const one = await runWorkers(1, workers);
      setStat(stats, 'st', fmt.num(one, 0));
      const n = navigator.hardwareConcurrency || 4;
      status.textContent = tn(n, '{n} thread…', '{n} threads…');
      const all = await runWorkers(n, workers);
      setStat(stats, 'mt', fmt.num(all, 0));
      setStat(stats, 'scale', fmt.num(all / one, 1));
      status.textContent = tn(n, 'Done: {n} thread ran {0} times as fast as one.', 'Done: {n} threads ran {0} times as fast as one.', fmt.num(all / one, 1))
        + ' ' + t('Hashing is integer work; it doesn\'t show GPU or memory speed.');
      saveResult('cpuBenchmark', { method: 'SHA-256, 3 s', singleThreadMBps: Math.round(one), allThreadsMBps: Math.round(all), threads: n });
    } catch (ex) {
      if (!ctx.signal.aborted) err.textContent = t('Benchmark failed: {0}', ex.message || ex);
    } finally { b.disabled = false; }
  };
  bench.body.append(h('div', { class: 'actions' }, btn(t('Run benchmark'), run, 'primary')), stats, status, err);
  view.append(bench.el);
}

function runWorkers(n, set) {
  return Promise.all(Array.from({ length: n }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL('../workers/cpu-worker.js', import.meta.url), { type: 'module' });
    set.add(w);
    w.onmessage = (e) => { set.delete(w); w.terminate(); resolve(e.data); };
    w.onerror = (e) => { set.delete(w); w.terminate(); reject(new Error(e.message || 'worker error')); };
    w.postMessage({ ms: 3000 });
  }))).then((rs) => rs.reduce((s, r) => s + (r.bytes / 1e6) / (r.ms / 1000), 0));
}

/* ---------- GPU ---------- */
export async function gpu(view, ctx) {
  page(view, t('GPU'), t('The graphics adapter as the browser sees it. Some browsers report a generic name on purpose.'));
  const g = await P.gpu();
  if (ctx.signal.aborted) return;
  const grid = h('div', { class: 'grid' });
  const px = (v) => (v ? t('{0} px', v) : null);
  const wgl = card('WebGL');
  if (!g.webgl) wgl.body.append(kv([['WebGL', t('Not available (blocked, or no graphics acceleration)')]]));
  else {
    wgl.body.append(kv([
      [t('Renderer'), g.webgl.renderer, P.isSoftwareRenderer(g.webgl.renderer) ? 'bad' : null],
      [t('Vendor'), g.webgl.vendor],
      [t('Version'), g.webgl.version],
      [t('Shading language'), g.webgl.shadingLanguage],
      ['WebGL 2', fmt.yes(g.webgl2)],
      [t('Max texture size'), px(g.webgl.maxTextureSize)],
      [t('Max viewport'), g.webgl.maxViewport.length ? px(g.webgl.maxViewport.join(' × ')) : null],
      [t('Extensions'), g.webgl.extensions],
    ]));
    if (P.isSoftwareRenderer(g.webgl.renderer)) wgl.body.append(note(t('A software renderer means the browser isn\'t using the graphics card: hardware acceleration is off, the driver is missing, or the GPU is blocked.')));
  }
  const wgpu = card('WebGPU');
  if (!navigator.gpu) wgpu.body.append(kv([['WebGPU', t('Not supported by this browser')]]));
  else if (!g.webgpu || g.webgpu.available === false) wgpu.body.append(kv([['WebGPU', t('Supported, but no adapter available')]]));
  else {
    wgpu.body.append(kv([
      [t('Vendor'), g.webgpu.vendor],
      [t('Architecture'), g.webgpu.architecture],
      [t('Device'), g.webgpu.device || g.webgpu.description],
      [t('Fallback (software) adapter'), fmt.yes(g.webgpu.fallbackAdapter), g.webgpu.fallbackAdapter ? 'warn' : null],
      [t('Max buffer'), fmt.ibytes(g.webgpu.maxBufferSize)],
      [t('Max 2D texture'), px(g.webgpu.maxTexture2D)],
      [t('Max compute invocations'), g.webgpu.maxComputeInvocations],
      [t('Features'), g.webgpu.features.length ? g.webgpu.features.join(', ') : t('None')],
    ]));
  }
  grid.append(wgl.el, wgpu.el);
  view.append(grid, note(t('VRAM size, driver version, clocks and temperatures aren\'t visible to websites. The Windows app shows the adapters and driver.')));
}

/* ---------- Memory ---------- */
export function memory(view, ctx) {
  page(view, t('Memory'), t('How much memory the browser admits to.'));
  const c = card(t('Memory'));
  view.append(c.el);
  const render = () => {
    const m = P.memory();
    c.body.textContent = '';
    c.body.append(kv([
      [t('Device memory'), m.deviceMemoryGB ? t('{0} GB or more', fmt.num(m.deviceMemoryGB, m.deviceMemoryGB < 1 ? 2 : 0)) : null],
      [t('Page heap used'), fmt.bytes(m.jsHeapUsed)],
      [t('Page heap allocated'), fmt.bytes(m.jsHeapTotal)],
      [t('Page heap limit'), fmt.bytes(m.jsHeapLimit)],
    ]), note(t('Device memory is rounded down to a power of two and capped for privacy (at 8 GB in older Chromium versions, 32 GB in newer ones); Firefox and Safari don\'t report it. Modules, speed and slots need the Windows app.')));
  };
  ctx.every(render, 2000);
}

/* ---------- Storage ---------- */
export async function storage(view, ctx) {
  page(view, t('Storage'), t('The space this browser may use for this site. Browsers don\'t show disks or volumes.'));
  const c = card(t('Site storage'));
  view.append(c.el);
  const render = async () => {
    const s = await P.storage();
    if (ctx.signal.aborted) return;
    c.body.textContent = '';
    if (!s.supported) { c.body.append(kv([[t('Storage estimate'), null]])); return; }
    c.body.append(kv([
      [t('May use up to'), fmt.bytes(s.quota)],
      [t('Used by this site'), fmt.bytes(s.usage)],
      [t('Kept when space runs low'), s.persisted == null ? null : s.persisted ? t('Yes') : t('No (the browser may clear it)')],
      [t('Private file system (OPFS)'), fmt.yes(s.opfs)],
    ]));
    if (s.details) c.body.append(table([t('Kind'), t('Used')], Object.entries(s.details).map(([k, v]) => [fieldLabel(k), fmt.bytes(v)])));
    c.body.append(note(t('Chromium allows a site up to about 60 % of the disk; Firefox up to 10 % or 50 % of free space; Safari about 60 % of the disk for installed apps. So the quota hints at the disk size but isn\'t it. Private windows get much less.')));
    if (navigator.storage?.persist && !s.persisted) {
      c.body.append(h('div', { class: 'actions' }, btn(t('Ask to keep this site\'s data'), async () => { await navigator.storage.persist(); render(); })));
    }
  };
  await render();
  const d = card(t('Disks and drive health'));
  d.body.append(note(t('Disk models, volumes, free space per drive and SMART health need the Rigvet app for Windows. The Benchmark page measures this browser\'s storage speed.')));
  view.append(d.el);
}

/* ---------- Ports & devices ---------- */
export async function devices(view, ctx) {
  page(view, t('Ports & devices'), t('Devices the browser can talk to. For USB, HID, serial and Bluetooth the browser only lists devices you pick yourself, one at a time.'));
  const media = card(t('Cameras, microphones and speakers'), {
    actions: [btn(t('Show names'), async () => {
      try {
        const st = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }).catch(() => navigator.mediaDevices.getUserMedia({ audio: true }));
        st.getTracks().forEach((x) => x.stop());
      } catch (_) { /* refused: names stay hidden */ }
      renderMedia();
    })],
  });
  view.append(media.el);
  const renderMedia = async () => {
    const d = await P.devices();
    if (ctx.signal.aborted) return;
    media.body.textContent = '';
    if (!d.mediaDevices) { media.body.append(kv([[t('Media devices'), null]])); return; }
    const m = d.mediaDevices;
    const kinds = { videoinput: t('Camera'), audioinput: t('Microphone'), audiooutput: t('Speaker / output') };
    media.body.append(table([t('Kind'), t('Name')], m.list.map((x) => [kinds[x.kind] || x.kind, x.label || t('Hidden until you allow access')])),
      note([tn(m.cameras, '{n} camera', '{n} cameras'), tn(m.microphones, '{n} microphone', '{n} microphones'), tn(m.speakers, '{n} output', '{n} outputs')].join(', ') + '. '
        + t('"Show names" asks for camera and microphone access once and stops them right away. Safari doesn\'t list outputs.')));
  };
  await renderMedia();

  const grid = h('div', { class: 'grid' });
  const pickers = [
    ['USB', 'usb', async () => P.usbInfo(await navigator.usb.requestDevice({ filters: [] })), 'Chrome, Edge and Opera on computers and Android. Some device classes (keyboards, storage) are hidden by the browser.'],
    ['HID', 'hid', async () => { const [d] = await navigator.hid.requestDevice({ filters: [] }); return d ? { name: d.productName, vendorId: P.hex4(d.vendorId), productId: P.hex4(d.productId), collections: d.collections.length } : null; }, 'Keyboards, game controllers and keypads. Chromium browsers on computers.'],
    [t('Serial ports'), 'serial', async () => P.serialInfo(await navigator.serial.requestPort()), 'Chromium browsers on computers; USB serial adapters and Bluetooth serial.'],
    ['Bluetooth', 'bluetooth', async () => { const d = await navigator.bluetooth.requestDevice({ acceptAllDevices: true }); return { name: d.name || t('Unnamed'), id: d.id }; }, 'Chromium browsers; Linux may need a flag.'],
  ];
  for (const [title, api, pick, where] of pickers) {
    const c = card(title);
    const out = h('div');
    const err = errorLine();
    if (!(api in navigator)) c.body.append(kv([[title, null]]), note(t(where)));
    else {
      c.body.append(h('div', { class: 'actions' }, btn(t('Choose a device…'), async () => {
        err.textContent = '';
        try {
          const info = await pick();
          if (info) { out.textContent = ''; out.append(kv(Object.entries(info).map(([k, v]) => [fieldLabel(k), v == null ? '-' : String(v)]))); }
        } catch (e) { if (e.name !== 'NotFoundError') err.textContent = e.message; }
      })), out, err, note(t(where)));
    }
    grid.append(c.el);
  }
  view.append(grid);
  const pads = card(t('Gamepads'));
  const g = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean);
  pads.body.append(g.length ? table([t('Controller'), t('Buttons'), t('Axes')], g.map((x) => [x.id, x.buttons.length, x.axes.length])) : note(t('None seen yet. Press a button on the controller; the Gamepad test shows it live.')),
    h('a', { href: '#/gamepad', text: t('Open gamepad test') }));
  view.append(pads.el, note(t('USB link speeds and open network ports need the Rigvet app for Windows.')));
}

/* ---------- Displays ---------- */
export async function displays(view, ctx) {
  page(view, t('Displays'), t('Screen size, scaling, colour and the refresh rate, measured from animation frames.'));
  const d = P.displays();
  const grid = h('div', { class: 'grid' });
  const sc = card(t('This screen'));
  const hzEl = h('span', { text: t('Measuring…') });
  const POINTER = { fine: 'Fine (mouse, pen)', coarse: 'Coarse (touch)', none: 'None' };
  const CONTRAST = { more: 'More', less: 'Less', 'no-preference': 'No preference' };
  sc.body.append(kv([
    [t('Resolution'), t('{0} × {1} px', d.physicalWidth, d.physicalHeight)],
    [t('Scaling'), t('{0} % ({1} × {2} CSS px)', Math.round(d.pixelRatio * 100), d.width, d.height)],
    [t('Usable area'), t('{0} × {1} CSS px', d.availWidth, d.availHeight)],
    [t('Refresh rate'), hzEl],
    [t('Colour depth'), t('{0}-bit', d.colorDepth)],
    ['HDR', fmt.yes(d.hdr)],
    [t('Colour gamut'), d.gamut],
    [t('Orientation'), d.orientation],
    [t('More than one screen'), d.multipleScreens == null ? null : fmt.yes(d.multipleScreens)],
  ]));
  const inp = card(t('Input & preferences'));
  inp.body.append(kv([
    [t('Pointer'), t(POINTER[d.pointer])],
    [t('Hover'), fmt.yes(d.hover)],
    [t('Touch points'), d.touchPoints || t('None')],
    [t('System theme'), d.colorScheme === 'dark' ? t('Dark') : t('Light')],
    [t('Reduced motion'), fmt.yes(d.reducedMotion)],
    [t('Contrast'), t(CONTRAST[d.contrast])],
    [t('Forced colours (high contrast)'), fmt.yes(d.forcedColors)],
  ]));
  grid.append(sc.el, inp.el);
  view.append(grid);

  const all = card(t('All screens'), { wide: true });
  const out = h('div');
  const err = errorLine();
  if ('getScreenDetails' in window) {
    all.body.append(h('div', { class: 'actions' }, btn(t('Show all screens'), async () => {
      err.textContent = '';
      try {
        const sd = await window.getScreenDetails();
        out.textContent = '';
        out.append(table([t('Screen'), t('Resolution'), t('Scaling'), t('Position'), t('Primary'), t('Built-in'), t('Colour')],
          sd.screens.map((s) => [s.label || t('Screen'), `${Math.round(s.width * s.devicePixelRatio)} × ${Math.round(s.height * s.devicePixelRatio)}`,
            `${Math.round(s.devicePixelRatio * 100)} %`, `${s.left}, ${s.top}`, fmt.yes(s.isPrimary), fmt.yes(s.isInternal), t('{0}-bit', s.colorDepth)])));
      } catch (e) { err.textContent = t('Not allowed: {0}', e.message); }
    })), out, err, note(t('Asks once for the Window management permission (Chromium on computers).')));
  } else all.body.append(note(t('Only Chromium browsers on computers can list all screens. Connection type, model and EDID need the Windows app.')));
  view.append(all.el);

  const hz = await P.measureRefresh(1000);
  if (ctx.signal.aborted) return;
  hzEl.textContent = hz ? t('about {0} Hz', hz) : t('Could not measure');
  if (hz) hzEl.after(' ', pill(t('measured'), 'muted'));
}
