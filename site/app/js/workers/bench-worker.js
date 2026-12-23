/* Storage benchmark worker. Uses a file in the browser's origin private file system (OPFS) through a synchronous
   access handle, the fastest path a web page has to the disk. Writes a test file, reads it back, then does random
   4 KiB reads and writes, and deletes the file. The browser's storage layer and the OS cache sit in between, so the
   numbers are lower (writes) or higher (cached reads) than the raw drive. */
const NAME = 'rigvet-bench.tmp';
const BLOCK = 1 << 20;
const SMALL = 4096;

self.onmessage = async (e) => {
  const { sizeMB = 256, randomSeconds = 3 } = e.data;
  const size = sizeMB * BLOCK;
  let root = null, handle = null;
  const post = (m) => self.postMessage(m);
  try {
    root = await navigator.storage.getDirectory();
    try { await root.removeEntry(NAME); } catch (_) { /* nothing left from an earlier run */ }
    const fh = await root.getFileHandle(NAME, { create: true });
    handle = await fh.createSyncAccessHandle();
    const buf = new Uint8Array(BLOCK);
    for (let o = 0; o < BLOCK; o += 65536) crypto.getRandomValues(buf.subarray(o, o + 65536));

    // Sequential write
    post({ phase: 'seqWrite', progress: 0 });
    let t0 = performance.now();
    for (let off = 0; off < size; off += BLOCK) {
      handle.write(buf, { at: off });
      if ((off / BLOCK) % 16 === 0) post({ phase: 'seqWrite', progress: off / size });
    }
    handle.flush();
    const seqWrite = size / 1e6 / ((performance.now() - t0) / 1000);
    post({ phase: 'seqWrite', progress: 1, result: seqWrite });

    // Sequential read
    t0 = performance.now();
    for (let off = 0; off < size; off += BLOCK) {
      handle.read(buf, { at: off });
      if ((off / BLOCK) % 16 === 0) post({ phase: 'seqRead', progress: off / size });
    }
    const seqRead = size / 1e6 / ((performance.now() - t0) / 1000);
    post({ phase: 'seqRead', progress: 1, result: seqRead });

    // Random 4 KiB, queue depth 1
    const small = new Uint8Array(SMALL);
    crypto.getRandomValues(small);
    const blocks = size / SMALL;
    const randomRun = (write) => {
      let ops = 0;
      const start = performance.now();
      const end = start + randomSeconds * 1000;
      let t = start;
      while (t < end) {
        const at = Math.floor(Math.random() * blocks) * SMALL;
        if (write) handle.write(small, { at }); else handle.read(small, { at });
        ops++;
        if ((ops & 1023) === 0) {
          t = performance.now();
          post({ phase: write ? 'rndWrite' : 'rndRead', progress: (t - start) / (end - start) });
        }
      }
      if (write) handle.flush();
      const secs = (performance.now() - start) / 1000;
      return { iops: ops / secs, mbps: (ops * SMALL) / 1e6 / secs };
    };
    const rndRead = randomRun(false);
    post({ phase: 'rndRead', progress: 1, result: rndRead.mbps });
    const rndWrite = randomRun(true);
    post({ phase: 'rndWrite', progress: 1, result: rndWrite.mbps });

    post({ done: true, results: { sizeMB, seqWrite, seqRead, rndRead, rndWrite } });
  } catch (err) {
    post({ error: (err && (err.name === 'QuotaExceededError' ? 'Not enough space for the test file; pick a smaller size.' : err.message)) || String(err) });
  } finally {
    try { handle?.close(); } catch (_) { /* already closed */ }
    try { await root?.removeEntry(NAME); } catch (_) { /* gone */ }
  }
};
