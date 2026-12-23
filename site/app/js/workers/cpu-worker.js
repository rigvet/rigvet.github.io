/* CPU benchmark worker: hashes a 1 MB buffer with SHA-256 for a fixed time and reports how much it got through.
   Pure integer work in one thread; run one worker for the single-thread score and one per logical processor for
   the multi-thread score. */
import { Sha256 } from '../sha256.js';

self.onmessage = (e) => {
  const ms = e.data.ms || 3000;
  const buf = new Uint8Array(1 << 20);
  for (let i = 0; i < buf.length; i++) buf[i] = (i * 2654435761) >>> 24;
  // Short warm-up so the JIT has compiled the hash before timing starts.
  new Sha256().update(buf.subarray(0, 1 << 18)).hex();
  let bytes = 0;
  const t0 = performance.now();
  let t = t0;
  while (t - t0 < ms) {
    const s = new Sha256();
    s.update(buf);
    s.hex();
    bytes += buf.length;
    t = performance.now();
  }
  self.postMessage({ bytes, ms: t - t0 });
};
