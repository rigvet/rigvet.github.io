/* Hashes a File with SHA-256 chunk by chunk, so multi-gigabyte images never have to fit in memory. */
import { Sha256 } from '../sha256.js';

self.onmessage = async (e) => {
  const file = e.data.file;
  const sha = new Sha256();
  const reader = file.stream().getReader();
  let done = 0, lastPost = 0;
  const t0 = performance.now();
  try {
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      sha.update(value);
      done += value.length;
      const t = performance.now();
      if (t - lastPost > 150) { lastPost = t; self.postMessage({ progress: done / file.size, bytes: done, seconds: (t - t0) / 1000 }); }
    }
    self.postMessage({ hash: sha.hex(), bytes: done, seconds: (performance.now() - t0) / 1000 });
  } catch (err) {
    self.postMessage({ error: err.message || String(err) });
  }
};
