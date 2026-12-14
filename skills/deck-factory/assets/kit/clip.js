// A recording as numbered frames, so it can be scrubbed like everything else. Live, at(n) hands back the nearest
// frame already decoded and fetches ahead, so the loop never waits for the network or the decoder; for stills and
// film, exact(n) waits for the very frame. Frames come back as ImageBitmaps (flipped for WebGL unless flipY: false).
export function clip({ url, frames, ahead = 18, behind = 3, flipY = true }) {
  const cache = new Map();   // n → ImageBitmap, or the promise of one
  let held = null;
  const fix = n => Math.min(frames - 1, Math.max(0, Math.round(n)));
  function load(n) {
    if (!cache.has(n)) {
      const p = fetch(url(n)).then(r => { if (!r.ok) throw new Error(`${r.status} ${url(n)}`); return r.blob(); })
        .then(b => createImageBitmap(b, flipY ? { imageOrientation: 'flipY' } : undefined))
        .then(bmp => { if (cache.get(n) === p) cache.set(n, bmp); else bmp.close(); return bmp; });
      p.catch(() => { if (cache.get(n) === p) cache.delete(n); });
      cache.set(n, p);
    }
    return cache.get(n);
  }
  function trim(n) {
    for (const [k, v] of cache) if ((k < n - behind || k > n + ahead) && v !== held) { if (v instanceof ImageBitmap) v.close(); cache.delete(k); }
  }
  const warm = (n, count = ahead) => { n = fix(n); for (let k = n; k <= Math.min(frames - 1, n + count); k++) load(k); };
  return {
    frames, warm,
    at(n) {
      n = fix(n); trim(n); warm(n);
      for (let k = n; k >= Math.max(0, n - behind); k--) { const v = cache.get(k); if (v instanceof ImageBitmap) return (held = v); }
      return held;
    },
    async exact(n) { n = fix(n); const bmp = await load(n); held = bmp; trim(n); return bmp; },
  };
}
