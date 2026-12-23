import { GROUPS } from '../routes.js';
import { h, page, card, kv, note, btn, download, copyText, stamp, pill, fmt } from '../ui.js';
import * as P from '../probes.js';
import { collect, toHtml, saveResult, resultLabel } from '../report.js';
import { isStandalone, installHidden, showInstall } from '../install.js';
import { t, tn } from '../i18n.js';

const DESC = {
  check: 'Everything below in one pass, with a verdict per item and guided manual tests. For checking a used laptop or phone.',
  export: 'Save what the browser sees and your test results as JSON or a self-contained HTML page.',
  dashboard: 'Live battery, CPU pressure, memory, frame rate and connection.',
  system: 'Operating system, browser, language, time zone and privacy settings.',
  battery: 'Charge level, charging state and time estimates.',
  cpu: 'Logical processors and a single- and multi-thread benchmark.',
  gpu: 'Graphics adapter through WebGL and WebGPU, with limits and features.',
  memory: 'Device memory as the browser reports it, and the page\'s heap.',
  storage: 'How much this browser may store here, and how much it uses.',
  devices: 'Cameras, microphones, speakers, USB, HID, serial and Bluetooth, gamepads.',
  displays: 'Resolution, scaling, measured refresh rate, HDR and colour gamut, all screens.',
  speedtest: 'Download, upload, ping and jitter against Cloudflare.',
  connection: 'Public IP, network and test server from the same service.',
  ping: 'Round-trip time to any HTTPS site.',
  dns: 'Look up any record over DNS over HTTPS.',
  commands: 'Copy-ready network commands for Windows, macOS and Linux.',
  benchmark: 'Sequential and 4K read/write speed of the browser\'s private storage.',
  checksum: 'SHA-256 of a disk image or any file, compared with the published hash.',
  disktools: 'Writing images, formatting and cleaning up need the desktop app; here is why.',
  os: 'Version and support status, browser version, update pointers.',
  features: 'Which web platform features and video codecs this browser has.',
  toolbox: 'JSON, Base64, URL, hashes, UUIDs, timestamps, JWT and passwords, offline.',
  keyboard: 'Every key lights up as you press it.',
  pointer: 'Buttons, wheel, pressure and multi-touch on a drawing pad.',
  screen: 'Full-screen colours to find dead or stuck pixels and backlight bleed.',
  speakers: 'Left, right and sweep tones.',
  mic: 'Input level meter and a short recording to play back.',
  camera: 'Live preview with the resolution and frame rate the camera delivers.',
  gamepad: 'Buttons, sticks and rumble of any connected controller.',
};

const DESKTOP_ONLY = [
  'Drive health (SMART), disk and volume list, serial numbers',
  'Battery wear, design capacity, cycle count and history',
  'CPU model and clocks, memory modules, temperatures and fans',
  'USB link speeds, open network ports, Wi-Fi details',
  'Ping and traceroute (ICMP), TCP port check, adapter settings',
  'Flash image, format, clean up, audit log',
  'Windows release, update history, startup apps, crash history, installed developer tools',
];

export function home(view) {
  page(view, t('Rigvet web app'), t('Rigvet in the browser, on any device. Everything runs on this device; nothing is sent anywhere until you start a network test. Install it from the box at the top left to use it offline in its own window.'));
  if (!isStandalone() && installHidden()) {
    view.append(h('div', { class: 'actions' }, btn(t('Show how to install'), (e) => { showInstall(); e.currentTarget.remove(); })));
  }
  for (const g of GROUPS) {
    const items = g.items.filter((r) => r.id);
    const c = card(t(g.title || 'Start here'));
    c.body.append(h('ul', { class: 'feature-list' }, items.map((r) =>
      h('li', null, h('a', { href: '#/' + r.id, text: t(r.title) }), h('p', { text: t(DESC[r.id] || '') })))));
    view.append(c.el);
  }
  const d = card(t('Only in the desktop app'));
  d.body.append(
    note(t('Browsers keep websites away from the hardware on purpose. These need the Rigvet app for Windows:')),
    h('ul', { class: 'points small' }, DESKTOP_ONLY.map((x) => h('li', { text: t(x) }))),
    h('a', { class: 'btn btn-secondary', href: '../#download' }, t('Get the Windows app')));
  view.append(d.el);
}

/* ---------- Device check ---------- */
const MANUAL = [
  { id: 'keyboard', what: 'Keyboard', how: 'Press every key once; each one should light up.' },
  { id: 'pointer', what: 'Touchpad / mouse', how: 'Click every button, scroll, and draw across the whole pad.' },
  { id: 'screen', what: 'Screen', how: 'Step through the colours; look for dots that stay the wrong colour, and light leaking at the edges.' },
  { id: 'speakers', what: 'Speakers', how: 'Left, right and the sweep should be clean, without rattling.' },
  { id: 'mic', what: 'Microphone', how: 'Speak: the meter should move. Record and play back.' },
  { id: 'camera', what: 'Camera', how: 'The picture should be sharp, with no dead lines.' },
];
const CHECK_KEY = 'rigvet-app-check';

function manualState() { try { return JSON.parse(sessionStorage.getItem(CHECK_KEY) || '{}'); } catch (_) { return {}; } }
function setManual(id, v) {
  const s = manualState();
  s[id] = v;
  try { sessionStorage.setItem(CHECK_KEY, JSON.stringify(s)); } catch (_) { /* private mode */ }
}

const VERDICT = { ok: 'OK', warn: 'Check', bad: 'Problem', muted: 'Info' };

export async function check(view, ctx) {
  page(view, t('Device check'), t('A quick pass over what the browser can see, then the parts you check by hand. Use it when buying or selling a used device; the Windows app adds drive health, battery wear and much more.'));
  const auto = card(t('Automatic'));
  const autoList = h('ul', { class: 'check-list' });
  auto.body.append(autoList, note(t('Reading…')));
  view.append(auto.el);
  const man = card(t('By hand'));
  const manList = h('ul', { class: 'check-list' });
  man.body.append(manList);
  view.append(man.el);
  const sum = card(t('Summary'), { actions: [btn(t('Export JSON'), () => exportCheck('json')), btn(t('Export HTML'), () => exportCheck('html'))] });
  view.append(sum.el);

  const [sys, bat, gpu, st, dev, hz] = await Promise.all([P.system(), P.battery(), P.gpu(), P.storage(), P.devices(), P.measureRefresh(800)]);
  if (ctx.signal.aborted) return;
  const cpu = P.cpu(), mem = P.memory(), disp = P.displays(), conn = P.connection();
  const items = [];
  const add = (what, detail, tone) => items.push({ what, detail, tone });

  const support = P.osSupport(sys);
  const arch = sys.architecture ? ` · ${sys.architecture}${sys.bitness ? ' ' + t('{0}-bit', sys.bitness) : ''}` : '';
  add('System', `${P.osDisplayName(sys)}${arch}${support ? ' · ' + support.text : ''}`, support?.tone || 'muted');
  add('Browser', `${sys.browser} ${sys.browserVersion || ''} (${sys.engine})`, 'muted');
  if (!bat.supported) add('Battery', t('This browser doesn\'t report the battery. Chrome and Edge do; the Windows app also shows wear and cycles.'), 'muted');
  else if (bat.likelyNoBattery) add('Battery', t('No battery found (desktop, or on mains only)'), 'muted');
  else {
    const left = bat.dischargingTime ? ' · ' + t('about {0} left', fmt.dur(bat.dischargingTime)) : '';
    add('Battery', `${fmt.pct(bat.level)} · ${bat.charging ? t('charging') : t('on battery')}${left}. ${t('Wear needs the Windows app.')}`, bat.level < 0.2 && !bat.charging ? 'warn' : 'ok');
  }
  add('CPU', cpu.logicalProcessors ? tn(cpu.logicalProcessors, '{n} logical processor', '{n} logical processors') : t('Not reported'), cpu.logicalProcessors >= 4 ? 'ok' : cpu.logicalProcessors ? 'warn' : 'muted');
  add('Memory', mem.deviceMemoryGB ? t('At least {0} GB (browsers round this down and cap it)', fmt.num(mem.deviceMemoryGB, mem.deviceMemoryGB < 1 ? 2 : 0)) : t('Not reported by this browser'),
    mem.deviceMemoryGB == null ? 'muted' : mem.deviceMemoryGB >= 8 ? 'ok' : mem.deviceMemoryGB >= 4 ? 'muted' : 'warn');
  const renderer = gpu.webgpu?.description || gpu.webgl?.renderer;
  add('GPU', gpu.softwareRendering ? t('Software rendering ({0}): graphics acceleration is off or the driver is missing', renderer) : renderer || t('No WebGL'), gpu.softwareRendering ? 'bad' : renderer ? 'ok' : 'warn');
  const extras = [hz ? t('about {0} Hz', hz) : null, disp.hdr ? 'HDR' : null, disp.gamut].filter(Boolean);
  add('Display', t('{0} × {1} px at {2} % scaling', disp.physicalWidth, disp.physicalHeight, Math.round(disp.pixelRatio * 100)) + (extras.length ? ', ' + extras.join(', ') : ''), 'ok');
  add('Storage', st.quota ? t('This browser may use up to {0} here (a share of the free space, not the disk size)', fmt.bytes(st.quota)) : t('Not reported'), 'muted');
  add('Network', conn.online
    ? [t('Online'), conn.effectiveType ? t('behaves like {0}', conn.effectiveType.toUpperCase()) : null, conn.downlinkMbps ? t('about {0} Mbps', fmt.num(conn.downlinkMbps, 1)) : null].filter(Boolean).join(' · ')
    : t('Offline'), conn.online ? 'ok' : 'warn');
  if (dev.mediaDevices) {
    const m = dev.mediaDevices;
    add('Media devices', [tn(m.cameras, '{n} camera', '{n} cameras'), tn(m.microphones, '{n} microphone', '{n} microphones'), tn(m.speakers, '{n} speaker output', '{n} speaker outputs')].join(', ')
      + (m.labelled ? '' : ' ' + t('(names hidden until you allow access)')), m.cameras && m.microphones ? 'ok' : 'warn');
  }

  autoList.textContent = '';
  auto.body.querySelector('.note').remove();
  for (const it of items) {
    autoList.append(h('li', null, h('span', { class: 'what', text: t(it.what) }), h('span', { class: 'detail', text: it.detail }),
      h('span', { class: 'verdict tone-' + it.tone, text: t(VERDICT[it.tone]) })));
  }

  const renderManual = () => {
    const s = manualState();
    manList.textContent = '';
    for (const m of MANUAL) {
      const v = s[m.id];
      manList.append(h('li', null,
        h('span', { class: 'what', text: t(m.what) }),
        h('span', { class: 'detail' }, t(m.how), ' ', h('a', { href: '#/' + m.id, text: t('Open test') })),
        h('span', { class: 'manual' },
          v ? pill(v === 'pass' ? t('Passed') : v === 'fail' ? t('Failed') : t('Skipped'), v === 'pass' ? 'ok' : v === 'fail' ? 'bad' : 'muted') : null,
          btn(t('Pass'), () => { setManual(m.id, 'pass'); renderManual(); }),
          btn(t('Fail'), () => { setManual(m.id, 'fail'); renderManual(); }),
          btn(t('Skip'), () => { setManual(m.id, 'skip'); renderManual(); }))));
    }
    renderSummary();
  };

  const renderSummary = () => {
    const s = manualState();
    const count = (k) => items.filter((i) => i.tone === k).length;
    const failed = MANUAL.filter((m) => s[m.id] === 'fail').length;
    const left = MANUAL.filter((m) => !s[m.id]).length;
    const verdict = count('bad') + failed ? ['Problems found', 'bad'] : count('warn') ? ['Worth a closer look', 'warn'] : left ? ['So far so good', 'muted'] : ['Looks good', 'ok'];
    sum.body.textContent = '';
    sum.body.append(kv([
      [t('Verdict'), t(verdict[0]), verdict[1]],
      [t('Automatic'), t('{0} OK, {1} to check, {2} with problems', count('ok'), count('warn'), count('bad'))],
      [t('By hand'), t('{0} of {1} done, {2} failed', MANUAL.length - left, MANUAL.length, failed)],
    ]), note(t('A browser can\'t see drive health, battery wear, serial numbers or temperatures. For a full check, run Device check in the Windows app.')));
    saveResult('deviceCheck', {
      verdict: verdict[0],
      automatic: items.map(({ what, detail, tone }) => ({ item: what, detail, verdict: VERDICT[tone] })),
      manual: MANUAL.map((m) => ({ item: m.what, result: s[m.id] || 'not done' })),
    });
  };
  renderManual();
}

async function exportCheck(kind) {
  const r = await collect();
  if (kind === 'json') download(`rigvet-web-check-${stamp()}.json`, JSON.stringify(r, null, 2));
  else download(`rigvet-web-check-${stamp()}.html`, toHtml(r), 'text/html');
}

/* ---------- Export ---------- */
export async function exportPage(view, ctx) {
  page(view, t('Export report'), t('Everything the web app reads about this device, plus the speed test, benchmark and device check results from this session. Saved to a file on this device; nothing is uploaded.'));
  const pre = h('pre', { class: 'out', text: t('Reading…') });
  let report = null;
  const c = card(t('Report'), {
    actions: [
      btn(t('Download JSON'), () => report && download(`rigvet-web-report-${stamp()}.json`, JSON.stringify(report, null, 2))),
      btn(t('Download HTML'), () => report && download(`rigvet-web-report-${stamp()}.html`, toHtml(report), 'text/html')),
      btn(t('Copy JSON'), (e) => report && copyText(JSON.stringify(report, null, 2), e.currentTarget)),
    ],
  });
  c.body.append(h('details', null, h('summary', { text: t('Preview') }), pre));
  view.append(c.el);
  report = await collect();
  if (ctx.signal.aborted) return;
  pre.textContent = JSON.stringify(report, null, 2);
  const names = Object.keys(report.results);
  c.body.prepend(note(names.length
    ? tn(names.length, 'Includes {n} result from this session: {0}.', 'Includes {n} results from this session: {0}.', names.map((k) => t(resultLabel(k))).join(', '))
    : t('No tests run in this session yet; run the speed test, a benchmark or the device check to include their results.')));
  c.body.append(note(t('The HTML report uses the current language and theme. The JSON keeps English field names so tools can read it.')));
}
