/* What the browser can read about this device, as plain objects (the web app's equivalent of the desktop probes).
   Nothing here asks for a permission or sends anything over the network. A field the browser doesn't expose is null,
   and a whole probe the browser lacks returns { supported: false }. */

import { t, locale } from './i18n.js';

const ua = navigator.userAgent;
const uad = navigator.userAgentData;

const MAC_NAMES = { 11: 'Big Sur', 12: 'Monterey', 13: 'Ventura', 14: 'Sonoma', 15: 'Sequoia', 26: 'Tahoe' };

function parseUA() {
  let os = 'Unknown', osVersion = null, browser = 'Unknown', browserVersion = null, engine = 'Unknown';
  let m;
  if ((m = ua.match(/Windows NT ([\d.]+)/))) { os = 'Windows'; osVersion = m[1] === '10.0' ? '10 or 11' : m[1]; }
  else if ((m = ua.match(/(?:iPhone|CPU) OS ([\d_]+)/))) { os = /iPad/.test(ua) ? 'iPadOS' : 'iOS'; osVersion = m[1].replace(/_/g, '.'); }
  else if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) { os = 'iPadOS'; }
  else if ((m = ua.match(/Mac OS X ([\d_]+)/))) { os = 'macOS'; osVersion = m[1].replace(/_/g, '.'); }
  else if ((m = ua.match(/Android ([\d.]+)/))) { os = 'Android'; osVersion = m[1]; }
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  if ((m = ua.match(/Edg(?:e|A|iOS)?\/([\d.]+)/))) browser = 'Microsoft Edge', browserVersion = m[1];
  else if ((m = ua.match(/OPR\/([\d.]+)/))) browser = 'Opera', browserVersion = m[1];
  else if ((m = ua.match(/SamsungBrowser\/([\d.]+)/))) browser = 'Samsung Internet', browserVersion = m[1];
  else if ((m = ua.match(/(?:Firefox|FxiOS)\/([\d.]+)/))) browser = 'Firefox', browserVersion = m[1];
  else if ((m = ua.match(/CriOS\/([\d.]+)/))) browser = 'Chrome', browserVersion = m[1];
  else if ((m = ua.match(/Chrome\/([\d.]+)/))) browser = 'Chrome', browserVersion = m[1];
  else if ((m = ua.match(/Version\/([\d.]+).*Safari/))) browser = 'Safari', browserVersion = m[1];

  if (os === 'iOS' || os === 'iPadOS') engine = 'WebKit';
  else if (/Firefox\//.test(ua)) engine = 'Gecko';
  else if (/Chrome\//.test(ua)) engine = 'Blink';
  else if (/AppleWebKit/.test(ua)) engine = 'WebKit';
  return { os, osVersion, browser, browserVersion, engine };
}

/** Operating system and browser, refined with User-Agent Client Hints where the browser has them (Chromium). */
export async function system() {
  const base = parseUA();
  const out = {
    ...base,
    osName: null,
    platformVersion: null,
    architecture: null,
    bitness: null,
    wow64: null,
    model: null,
    mobile: uad ? uad.mobile : /Mobi|Android|iPhone/.test(ua),
    formFactors: null,
    brands: null,
    languages: [...(navigator.languages || [navigator.language])],
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
    locale: Intl.DateTimeFormat().resolvedOptions().locale || null,
    hourCycle: new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle || null,
    cookies: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack === '1' ? true : navigator.doNotTrack === '0' ? false : null,
    globalPrivacyControl: typeof navigator.globalPrivacyControl === 'boolean' ? navigator.globalPrivacyControl : null,
    pdfViewer: typeof navigator.pdfViewerEnabled === 'boolean' ? navigator.pdfViewerEnabled : null,
    webdriver: !!navigator.webdriver,
    secureContext: window.isSecureContext,
    crossOriginIsolated: !!window.crossOriginIsolated,
    userAgent: ua,
  };
  if (uad?.getHighEntropyValues) {
    try {
      const v = await uad.getHighEntropyValues(['architecture', 'bitness', 'model', 'platformVersion', 'fullVersionList', 'wow64', 'formFactors']);
      out.platformVersion = v.platformVersion || null;
      out.architecture = v.architecture || null;
      out.bitness = v.bitness || null;
      out.wow64 = typeof v.wow64 === 'boolean' ? v.wow64 : null;
      out.model = v.model || null;
      out.formFactors = v.formFactors?.length ? v.formFactors : null;
      out.brands = (v.fullVersionList || []).filter((b) => !/Not.?A.?Brand/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`);
      const main = (v.fullVersionList || []).find((b) => /Edge|Opera|Brave|Vivaldi|Samsung/i.test(b.brand))
        || (v.fullVersionList || []).find((b) => /Google Chrome/.test(b.brand))
        || (v.fullVersionList || []).find((b) => /Chromium/.test(b.brand));
      if (main) { out.browser = main.brand.replace(/^Google /, '').replace(/^Microsoft Edge$/, 'Microsoft Edge'); out.browserVersion = main.version; }
      if (uad.platform) out.os = uad.platform === 'macOS' ? 'macOS' : uad.platform === 'Chrome OS' ? 'ChromeOS' : uad.platform;
    } catch (_) { /* refused: keep the User-Agent string's answer */ }
  }
  out.osName = osName(out);
  return out;
}

function osName(s) {
  const pv = s.platformVersion ? s.platformVersion.split('.').map(Number) : null;
  if (s.os === 'Windows') {
    if (pv) return pv[0] >= 13 ? 'Windows 11' : pv[0] > 0 ? 'Windows 10' : 'Windows 7, 8 or 8.1';
    return s.osVersion === '10 or 11' ? 'Windows 10 or 11' : 'Windows ' + (s.osVersion || '');
  }
  if (s.os === 'macOS') {
    // Browsers freeze the macOS version in the User-Agent at 10.15.7; only Client Hints have the real one.
    if (pv && pv[0] >= 11) return `macOS ${MAC_NAMES[pv[0]] ? MAC_NAMES[pv[0]] + ' ' : ''}${pv.slice(0, 2).join('.')}`;
    return s.osVersion === '10.15.7' ? 'macOS (version hidden by the browser)' : 'macOS ' + (s.osVersion || '');
  }
  if (s.os === 'Android') return 'Android ' + (pv ? pv[0] : s.osVersion || '');
  if (s.os === 'iOS' || s.os === 'iPadOS') return `${s.os} ${s.osVersion || ''}`.trim();
  return s.os;
}

/** The OS name in the current language (only the descriptive ones change). */
export function osDisplayName(sys) { return t(sys.osName); }

/** Windows support status as far as the browser can tell (it shows 10 vs 11, never the release). */
export function osSupport(sys, today = new Date()) {
  const day = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  if (sys.osName === 'Windows 10') {
    const end = '2025-10-14', esu = '2026-10-13';
    if (today < new Date(end)) return { tone: 'ok', text: t('Supported until {0}', day(end)) };
    if (today < new Date(esu)) return { tone: 'warn', text: t('Support ended {0}; security updates only with Extended Security Updates (until {1})', day(end), day(esu)) };
    return { tone: 'bad', text: t('Support ended {0}, and Extended Security Updates for home users ended {1}', day(end), day(esu)) };
  }
  if (sys.osName === 'Windows 7, 8 or 8.1') return { tone: 'bad', text: t('No longer supported by Microsoft') };
  if (sys.osName === 'Windows 11') return { tone: 'muted', text: t('Supported as long as the release is current; the browser can\'t see which release. The Windows app shows it, with its end date.') };
  return null;
}

export async function battery() {
  if (!navigator.getBattery) return { supported: false };
  try {
    const b = await navigator.getBattery();
    return {
      supported: true,
      level: b.level,
      charging: b.charging,
      chargingTime: isFinite(b.chargingTime) ? b.chargingTime : null,
      dischargingTime: isFinite(b.dischargingTime) ? b.dischargingTime : null,
      // A desktop with no battery reports a full, charging battery with no time estimates.
      likelyNoBattery: b.charging && b.level === 1 && b.chargingTime === 0 && !isFinite(b.dischargingTime),
    };
  } catch (_) {
    return { supported: false };
  }
}

export function cpu() {
  return {
    logicalProcessors: navigator.hardwareConcurrency || null,
    computePressure: 'PressureObserver' in window,
    wasm: typeof WebAssembly === 'object',
    wasmSimd: wasmSimd(),
    wasmThreads: typeof SharedArrayBuffer === 'function' && !!window.crossOriginIsolated,
  };
}

function wasmSimd() {
  try {
    // (module (func (result v128) i32.const 0 i8x16.splat i8x16.popcnt))
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch (_) { return false; }
}

export async function gpu() {
  const out = { webgl: null, webgl2: false, webgpu: null };
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      out.webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      out.webgl = {
        vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION),
        shadingLanguage: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
        maxViewport: Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS) || []),
        antialias: !!gl.getContextAttributes()?.antialias,
        extensions: (gl.getSupportedExtensions() || []).length,
      };
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch (_) { /* WebGL blocked */ }
  if (navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : {});
        out.webgpu = {
          vendor: info.vendor || null,
          architecture: info.architecture || null,
          device: info.device || null,
          description: info.description || null,
          fallbackAdapter: !!(info.isFallbackAdapter ?? adapter.isFallbackAdapter),
          features: [...adapter.features].sort(),
          maxBufferSize: adapter.limits.maxBufferSize,
          maxTexture2D: adapter.limits.maxTextureDimension2D,
          maxComputeInvocations: adapter.limits.maxComputeInvocationsPerWorkgroup,
        };
      } else out.webgpu = { available: false };
    } catch (_) { out.webgpu = { available: false }; }
  }
  out.softwareRendering = isSoftwareRenderer(out.webgl?.renderer) || !!out.webgpu?.fallbackAdapter;
  return out;
}

export function isSoftwareRenderer(r) {
  return !!r && /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(r);
}

export function memory() {
  const pm = performance.memory;
  return {
    deviceMemoryGB: navigator.deviceMemory ?? null,
    jsHeapLimit: pm ? pm.jsHeapSizeLimit : null,
    jsHeapTotal: pm ? pm.totalJSHeapSize : null,
    jsHeapUsed: pm ? pm.usedJSHeapSize : null,
  };
}

export async function storage() {
  const out = { supported: !!navigator.storage?.estimate, quota: null, usage: null, persisted: null, opfs: !!navigator.storage?.getDirectory, details: null };
  if (!out.supported) return out;
  try {
    const e = await navigator.storage.estimate();
    out.quota = e.quota ?? null;
    out.usage = e.usage ?? null;
    out.details = e.usageDetails || null;
  } catch (_) { /* blocked */ }
  try { out.persisted = navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (_) { /* blocked */ }
  return out;
}

export function displays() {
  const s = window.screen;
  const dpr = window.devicePixelRatio || 1;
  const mq = (q) => matchMedia(q).matches;
  return {
    width: s.width,
    height: s.height,
    physicalWidth: Math.round(s.width * dpr),
    physicalHeight: Math.round(s.height * dpr),
    availWidth: s.availWidth,
    availHeight: s.availHeight,
    pixelRatio: dpr,
    colorDepth: s.colorDepth,
    orientation: s.orientation?.type || null,
    multipleScreens: typeof s.isExtended === 'boolean' ? s.isExtended : null,
    hdr: mq('(dynamic-range: high)'),
    gamut: mq('(color-gamut: rec2020)') ? 'Rec. 2020' : mq('(color-gamut: p3)') ? 'Display P3' : mq('(color-gamut: srgb)') ? 'sRGB' : null,
    colorScheme: mq('(prefers-color-scheme: dark)') ? 'dark' : 'light',
    reducedMotion: mq('(prefers-reduced-motion: reduce)'),
    contrast: mq('(prefers-contrast: more)') ? 'more' : mq('(prefers-contrast: less)') ? 'less' : 'no-preference',
    forcedColors: mq('(forced-colors: active)'),
    pointer: mq('(pointer: fine)') ? 'fine' : mq('(pointer: coarse)') ? 'coarse' : 'none',
    hover: mq('(hover: hover)'),
    touchPoints: navigator.maxTouchPoints || 0,
  };
}

/** Measures the refresh rate from animation frames over about a second. */
export function measureRefresh(ms = 1000) {
  return new Promise((resolve) => {
    const times = [];
    const t0 = performance.now();
    const step = (t) => {
      times.push(t);
      if (t - t0 < ms) requestAnimationFrame(step);
      else {
        const d = [];
        for (let i = 1; i < times.length; i++) d.push(times[i] - times[i - 1]);
        d.sort((a, b) => a - b);
        const median = d[Math.floor(d.length / 2)] || 0;
        resolve(median ? Math.round(1000 / median) : null);
      }
    };
    requestAnimationFrame(step);
  });
}

export function connection() {
  const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return {
    online: navigator.onLine,
    supported: !!c,
    type: c?.type || null,
    effectiveType: c?.effectiveType || null,
    downlinkMbps: c?.downlink ?? null,
    rttMs: c?.rtt ?? null,
    saveData: c ? !!c.saveData : null,
  };
}

export async function devices() {
  const out = {
    mediaDevices: null,
    usb: 'usb' in navigator, hid: 'hid' in navigator, serial: 'serial' in navigator,
    bluetooth: 'bluetooth' in navigator, nfc: 'NDEFReader' in window, midi: !!navigator.requestMIDIAccess,
    gamepads: [],
    usbDevices: [], hidDevices: [], serialPorts: [],
  };
  if (navigator.mediaDevices?.enumerateDevices) {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const count = (k) => list.filter((d) => d.kind === k).length;
      out.mediaDevices = {
        cameras: count('videoinput'), microphones: count('audioinput'), speakers: count('audiooutput'),
        labelled: list.some((d) => d.label),
        list: list.map((d) => ({ kind: d.kind, label: d.label || null })),
      };
    } catch (_) { /* blocked */ }
  }
  // Only devices this site was allowed before; finding new ones needs a click (see the Ports & devices page).
  try { if (navigator.usb) out.usbDevices = (await navigator.usb.getDevices()).map(usbInfo); } catch (_) { /* policy */ }
  try { if (navigator.hid) out.hidDevices = (await navigator.hid.getDevices()).map((d) => ({ name: d.productName, vendorId: hex4(d.vendorId), productId: hex4(d.productId) })); } catch (_) { /* policy */ }
  try { if (navigator.serial) out.serialPorts = (await navigator.serial.getPorts()).map((p) => serialInfo(p)); } catch (_) { /* policy */ }
  out.gamepads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean).map((g) => ({ id: g.id, buttons: g.buttons.length, axes: g.axes.length, mapping: g.mapping || 'none' }));
  return out;
}

export const hex4 = (n) => (n == null ? null : n.toString(16).padStart(4, '0'));
export function usbInfo(d) {
  return {
    name: d.productName || null,
    manufacturer: d.manufacturerName || null,
    vendorId: hex4(d.vendorId),
    productId: hex4(d.productId),
    usbVersion: `${d.usbVersionMajor}.${d.usbVersionMinor}`,
    deviceClass: d.deviceClass,
    serial: d.serialNumber || null,
  };
}
export function serialInfo(p) {
  const i = p.getInfo ? p.getInfo() : {};
  return { vendorId: hex4(i.usbVendorId), productId: hex4(i.usbProductId), bluetooth: i.bluetoothServiceClassId || null };
}

/** Web platform features, grouped. Each is a cheap synchronous check. */
export function features() {
  const css = (q) => { try { return CSS.supports(q); } catch (_) { return false; } };
  const w = window, n = navigator;
  return [
    ['App platform', [
      ['Service worker (offline, install)', 'serviceWorker' in n],
      ['Web app manifest install prompt', 'onbeforeinstallprompt' in w],
      ['Badging (app icon counter)', 'setAppBadge' in n],
      ['Notifications', 'Notification' in w],
      ['Push messages', 'PushManager' in w],
      ['Background sync', 'SyncManager' in w],
      ['Web Share', 'share' in n],
      ['File handling (open files with the app)', 'launchQueue' in w],
      ['Window controls overlay', 'windowControlsOverlay' in n],
    ]],
    ['Files and storage', [
      ['File System Access (open and save files)', 'showOpenFilePicker' in w],
      ['Origin private file system', !!n.storage?.getDirectory],
      ['Persistent storage', !!n.storage?.persist],
      ['IndexedDB', 'indexedDB' in w],
      ['Compression streams (gzip)', 'CompressionStream' in w],
    ]],
    ['Hardware access', [
      ['WebUSB', 'usb' in n],
      ['WebHID', 'hid' in n],
      ['Web Serial', 'serial' in n],
      ['Web Bluetooth', 'bluetooth' in n],
      ['Web NFC', 'NDEFReader' in w],
      ['Web MIDI', !!n.requestMIDIAccess],
      ['Gamepad', 'getGamepads' in n],
      ['Vibration', 'vibrate' in n],
      ['Screen Wake Lock', 'wakeLock' in n],
      ['Compute Pressure (CPU load state)', 'PressureObserver' in w],
      ['Battery status', 'getBattery' in n],
      ['Window Management (multiple screens)', 'getScreenDetails' in w],
      ['WebXR (VR/AR)', 'xr' in n],
    ]],
    ['Graphics and compute', [
      ['WebGL 2', typeof WebGL2RenderingContext !== 'undefined'],
      ['WebGPU', 'gpu' in n],
      ['WebAssembly', typeof WebAssembly === 'object'],
      ['WebAssembly SIMD', wasmSimd()],
      ['Shared memory threads (cross-origin isolated)', typeof SharedArrayBuffer === 'function' && !!w.crossOriginIsolated],
      ['OffscreenCanvas', 'OffscreenCanvas' in w],
      ['WebCodecs', 'VideoDecoder' in w],
    ]],
    ['Network', [
      ['WebTransport (HTTP/3)', 'WebTransport' in w],
      ['WebRTC', 'RTCPeerConnection' in w],
      ['Network Information', 'connection' in n],
    ]],
    ['Security and identity', [
      ['Passkeys / WebAuthn', 'PublicKeyCredential' in w],
      ['Credential Management', 'credentials' in n],
      ['Web Crypto', !!w.crypto?.subtle],
      ['Payment Request', 'PaymentRequest' in w],
    ]],
    ['Media and input', [
      ['Media capture (camera, microphone)', !!n.mediaDevices?.getUserMedia],
      ['Screen capture', !!n.mediaDevices?.getDisplayMedia],
      ['Speech synthesis', 'speechSynthesis' in w],
      ['Speech recognition', 'SpeechRecognition' in w || 'webkitSpeechRecognition' in w],
      ['Picture-in-Picture', 'pictureInPictureEnabled' in document],
      ['EyeDropper', 'EyeDropper' in w],
      ['Barcode detection', 'BarcodeDetector' in w],
      ['Local fonts', 'queryLocalFonts' in w],
      ['Clipboard (read and write)', !!n.clipboard?.writeText],
    ]],
    ['CSS and UI', [
      ['Container queries', css('container-type: inline-size')],
      [':has() selector', css('selector(:has(a))')],
      ['Nesting', css('selector(&)')],
      ['View transitions', 'startViewTransition' in document],
      ['Popover', 'popover' in HTMLElement.prototype],
      ['Anchor positioning', css('anchor-name: --a')],
      ['Scroll-driven animations', css('animation-timeline: scroll()')],
      ['Display P3 colours', css('color: color(display-p3 1 0 0)')],
    ]],
  ];
}

const CODECS = [
  ['H.264 (AVC)', 'video/mp4; codecs="avc1.640028"'],
  ['H.265 (HEVC)', 'video/mp4; codecs="hvc1.1.6.L120.90"'],
  ['VP9', 'video/webm; codecs="vp09.00.40.08"'],
  ['AV1', 'video/mp4; codecs="av01.0.08M.08"'],
  ['AAC', 'audio/mp4; codecs="mp4a.40.2"'],
  ['Opus', 'audio/webm; codecs="opus"'],
  ['FLAC', 'audio/flac'],
];

/** Video and audio codecs, and whether decoding is power-efficient (usually: done by hardware). */
export async function codecs() {
  const rows = [];
  for (const [name, type] of CODECS) {
    const video = type.startsWith('video');
    let supported = null, smooth = null, powerEfficient = null;
    if (navigator.mediaCapabilities?.decodingInfo) {
      try {
        const cfg = video
          ? { type: 'media-source', video: { contentType: type, width: 3840, height: 2160, bitrate: 20e6, framerate: 60 } }
          : { type: 'file', audio: { contentType: type, channels: 2, bitrate: 192000, samplerate: 48000 } };
        const r = await navigator.mediaCapabilities.decodingInfo(cfg);
        supported = r.supported; smooth = r.smooth; powerEfficient = r.powerEfficient;
      } catch (_) { /* unknown type string */ }
    }
    if (supported == null) {
      const v = document.createElement(video ? 'video' : 'audio').canPlayType(type);
      supported = v === 'probably' || v === 'maybe';
    }
    rows.push({ name, kind: video ? 'video' : 'audio', supported, smooth4k60: video ? smooth : null, powerEfficient: video ? powerEfficient : null });
  }
  return rows;
}
