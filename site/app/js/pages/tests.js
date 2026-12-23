/* Device tests: things you check by hand. Camera and microphone are opened only when you press Start, and released
   when you press Stop or leave the page. Nothing is recorded to disk or sent anywhere. */
import { h, page, card, kv, note, btn, errorLine, fmt, U } from '../ui.js';
import { t, tn } from '../i18n.js';
import { saveResult } from '../report.js';

/* ---------- Keyboard ---------- */
const ROWS = [
  ['Escape', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'PrintScreen', 'ScrollLock', 'Pause'],
  ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace', 'Insert', 'Home', 'PageUp'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash', 'Delete', 'End', 'PageDown'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Enter'],
  ['ShiftLeft', 'IntlBackslash', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight', 'ArrowUp'],
  ['ControlLeft', 'MetaLeft', 'AltLeft', 'Space', 'AltRight', 'MetaRight', 'ContextMenu', 'ControlRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
];
const NUMPAD = [
  ['NumLock', 'NumpadDivide', 'NumpadMultiply', 'NumpadSubtract'],
  ['Numpad7', 'Numpad8', 'Numpad9', 'NumpadAdd'],
  ['Numpad4', 'Numpad5', 'Numpad6'],
  ['Numpad1', 'Numpad2', 'Numpad3', 'NumpadEnter'],
  ['Numpad0', 'NumpadDecimal'],
];
const LABEL = {
  Escape: 'Esc', Backquote: '`', Minus: '-', Equal: '=', Backspace: '⌫', Tab: 'Tab', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  CapsLock: 'Caps', Semicolon: ';', Quote: '\'', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'Shift', IntlBackslash: '<>', Comma: ',', Period: '.',
  Slash: '/', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', MetaLeft: 'Win/⌘', MetaRight: 'Win/⌘', AltLeft: 'Alt', AltRight: 'AltGr', Space: 'Space',
  ContextMenu: 'Menu', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', PrintScreen: 'PrtSc', ScrollLock: 'ScrLk', Pause: 'Pause',
  Insert: 'Ins', Home: 'Home', PageUp: 'PgUp', Delete: 'Del', End: 'End', PageDown: 'PgDn', NumLock: 'Num', NumpadDivide: '/', NumpadMultiply: '*',
  NumpadSubtract: '-', NumpadAdd: '+', NumpadEnter: 'Ent', NumpadDecimal: '.',
};
const WIDE = { Backspace: 4.4, Tab: 3.3, Backslash: 3.3, CapsLock: 3.9, Enter: 4.6, ShiftLeft: 3, ShiftRight: 5.4, Space: 14, NumpadAdd: 2.2, Numpad0: 4.6 };
const label = (code) => LABEL[code] || code.replace(/^Key|^Digit|^Numpad/, '');

export function keyboard(view, ctx) {
  page(view, t('Keyboard'), t('Press every key. Keys you have pressed stay outlined; the key you hold is red. Keys the browser keeps for itself (some function and system shortcuts) may not reach the page.'));
  const keys = new Map();
  const mk = (code) => { const k = h('div', { class: 'key', title: code, text: label(code), style: `min-width:${WIDE[code] || 2.2}rem` }); keys.set(code, k); return k; };
  const main = h('div', { class: 'kbd' }, ROWS.map((r) => h('div', { class: 'kbd-row' }, r.map(mk))));
  const pad = h('div', { class: 'kbd' }, NUMPAD.map((r) => h('div', { class: 'kbd-row' }, r.map(mk))));
  const info = h('div');
  const other = h('p', { class: 'note' });
  const count = h('p', { class: 'note' });
  const seen = new Set(), extra = new Set();
  const c = card(t('Keys'), { actions: [btn(t('Reset'), () => { seen.clear(); extra.clear(); keys.forEach((k) => k.classList.remove('seen', 'down')); update(); })] });
  c.body.append(h('div', { class: 'two-col', style: 'grid-template-columns:auto auto;justify-content:start;overflow-x:auto' }, main, pad), count, other);
  const last = card(t('Last key'));
  last.body.append(info);
  view.append(c.el, last.el);
  const update = () => {
    count.textContent = t('{0} of {1} keys on this layout pressed.', [...seen].filter((s) => keys.has(s)).length, keys.size);
    other.textContent = extra.size ? t('Other keys: {0}', [...extra].join(', ')) : '';
    saveResult('keyboardTest', { keysPressed: [...seen].length, layoutKeys: keys.size, otherKeys: [...extra] });
  };
  const down = (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    e.preventDefault();
    const code = e.code || e.key;
    seen.add(code);
    const k = keys.get(code);
    if (k) k.classList.add('seen', 'down'); else extra.add(code);
    info.textContent = '';
    info.append(kv([['key', e.key === ' ' ? 'Space' : e.key], ['code', e.code || '-'], ['location', t(['standard', 'left', 'right', 'numpad'][e.location] || String(e.location))], ['repeat', e.repeat ? t('yes (held down)') : t('no')],
      ['modifiers', [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta']
      .filter(Boolean).join(' + ') || t('none')]]));
    update();
  };
  const up = (e) => { keys.get(e.code)?.classList.remove('down'); };
  const blur = () => keys.forEach((k) => k.classList.remove('down'));
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  ctx.onLeave(() => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); });
  info.append(note(t('Waiting for a key…')));
  count.textContent = t('{0} of {1} keys on this layout pressed.', 0, keys.size);
}

/* ---------- Mouse & touch ---------- */
export function pointer(view, ctx) {
  page(view, t('Mouse & touch'), t('Click every button, scroll, and draw across the whole pad. Lines that break up point to a worn touchpad or a bad touch screen area.'));
  const canvas = h('canvas', { class: 'pad' });
  const BTN = [[1, 'Left'], [4, 'Middle'], [2, 'Right'], [8, 'Back'], [16, 'Forward']];
  const chips = new Map(BTN.map(([bit, name]) => [bit, h('span', { class: 'btn-chip', text: t(name) })]));
  const info = h('div');
  const c = card(t('Pad'), { actions: [btn(t('Clear'), () => clear())] });
  c.body.append(canvas, h('div', { class: 'btn-row', style: 'margin-top:0.6rem' }, [...chips.values()]));
  const d = card(t('Readings'));
  d.body.append(info);
  view.append(c.el, d.el);
  const g = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue('--accent').trim() || 'red';
  const muted = style.getPropertyValue('--muted').trim() || 'gray';
  const size = () => { const r = canvas.getBoundingClientRect(); const dpr = devicePixelRatio || 1; canvas.width = r.width * dpr; canvas.height = r.height * dpr; g.scale(dpr, dpr); };
  const clear = () => { size(); seenButtons.clear(); chips.forEach((ch) => ch.classList.remove('on')); };
  const seenButtons = new Set();
  size();
  const last = new Map();
  let wheel = 0, maxTouch = 0, clicks = 0;
  const show = (e) => {
    info.textContent = '';
    info.append(kv([[t('Type'), t(e.pointerType || 'mouse')], [t('Position'), `${Math.round(e.offsetX)}, ${Math.round(e.offsetY)}`], [t('Pressure'), e.pressure != null ? e.pressure.toFixed(2) : null],
      [t('Tilt'), e.tiltX || e.tiltY ? `${e.tiltX}°, ${e.tiltY}°` : '0°'], [t('Contact size'), e.width > 1 ? `${e.width.toFixed(0)} × ${e.height.toFixed(0)} ${t('px')}` : '-'],
      [t('Touch points (most at once)'), t('{0} ({1}; device supports {2})', last.size, maxTouch, navigator.maxTouchPoints || 0)], [t('Wheel'), t('{0} px scrolled', fmt.num(wheel, 0))], [t('Double-clicks'), String(clicks)]]));
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    last.set(e.pointerId, [e.offsetX, e.offsetY]);
    maxTouch = Math.max(maxTouch, last.size);
    for (const [bit] of BTN) if (e.buttons & bit) { seenButtons.add(bit); chips.get(bit).classList.add('on'); }
    show(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = last.get(e.pointerId);
    if (p) {
      g.strokeStyle = e.pointerType === 'mouse' && !(e.buttons & 1) ? muted : accent;
      g.lineWidth = 1 + (e.pressure || 0.5) * 4;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(e.offsetX, e.offsetY); g.stroke();
      last.set(e.pointerId, [e.offsetX, e.offsetY]);
    }
    show(e);
  });
  const end = (e) => { last.delete(e.pointerId); show(e); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('dblclick', () => { clicks++; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); wheel += Math.abs(e.deltaY) + Math.abs(e.deltaX); }, { passive: false });
  // Back/forward buttons would navigate away: keep them on the pad.
  const aux = (e) => { if (e.target === canvas && (e.button === 3 || e.button === 4)) e.preventDefault(); };
  window.addEventListener('mouseup', aux);
  window.addEventListener('resize', clear);
  ctx.onLeave(() => { window.removeEventListener('mouseup', aux); window.removeEventListener('resize', clear); });
  info.append(note(t('Touch, click or draw on the pad.')));
}

/* ---------- Screen pixels ---------- */
const COLOURS = [['#000000', 'Black: bright dots are stuck pixels; light at the edges is backlight bleed'], ['#FFFFFF', 'White: dark dots are dead pixels'],
  ['#FF0000', 'Red'], ['#00FF00', 'Green'], ['#0000FF', 'Blue'], ['#808080', 'Grey: look for uneven patches (clouding)'],
  ['#FFFF00', 'Yellow'], ['#00FFFF', 'Cyan'], ['#FF00FF', 'Magenta']];

export function screen(view, ctx) {
  page(view, t('Screen pixels'), t('Fills the screen with one colour at a time. Look closely for dots that stay the wrong colour, for light leaking at the edges, and for uneven patches.'));
  const c = card(t('Full-screen test'));
  c.body.append(h('div', { class: 'actions' }, btn(t('Start'), () => start(), 'primary')),
    note(t('Click, tap or press Space / → for the next colour, ← for the previous one, Esc to stop. Turn the brightness up and look in a dim room.')));
  view.append(c.el);
  let layer = null;
  const stop = () => {
    if (!layer) return;
    layer.remove();
    layer = null;
    window.removeEventListener('keydown', key);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  let i = 0;
  const show = () => {
    layer.style.background = COLOURS[i][0];
    layer.querySelector('p').textContent = `${i + 1}/${COLOURS.length} · ${t(COLOURS[i][1])}`;
  };
  const step = (d) => { i = (i + d + COLOURS.length) % COLOURS.length; show(); };
  const key = (e) => {
    if (e.key === 'Escape') stop();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); step(1); }
  };
  const start = () => {
    i = 0;
    // Test colours are the content of this test, not theme colours.
    layer = h('div', { class: 'fill-screen', onclick: () => step(1) }, h('p'));
    document.body.append(layer);
    show();
    setTimeout(() => layer?.querySelector('p') && (layer.querySelector('p').hidden = true), 3000);
    layer.requestFullscreen?.().catch(() => {});
    window.addEventListener('keydown', key);
  };
  const fs = () => { if (!document.fullscreenElement) stop(); };
  document.addEventListener('fullscreenchange', fs);
  ctx.onLeave(() => { document.removeEventListener('fullscreenchange', fs); stop(); });
}

/* ---------- Speakers ---------- */
export function speakers(view, ctx) {
  page(view, t('Speakers'), t('Plays test tones. Start at a low volume.'));
  let ac = null, nodes = [];
  const ensure = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; };
  const stopAll = () => { for (const n of nodes) { try { n.stop(); } catch (_) { /* already stopped */ } } nodes = []; };
  const tone = (pan, freq = 440, secs = 1.5) => {
    stopAll();
    const a = ensure();
    const o = a.createOscillator(), g = a.createGain(), p = a.createStereoPanner ? a.createStereoPanner() : null;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, a.currentTime);
    g.gain.linearRampToValueAtTime(0.2, a.currentTime + 0.05);
    g.gain.setValueAtTime(0.2, a.currentTime + secs - 0.05);
    g.gain.linearRampToValueAtTime(0, a.currentTime + secs);
    if (p) { p.pan.value = pan; o.connect(g).connect(p).connect(a.destination); } else o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + secs);
    nodes.push(o);
  };
  const sweep = () => {
    stopAll();
    const a = ensure();
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(20, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(20000, a.currentTime + 10);
    g.gain.value = 0.15;
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 10);
    nodes.push(o);
  };
  const c = card(t('Tones'));
  c.body.append(h('div', { class: 'actions' }, btn(t('Left'), () => tone(-1)), btn(t('Both'), () => tone(0)), btn(t('Right'), () => tone(1)),
    btn(t('Low (100 Hz)'), () => tone(0, 100, 2)), btn(t('Sweep 20 Hz – 20 kHz'), sweep), btn(t('Stop'), stopAll)),
  note(t('Left and right should come only from that side. During the sweep listen for rattling or buzzing; most people stop hearing it somewhere between 12 and 18 kHz.')));
  view.append(c.el);
  ctx.onLeave(() => { stopAll(); ac?.close(); });
}

/* ---------- Microphone ---------- */
export function mic(view, ctx) {
  page(view, t('Microphone'), t('Shows the input level and lets you record a few seconds to play back. The recording stays in this page.'));
  let stream = null, ac = null, raf = 0;
  const level = h('i');
  const meter = h('div', { class: 'meter', style: 'height:10px' }, level);
  const peakEl = h('p', { class: 'note', text: t('Not started.') });
  const info = h('div');
  const audio = h('audio', { controls: true, hidden: true });
  const err = errorLine();
  const startB = btn(t('Start'), () => start(), 'primary');
  const stopB = btn(t('Stop'), () => stop(), 'secondary', { disabled: true });
  const recB = btn(t('Record 5 s'), () => record(), 'secondary', { disabled: true });
  const c = card(t('Input'));
  c.body.append(h('div', { class: 'actions' }, startB, stopB, recB), meter, peakEl, audio, err, info);
  view.append(c.el);
  const stop = () => {
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((x) => x.stop());
    stream = null;
    ac?.close();
    ac = null;
    level.style.width = '0';
    startB.disabled = false; stopB.disabled = true; recB.disabled = true;
  };
  const start = async () => {
    err.textContent = '';
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { err.textContent = t('No access to a microphone: {0}', e.message); return; }
    startB.disabled = true; stopB.disabled = false; recB.disabled = !window.MediaRecorder;
    const tr = stream.getAudioTracks()[0];
    const s = tr.getSettings();
    info.textContent = '';
    info.append(kv([[t('Device'), tr.label || t('Microphone')], [t('Sample rate'), s.sampleRate ? `${fmt.num(s.sampleRate, 0)} ${t('Hz')}` : null], [t('Channels'), s.channelCount],
      [t('Echo cancellation'), fmt.yes(s.echoCancellation)], [t('Noise suppression'), fmt.yes(s.noiseSuppression)], [t('Auto gain'), fmt.yes(s.autoGainControl)]]));
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const an = ac.createAnalyser();
    an.fftSize = 2048;
    ac.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    let peak = -Infinity;
    const loop = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const db = 20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-8);
      peak = Math.max(peak, db);
      level.style.width = Math.max(0, Math.min(100, (db + 60) * (100 / 60))).toFixed(0) + '%';
      peakEl.textContent = t('Level {0} dBFS · peak {1} dBFS. Speak normally: it should reach about −30 to −10.', fmt.num(db, 0), fmt.num(peak, 0));
      raf = requestAnimationFrame(loop);
    };
    loop();
  };
  const record = () => {
    if (!stream) return;
    const chunks = [];
    const r = new MediaRecorder(stream);
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.src = URL.createObjectURL(new Blob(chunks, { type: r.mimeType }));
      audio.hidden = false;
      recB.disabled = !stream;
      recB.textContent = t('Record 5 s');
    };
    recB.disabled = true;
    recB.textContent = t('Recording…');
    r.start();
    setTimeout(() => r.state !== 'inactive' && r.stop(), 5000);
  };
  ctx.onLeave(() => { stop(); if (audio.src) URL.revokeObjectURL(audio.src); });
}

/* ---------- Camera ---------- */
export function camera(view, ctx) {
  page(view, t('Camera'), t('Live preview with what the camera actually delivers. Nothing is recorded.'));
  let stream = null;
  const video = h('video', { class: 'cam', autoplay: true, playsInline: true, muted: true });
  const pick = h('select', { 'aria-label': t('Camera'), hidden: true });
  const info = h('div');
  const err = errorLine();
  const startB = btn(t('Start'), () => start(), 'primary');
  const stopB = btn(t('Stop'), () => stop(), 'secondary', { disabled: true });
  const c = card(t('Preview'));
  c.body.append(h('div', { class: 'actions' }, startB, stopB, pick), video, err);
  const d = card(t('Camera'));
  d.body.append(info);
  view.append(c.el, d.el);
  let frames = 0, fpsTimer = 0;
  const stop = () => {
    stream?.getTracks().forEach((x) => x.stop());
    stream = null;
    video.srcObject = null;
    clearInterval(fpsTimer);
    startB.disabled = false; stopB.disabled = true;
  };
  const start = async (deviceId) => {
    err.textContent = '';
    stop();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 60 } } });
    } catch (e) { err.textContent = t('No access to a camera: {0}', e.message); return; }
    video.srcObject = stream;
    startB.disabled = true; stopB.disabled = false;
    const tr = stream.getVideoTracks()[0];
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'videoinput');
    pick.textContent = '';
    cams.forEach((x, i) => pick.append(h('option', { value: x.deviceId, text: x.label || t('Camera {0}', i + 1), selected: x.label === tr.label })));
    pick.hidden = cams.length < 2;
    const s = tr.getSettings();
    const caps = tr.getCapabilities ? tr.getCapabilities() : {};
    const measured = h('span', { text: t('measuring…') });
    info.textContent = '';
    info.append(kv([[t('Device'), tr.label], [t('Delivered'), t('{0} × {1} at {2} {3}', s.width, s.height, s.frameRate ? Math.round(s.frameRate) : '?', U.fps)], [t('Measured frame rate'), measured],
      [t('Highest supported'), caps.width ? `${caps.width.max} × ${caps.height.max}` : null], [t('Facing'), s.facingMode ? t(s.facingMode) : null]]));
    frames = 0;
    if (video.requestVideoFrameCallback) {
      const cb = () => { frames++; if (stream) video.requestVideoFrameCallback(cb); };
      video.requestVideoFrameCallback(cb);
      let lastT = performance.now();
      fpsTimer = setInterval(() => { const now = performance.now(); measured.textContent = `${Math.round((frames * 1000) / (now - lastT))} ${U.fps}`; frames = 0; lastT = now; }, 1000);
    } else measured.textContent = t('not measurable in this browser');
    saveResult('cameraTest', { device: tr.label || null, width: s.width, height: s.height, frameRate: s.frameRate ? Math.round(s.frameRate) : null });
  };
  pick.addEventListener('change', () => start(pick.value));
  ctx.onLeave(stop);
  info.append(note(t('Press Start and allow camera access. Frame rate drops in dim light on most webcams.')));
}

/* ---------- Gamepad ---------- */
export function gamepad(view, ctx) {
  page(view, t('Gamepad'), t('Connect a controller and press any button. Sticks should rest at the centre; drift shows as a bar that won\'t settle.'));
  const out = h('div');
  view.append(out);
  let raf = 0;
  const panels = new Map();
  const build = (gp) => {
    const c = card(gp.id, { actions: gp.vibrationActuator ? [btn(t('Rumble'), () => gp.vibrationActuator.playEffect?.('dual-rumble', { duration: 600, strongMagnitude: 1, weakMagnitude: 1 }).catch(() => {}))] : [] });
    const buttons = h('div', { class: 'btn-row' }, gp.buttons.map((_, i) => h('span', { class: 'btn-chip', text: String(i) })));
    const axes = h('div', null, gp.axes.map((_, i) => h('div', { class: 'axis' }, h('span', { text: t('Axis {0}', i) }), h('div', { class: 'meter' }, h('i')), h('span', { text: '0.00' }))));
    c.body.append(note(t('Mapping: {0}', gp.mapping || t('non-standard')) + ' · ' + tn(gp.buttons.length, '{n} button', '{n} buttons') + ' · ' + tn(gp.axes.length, '{n} axis', '{n} axes')), buttons, axes);
    out.append(c.el);
    panels.set(gp.index, { el: c.el, buttons, axes });
  };
  const loop = () => {
    const pads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean);
    for (const [i, p] of panels) if (!pads.some((g) => g.index === i)) { p.el.remove(); panels.delete(i); }
    if (!pads.length && !out.querySelector('.note.waiting')) { out.textContent = ''; out.append(h('p', { class: 'note waiting', text: t('No controller yet. Connect one and press a button (browsers only show controllers after a button press).') })); }
    if (pads.length) out.querySelector('.note.waiting')?.remove();
    for (const gp of pads) {
      if (!panels.has(gp.index)) build(gp);
      const p = panels.get(gp.index);
      gp.buttons.forEach((b, i) => { const chip = p.buttons.children[i]; chip.classList.toggle('on', b.pressed); chip.textContent = b.value > 0 && b.value < 1 ? b.value.toFixed(2) : String(i); });
      gp.axes.forEach((v, i) => {
        const row = p.axes.children[i];
        const bar = row.querySelector('i');
        const w = Math.abs(v) * 50;
        bar.style.width = Math.max(2, w).toFixed(1) + '%';
        bar.style.marginLeft = (v < 0 ? 50 - w : 50).toFixed(1) + '%';
        row.lastChild.textContent = v.toFixed(2);
      });
    }
    raf = requestAnimationFrame(loop);
  };
  loop();
  ctx.onLeave(() => cancelAnimationFrame(raf));
}
