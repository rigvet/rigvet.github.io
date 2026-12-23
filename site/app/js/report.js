/* Report export: everything the probes read, plus the results of tests run in this session (speed test, benchmarks,
   device check), as JSON or as one self-contained HTML page in the same flat style as the desktop app's reports.
   The JSON keeps English field names; the HTML is written in the app's current language and theme, like the
   desktop app's reports. Results live in sessionStorage only: closing the tab forgets them. */
import * as P from './probes.js';
import { t, has, getLang, getTheme, locale } from './i18n.js';

const KEY = 'rigvet-app-results';

export function saveResult(name, data) {
  try {
    const all = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    all[name] = { ...data, at: new Date().toISOString() };
    sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch (_) { /* storage blocked: the result is just not exported */ }
}

export function results() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (_) { return {}; }
}

const RESULT_LABELS = {
  deviceCheck: 'Device check', speedTest: 'Speed test', httpPing: 'HTTP ping', cpuBenchmark: 'CPU benchmark',
  storageBenchmark: 'Storage benchmark', keyboardTest: 'Keyboard test', cameraTest: 'Camera test',
};
/** English name of a saved result; pass it through t() to show it. */
export const resultLabel = (k) => RESULT_LABELS[k] || k;

export async function collect() {
  const [system, battery, gpu, storage, devices, codecs, refreshHz] = await Promise.all([
    P.system(), P.battery(), P.gpu(), P.storage(), P.devices(), P.codecs(), P.measureRefresh(600),
  ]);
  return {
    schema: 'rigvet-web-report',
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    language: getLang(),
    source: { app: 'Rigvet web app', url: location.origin + location.pathname },
    note: 'Read by a web browser, which sees much less than the Rigvet desktop app: no serial numbers, drive health, temperatures or battery wear.',
    system,
    battery,
    cpu: P.cpu(),
    gpu,
    memory: P.memory(),
    storage,
    displays: { ...P.displays(), refreshHz },
    connection: P.connection(),
    devices,
    codecs,
    features: Object.fromEntries(P.features().map(([group, rows]) => [group, Object.fromEntries(rows)])),
    results: results(),
  };
}

/* ---------- HTML ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SECTIONS = {
  system: 'System & browser', battery: 'Battery', cpu: 'CPU', gpu: 'GPU', memory: 'Memory', storage: 'Storage',
  displays: 'Displays', connection: 'Connection', devices: 'Ports & devices', codecs: 'Video and audio codecs', features: 'Web features',
  results: 'Test results',
};

/* Labels for the JSON field names, mostly the same words the pages use, so they share one translation. */
const FIELDS = {
  os: 'Platform', osName: 'Operating system', osVersion: 'Version reported', browserVersion: 'Browser version', bitness: 'Bitness',
  wow64: '32-bit browser on 64-bit Windows', model: 'Device model', formFactors: 'Form factor', hourCycle: 'Clock', doNotTrack: 'Do Not Track',
  globalPrivacyControl: 'Global Privacy Control', pdfViewer: 'Built-in PDF viewer', webdriver: 'Automated (WebDriver)',
  crossOriginIsolated: 'Cross-origin isolated', userAgent: 'User-Agent string', supported: 'Supported', level: 'Charge', charging: 'Charging',
  chargingTime: 'Full in', dischargingTime: 'Empty in', likelyNoBattery: 'No battery found (desktop, or on mains only)',
  computePressure: 'CPU pressure readings', wasm: 'WebAssembly', wasmSimd: 'WebAssembly SIMD', wasmThreads: 'Shared-memory threads',
  webgl: 'WebGL', webgl2: 'WebGL 2', webgpu: 'WebGPU', maxRenderbufferSize: 'Max renderbuffer size', antialias: 'Antialiasing',
  description: 'Description', fallbackAdapter: 'Fallback (software) adapter', maxBufferSize: 'Max buffer', maxTexture2D: 'Max 2D texture',
  softwareRendering: 'Software rendering', deviceMemoryGB: 'Device memory', jsHeapLimit: 'Page heap limit', jsHeapTotal: 'Page heap allocated',
  jsHeapUsed: 'Page heap used', quota: 'May use up to', usage: 'Used by this site', persisted: 'Kept when space runs low',
  opfs: 'Private file system (OPFS)', details: 'Details', width: 'Width', height: 'Height', physicalWidth: 'Physical width',
  physicalHeight: 'Physical height', availWidth: 'Usable width', availHeight: 'Usable height', pixelRatio: 'Scaling', colorDepth: 'Colour depth',
  multipleScreens: 'More than one screen', hdr: 'HDR', gamut: 'Colour gamut', colorScheme: 'System theme', forcedColors: 'Forced colours (high contrast)',
  refreshHz: 'Refresh rate', effectiveType: 'Behaves like', downlinkMbps: 'Bandwidth estimate', rttMs: 'Round-trip estimate', saveData: 'Data saver',
  online: 'Status', type: 'Connection type', cameras: 'Cameras', microphones: 'Microphones', speakers: 'Speakers', labelled: 'Names visible',
  list: 'Devices', label: 'Name', usb: 'USB', hid: 'HID', serial: 'Serial ports', bluetooth: 'Bluetooth', nfc: 'NFC', midi: 'MIDI',
  usbDevices: 'USB devices', hidDevices: 'HID devices', smooth4k60: '4K60 smooth', powerEfficient: 'Power-efficient (hardware)', kind: 'Kind',
  name: 'Name', logicalProcessors: 'Logical processors', architecture: 'Architecture', platformVersion: 'Platform version', browser: 'Browser',
  engine: 'Engine', brands: 'Brands', mobile: 'Mobile', languages: 'Languages', language: 'Language', locale: 'Locale', timeZone: 'Time zone',
  cookies: 'Cookies', secureContext: 'Secure context', renderer: 'Renderer', vendor: 'Vendor', version: 'Version',
  shadingLanguage: 'Shading language', maxTextureSize: 'Max texture size', maxViewport: 'Max viewport', extensions: 'Extensions', features: 'Features',
  orientation: 'Orientation', pointer: 'Pointer', hover: 'Hover', maxTouchPoints: 'Touch points', reducedMotion: 'Reduced motion', contrast: 'Contrast',
  // Test results
  verdict: 'Verdict', automatic: 'Automatic', manual: 'By hand', item: 'Item', detail: 'Detail', result: 'Result', server: 'Test server',
  downloadMbps: 'Download (Mbps)', uploadMbps: 'Upload (Mbps)', pingMs: 'Ping (ms)', jitterMs: 'Jitter (ms)', downloadBytes: 'Data downloaded',
  uploadBytes: 'Data uploaded', host: 'Host', requests: 'Requests', failed: 'Failed', setupMs: 'Connection setup (ms)', minMs: 'Minimum (ms)',
  maxMs: 'Maximum (ms)', target: 'Target', fileMiB: 'Test file (MiB)', seqWriteMBps: 'Sequential write (MB/s)', seqReadMBps: 'Sequential read (MB/s)',
  random4kReadMBps: '4K random read (MB/s)', random4kReadIops: '4K random read (IOPS)', random4kWriteMBps: '4K random write (MB/s)',
  random4kWriteIops: '4K random write (IOPS)', keysPressed: 'Keys pressed', layoutKeys: 'Keys on the layout', otherKeys: 'Other keys',
  device: 'Device', frameRate: 'Frame rate', method: 'Method', singleThreadMBps: 'Single thread (MB/s)', allThreadsMBps: 'All threads (MB/s)', threads: 'Threads',
};

/** The label for a JSON field: from FIELDS, else "logicalProcessors" → "Logical processors"; names that are already words
    (feature names, groups) are used as they are. Then translated. */
export function fieldLabel(key) {
  if (RESULT_LABELS[key]) return t(RESULT_LABELS[key]);
  if (FIELDS[key]) return t(FIELDS[key]);
  if (/[\s(]/.test(key) || /^[A-Z]/.test(key)) return t(key);
  return t(String(key).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ ([A-Z])(?=[a-z])/g, (m, c) => ' ' + c.toLowerCase()));
}

function value(v) {
  if (v == null) return `<span class="na">${esc(t('Not available'))}</span>`;
  if (typeof v === 'boolean') return esc(v ? t('Yes') : t('No'));
  if (typeof v === 'number') return esc(v.toLocaleString(locale(), { maximumFractionDigits: 3 }));
  if (Array.isArray(v)) {
    if (!v.length) return `<span class="na">${esc(t('None'))}</span>`;
    if (v.every((x) => x == null || typeof x !== 'object')) return esc(v.join(', '));
    const keys = [...new Set(v.flatMap((x) => Object.keys(x || {})))];
    return `<table><thead><tr>${keys.map((k) => `<th>${esc(fieldLabel(k))}</th>`).join('')}</tr></thead><tbody>${
      v.map((x) => `<tr>${keys.map((k) => `<td>${value(x?.[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  if (typeof v === 'object') return dl(v);
  return esc(has(v) ? t(v) : v);
}

function dl(obj) {
  return `<dl>${Object.entries(obj).map(([k, v]) => `<dt>${esc(fieldLabel(k))}</dt><dd>${value(v)}</dd>`).join('')}</dl>`;
}

const PALETTE = {
  dark: '--bg:#0F0F0F;--text:#FFFFFF;--muted:#A3A3A3;--border:#333333;--accent:#E5383B;color-scheme:dark',
  light: '--bg:#FFFFFF;--text:#000000;--muted:#555555;--border:#D4D4D4;--accent:#C8102E;color-scheme:light',
};

export function toHtml(r) {
  const sections = Object.entries(r)
    .filter(([k]) => SECTIONS[k])
    .map(([k, v]) => `<section><h2>${esc(t(SECTIONS[k]))}</h2>${value(v)}</section>`)
    .join('\n');
  const when = new Date(r.generatedAt).toLocaleString(locale());
  const sys = r.system;
  return `<!doctype html>
<html lang="${esc(getLang())}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t('Rigvet web report'))} · ${esc(when)}</title>
<style>
:root{${PALETTE[getTheme()] || PALETTE.dark}}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 "Segoe UI Variable","Segoe UI",system-ui,-apple-system,Roboto,sans-serif}
main{max-width:1000px;margin:0 auto;padding:24px 16px}
h1{font-size:1.6rem;margin:0 0 .3rem}h1::after{content:"";display:block;width:28px;height:2px;margin-top:.45rem;background:var(--accent)}
h2{font-size:1rem;margin:0 0 .6rem}
p.meta{color:var(--muted);margin:0 0 1.25rem}
section{border-top:1px solid var(--border);padding:.9rem 0 .5rem}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.3rem 1.25rem;margin:0}
dt{color:var(--muted)}dd{margin:0;min-width:0;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%;font-size:.9rem}
th{text-align:left;color:var(--muted);font-weight:600;border-bottom:1px solid var(--border);padding:.25rem .75rem .25rem 0}
td{border-bottom:1px solid var(--border);padding:.3rem .75rem .3rem 0;vertical-align:top;overflow-wrap:anywhere}
.na{color:var(--muted)}
</style></head><body><main>
<h1>${esc(t('Rigvet web report'))}</h1>
<p class="meta">${esc(when)} · ${esc(t('{0} on {1}', `${sys.browser} ${sys.browserVersion || ''}`.trim(), P.osDisplayName(sys)))} · ${esc(t(r.note))}</p>
${sections}
</main></body></html>`;
}
