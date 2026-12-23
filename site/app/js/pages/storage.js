import { h, page, card, kv, note, btn, stat, setStat, fmt, errorLine, copyText, pill, U } from '../ui.js';
import * as P from '../probes.js';
import { saveResult } from '../report.js';
import { t } from '../i18n.js';

/* ---------- Benchmark ---------- */
export async function benchmark(view, ctx) {
  page(view, t('Benchmark'), t('Read and write speed of the browser\'s private storage on this device\'s system drive. Close to the drive\'s speed for writes; reads often come from the memory cache and can be far above it. The Windows app measures any drive directly.'));
  const st = await P.storage();
  if (ctx.signal.aborted) return;
  const c = card(t('Storage benchmark'));
  view.append(c.el);
  if (!st.opfs) {
    c.body.append(kv([[t('Private file system'), null]]), note(t('Needs Chrome or Edge 102+, Safari 15.2+ or Firefox 111+.')));
    return;
  }
  const free = st.quota != null && st.usage != null ? st.quota - st.usage : null;
  const sizes = [64, 256, 1024].filter((s) => free == null || s * 1048576 * 1.2 < free);
  if (!sizes.length) { c.body.append(note(t('Not enough storage allowed for this site to run the benchmark.'))); return; }
  const size = h('select', { 'aria-label': t('Test file size') }, sizes.map((s) => h('option', { value: String(s), text: fmt.ibytes(s * 1048576), selected: s === 256 || sizes.length === 1 })));
  const stats = h('div', { class: 'stats' }, stat(t('Sequential write'), 'seqWrite', U.MBps), stat(t('Sequential read'), 'seqRead', U.MBps), stat(t('4K random read'), 'rndRead', U.MBps), stat(t('4K random write'), 'rndWrite', U.MBps));
  const bar = h('i');
  const label = h('p', { class: 'progress-label', text: t('Ready. The test file is deleted afterwards.') });
  const err = errorLine();
  const run = btn(t('Run benchmark'), null, 'primary');
  const stop = btn(t('Stop'), null, 'secondary', { disabled: true });
  c.body.append(h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', { text: t('Test file') }), size), run, stop),
    stats, h('div', { class: 'progress' }, bar), label, err,
    note((free != null ? t('Uses up to {0} this site may store.', fmt.bytes(free)) : t('Uses the space this site may store.')) + ' '
      + t('4K results are at queue depth 1 (one request at a time), like the desktop app\'s "4K Q1" line.')));

  let worker = null;
  const PHASES = { seqWrite: ['Writing', 0, 0.35], seqRead: ['Reading', 0.35, 0.6], rndRead: ['4K random read', 0.6, 0.8], rndWrite: ['4K random write', 0.8, 1] };
  const finish = () => { worker?.terminate(); worker = null; run.disabled = false; stop.disabled = true; size.disabled = false; };
  ctx.onLeave(async () => {
    if (!worker) return;
    finish();
    // The worker deletes its file itself; if it was stopped mid-way, clean up here.
    setTimeout(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('rigvet-bench.tmp'); } catch (_) { /* gone */ } }, 200);
  });
  stop.addEventListener('click', () => {
    finish();
    label.textContent = t('Stopped.');
    setTimeout(async () => { try { await (await navigator.storage.getDirectory()).removeEntry('rigvet-bench.tmp'); } catch (_) { /* gone */ } }, 200);
  });
  run.addEventListener('click', () => {
    err.textContent = '';
    for (const k of Object.keys(PHASES)) setStat(stats, k, '-');
    run.disabled = true; stop.disabled = false; size.disabled = true;
    worker = new Worker(new URL('../workers/bench-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.error) { err.textContent = m.error; finish(); return; }
      if (m.done) {
        const r = m.results;
        label.textContent = t('Done with a {0} file. 4K: {1} read and {2} write operations per second.', fmt.ibytes(r.sizeMB * 1048576), fmt.num(r.rndRead.iops, 0), fmt.num(r.rndWrite.iops, 0));
        bar.style.width = '100%';
        saveResult('storageBenchmark', {
          target: 'Browser private storage (OPFS)', fileMiB: r.sizeMB,
          seqWriteMBps: Math.round(r.seqWrite), seqReadMBps: Math.round(r.seqRead),
          random4kReadMBps: +r.rndRead.mbps.toFixed(1), random4kReadIops: Math.round(r.rndRead.iops),
          random4kWriteMBps: +r.rndWrite.mbps.toFixed(1), random4kWriteIops: Math.round(r.rndWrite.iops),
        });
        finish();
        return;
      }
      const [name, a, b] = PHASES[m.phase];
      bar.style.width = ((a + (b - a) * m.progress) * 100).toFixed(1) + '%';
      label.textContent = t(name) + '…';
      if (m.result != null) setStat(stats, m.phase, fmt.num(m.result, m.result < 100 ? 1 : 0));
    };
    worker.onerror = (e) => { err.textContent = e.message || t('Benchmark failed'); finish(); };
    worker.postMessage({ sizeMB: +size.value, randomSeconds: 3 });
  });
}

/* ---------- Image checksum ---------- */
export function checksum(view, ctx) {
  page(view, t('Image checksum'), t('Computes the SHA-256 of a disk image (or any file) on this device and compares it with the hash its publisher lists. Do this before you flash an image. The file is read locally and never uploaded.'));
  const c = card('SHA-256');
  const file = h('input', { type: 'file', 'aria-label': t('File to hash') });
  const expected = h('input', { type: 'text', class: 'grow mono', placeholder: t('Expected SHA-256 (optional): paste the hash or its SHA256SUMS line'), 'aria-label': t('Expected SHA-256'), autocomplete: 'off', spellcheck: 'false' });
  const bar = h('i');
  const label = h('p', { class: 'progress-label', text: t('Pick a file, or drop it here.') });
  const out = h('div');
  const err = errorLine();
  const drop = h('div', { class: 'row' }, file);
  c.body.append(drop, h('div', { class: 'row' }, expected), h('div', { class: 'progress' }, bar), label, out, err);
  view.append(c.el, note(t('Hashing runs in a background thread at roughly 80–300 MB/s depending on the device, so a 4 GB image takes about 15–50 seconds.')));

  let worker = null;
  ctx.onLeave(() => worker?.terminate());
  const parseExpected = () => (expected.value.match(/\b[0-9a-f]{64}\b/i) || [''])[0].toLowerCase();
  const compare = (hash) => {
    const want = parseExpected();
    out.textContent = '';
    out.append(kv([
      ['SHA-256', h('span', null, h('span', { class: 'mono', text: hash }), ' ', btn(t('Copy'), (e) => copyText(hash, e.currentTarget)))],
      want ? [t('Matches expected'), want === hash ? t('Yes: the file is intact') : t('No: the file is damaged, incomplete or a different version'), want === hash ? 'ok' : 'bad'] : null,
    ]));
  };
  let last = null;
  expected.addEventListener('input', () => { if (last) compare(last); });

  const start = (f) => {
    if (!f) return;
    worker?.terminate();
    err.textContent = '';
    out.textContent = '';
    last = null;
    bar.style.width = '0';
    label.textContent = t('Hashing {0} ({1})…', f.name, fmt.bytes(f.size));
    worker = new Worker(new URL('../workers/hash-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.error) { err.textContent = m.error; return; }
      if (m.hash) {
        bar.style.width = '100%';
        label.textContent = t('{0}: {1} in {2} s ({3} {4})', f.name, fmt.bytes(m.bytes), fmt.num(m.seconds, 1), fmt.num(m.bytes / 1e6 / Math.max(m.seconds, 0.001), 0), U.MBps);
        last = m.hash;
        compare(m.hash);
        worker.terminate();
        worker = null;
        return;
      }
      bar.style.width = (m.progress * 100).toFixed(1) + '%';
      label.textContent = t('Hashing {0}: {1} of {2}', f.name, fmt.bytes(m.bytes), fmt.bytes(f.size));
    };
    worker.postMessage({ file: f });
  };
  file.addEventListener('change', () => start(file.files[0]));
  c.el.addEventListener('dragover', (e) => { e.preventDefault(); });
  c.el.addEventListener('drop', (e) => { e.preventDefault(); start(e.dataTransfer.files[0]); });
}

/* ---------- Flash, format, clean up ---------- */
export async function diskTools(view, ctx) {
  page(view, t('Flash, format, clean up'), t('These change disks, so they are only in the Rigvet app for Windows, behind its safety checks. A browser can\'t open a drive directly, and that\'s a good thing.'));
  const c = card(t('In the Windows app'));
  c.body.append(h('ul', { class: 'points' },
    h('li', null, h('b', { text: t('Flash image') }), ': ' + t('.img, .iso, .gz, .zip to USB, verified by SHA-256 read-back. Check the image first on the Image checksum page.') + ' ', h('a', { href: '#/checksum', text: t('Image checksum') })),
    h('li', null, h('b', { text: t('Format') }), ': ' + t('FAT32 (also over 32 GB), exFAT and NTFS for removable drives.')),
    h('li', null, h('b', { text: t('Clean up') }), ': ' + t('temporary files, caches and old update files; scan, review, then delete.')),
    h('li', null, h('b', { text: t('Safety') }), ': ' + t('the system disk is never offered, the drive is identified by number, serial and size and checked again right before writing, and you type the size to confirm.'))),
  h('a', { class: 'btn btn-secondary', href: '../#download' }, t('Get the Windows app')));
  view.append(c.el);

  const own = card(t('Clean up this web app'));
  const out = h('div');
  const render = async () => {
    const s = await P.storage();
    if (ctx.signal.aborted) return;
    out.textContent = '';
    out.append(kv([[t('Stored by the web app'), fmt.bytes(s.usage)], [t('Saved test results'), sessionStorage.getItem('rigvet-app-results') ? t('Yes (this tab only)') : t('None')]]));
  };
  own.body.append(out, h('div', { class: 'actions' }, btn(t('Delete web app data'), async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      for (const k of await caches.keys()) if (k.startsWith('rigvet-app-')) await caches.delete(k);
      try { await (await navigator.storage.getDirectory()).removeEntry('rigvet-bench.tmp'); } catch (_) { /* none */ }
      for (const k of Object.keys(localStorage)) if (k.startsWith('rigvet-')) localStorage.removeItem(k);
      sessionStorage.clear();
    } finally { b.disabled = false; }
    await render();
    out.append(pill(t('Deleted. The offline copy comes back on the next load.'), 'ok'));
  })), note(t('Removes the offline copy, saved settings (language, theme) and test results of the web app. Nothing else on this device is touched.')));
  view.append(own.el);
  await render();
}
