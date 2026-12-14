// Turns a page that can draw any frame into an MP4. The same file serves deck-factory and film-factory.
// Two ways to get there:
//   gpu    the page is painted into a canvas (HTML-in-Canvas: drawElementImage) and encoded by the graphics card
//          (WebCodecs) without the pixels ever leaving it. Several times faster; the file is about twice the size for the
//          same quality (`small` runs it through x264 afterwards). Chrome keeps drawElementImage behind a flag and still
//          renames parts of it, so it is never trusted blindly: a few frames are first compared with screenshots.
//   shot   a screenshot per frame, encoded by x264. Works with any Chrome or Edge and any machine.
// `auto` uses the first when everything it needs is there and the pictures match, otherwise the second, and says why.
import { spawn } from 'node:child_process';

// RGB to video colour. Unless told, FFmpeg converts with the standard-definition matrix (BT.601) while the file says
// BT.709, and every saturated colour shifts: a red of 249,66,58 plays back as 255,83,54.
const COLOUR = 'scale=out_color_matrix=bt709:out_range=tv:flags=bicubic+accurate_rnd+full_chroma_int,format=yuv420p';
const TAGS = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
const x264 = (crf, preset) => ['-c:v', 'libx264', '-preset', String(preset), '-crf', String(crf), '-profile:v', 'high', ...TAGS];

// ---- in the page ------------------------------------------------------------------------------------------------
// Moves what is filmed into a canvas that can draw it, and starts an encoder. Returns what is missing, or ''.
async function setup({ selector, W, H, scale, fps, quality, draw }) {
  if (!('drawElementImage' in CanvasRenderingContext2D.prototype) || !('requestPaint' in HTMLCanvasElement.prototype)) return 'this browser cannot paint a page into a canvas';
  const w = W * scale, h = H * scale, config = { codec: w * h > 2228224 ? 'avc1.640033' : 'avc1.64002a', width: w, height: h, framerate: fps, hardwareAcceleration: 'prefer-hardware',
    bitrateMode: 'quantizer', latencyMode: 'quality', avc: { format: 'annexb' } };
  if (!globalThis.VideoEncoder || !(await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return 'no hardware H.264 encoder for this frame size';
  const c = document.createElement('canvas'); c.width = W; c.height = H;   // the check runs at 1:1, start() gives it the film's size
  c.setAttribute('content', 'drawable'); c.setAttribute('layoutsubtree', '');   // today's name, and the one before Chrome 155
  c.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;display:block`;
  let el = document.querySelector(selector);
  if (el === document.body) {   // a film's scenes sit in the body itself: give them a box that looks like it
    const box = document.createElement('div');
    box.style.cssText = `position:relative;width:${W}px;height:${H}px;overflow:hidden`; box.style.background = getComputedStyle(el).background;
    box.append(...[...el.childNodes].filter(n => n.nodeName !== 'SCRIPT')); el.append(c); el = box;
  } else { el.before(c); el.style.transform = 'none'; el.style.left = el.style.top = '0'; }
  el.setAttribute('drawable', ''); c.append(el);
  // a canvas with an alpha channel: on an opaque one Chrome smooths type for LCD screens and letters get coloured edges
  const ctx = c.getContext('2d'), blank = document.getElementById('kit-blank');
  const paint = () => new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error('the page did not paint')), 10000);
    c.onpaint = () => {
      try {
        ctx.reset(); if (blank?.style.display !== 'block') ctx.drawElementImage(el, 0, 0, c.width, c.height);
        ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); clearTimeout(timer); ok();
      } catch (e) { clearTimeout(timer); no(e); }
    };
    c.requestPaint();
  });
  let chunks = [], error = null;
  const enc = new VideoEncoder({ output: k => { const d = new Uint8Array(k.byteLength); k.copyTo(d); chunks.push(d); }, error: e => { error = e; } });
  enc.configure(config);
  const step = (0, eval)(`(${draw})`);
  const take = async () => { const b = new Blob(chunks); chunks = []; return b.size ? new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(b); }) : ''; };
  window.__export = {
    // the share of pixels in which the canvas and a screenshot are clearly apart
    async apart(n, png) {
      await step(n, false); await paint();
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), read = s => { const o = new OffscreenCanvas(W, H).getContext('2d'); o.drawImage(s, 0, 0, W, H); return o.getImageData(0, 0, W, H).data; };
      const a = read(c), b = read(bmp); let off = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 24 || Math.abs(a[i + 1] - b[i + 1]) > 24 || Math.abs(a[i + 2] - b[i + 2]) > 24) off++;
      return off / (a.length / 4);
    },
    start() { c.width = w; c.height = h; },
    // frames a to b; the encoded bytes so far come back as base64
    async run(a, b, from) {
      let drawn = 0;
      for (let n = a; n < b; n++) {
        if (await step(n, n > from) !== 'same') { await paint(); drawn++; }
        const f = new VideoFrame(c, { timestamp: Math.round(n * 1e6 / fps), alpha: 'discard' });
        enc.encode(f, { keyFrame: (n - from) % (fps * 2) === 0, avc: { quantizer: quality } }); f.close();
        while (enc.encodeQueueSize > 4 && !error) await new Promise(r => setTimeout(r, 1));
        if (error) throw error;
      }
      return { drawn, data: await take() };
    },
    async end() { await enc.flush(); return take(); },
  };
  return '';
}
const LIMIT = 0.002;   // the graphics card rounds some edges of type differently; a missing or stale layer is far more than this

// ---- here ---------------------------------------------------------------------------------------------------------
//   open(mode)  → { p, close }: a page ready to be asked for frames, in a browser started for that mode (launch in lib.mjs)
//   selector    what is filmed: '#stage' or 'body'
//   draw        source text of (n, reuse) => …: draws frame n (it may fall between two); with reuse it may answer 'same'
//               instead of drawing when the picture would not change. Asked in ascending order after `reset`.
//   reset       source text of () => …: back to the start
export async function exportFilm({ open, ffmpeg, out, W, H, fps, from, to, selector, draw, reset = '() => {}', capture = 'auto', quality = 18, small = false, crf = 16, preset = 'slow', scale = 1, progress = () => {} }) {
  const encode = (input, output) => {
    const ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', ...input, ...output, '-an', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    let dead = null; ff.stdin.on('error', () => {});
    const closed = new Promise((ok, no) => ff.once('close', c => { if (!c) return ok(); dead = new Error(`ffmpeg exited ${c}`); no(dead); })); closed.catch(() => {});
    return {
      write: buf => new Promise((ok, no) => { if (dead) return no(dead); if (ff.stdin.write(buf)) return ok(); const end = () => no(dead ?? new Error('ffmpeg stopped')); ff.once('close', end); ff.stdin.once('drain', () => { ff.off('close', end); ok(); }); }),
      done: () => { ff.stdin.end(); return closed; }, stop: () => ff.kill(),
    };
  };
  async function gpu() {
    const { p, close } = await open('gpu');
    try {
      const probes = [0.04, 0.3, 0.6, 0.9].map(k => Math.floor(from + k * (to - from))), truth = [];
      await p.eval(`(${reset})()`); for (const n of probes) { await p.eval(`(${draw})(${n}, false)`); truth.push((await p.shot('png')).toString('base64')); }
      await p.eval(`(${reset})()`);
      const missing = await p.eval(setup, { selector, W, H, scale, fps, quality, draw }); if (missing) throw new Error(missing);
      let worst = 0; for (const [i, n] of probes.entries()) worst = Math.max(worst, await p.eval((n, t) => window.__export.apart(n, t), n, truth[i]));
      if (worst > LIMIT) throw new Error(`what it paints differs from a screenshot in ${(worst * 100).toFixed(1)}% of pixels`);
      await p.eval(() => window.__export.start()); await p.eval(`(${reset})()`);
      const ff = encode(['-f', 'h264', '-framerate', String(fps), '-i', '-'], small ? [...x264(crf, preset), '-r', String(fps)]
        : ['-c', 'copy', '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0']);
      let drawn = 0;
      try {
        for (let n = from; n < to; n += 30) {
          const r = await p.eval((...a) => window.__export.run(...a), n, Math.min(to, n + 30), from);
          drawn += r.drawn; if (r.data) await ff.write(Buffer.from(r.data, 'base64')); progress(Math.min(to, n + 30) - from);
        }
        const rest = await p.eval(() => window.__export.end()); if (rest) await ff.write(Buffer.from(rest, 'base64'));
        await ff.done();
      } catch (e) { ff.stop(); throw e; }
      return { mode: 'gpu', why: `${probes.length} frames checked against screenshots, at most ${(worst * 100).toFixed(2)}% of pixels apart`, drawn, reused: to - from - drawn, errors: p.errors };
    } finally { await close(); }
  }
  async function shot(why) {
    if (scale !== 1) throw new Error(`--scale needs the graphics card's way, and ${why || 'screenshots were asked for'}`);
    const { p, close } = await open('shot');
    try {
      await p.eval(`(${reset})()`);
      const ff = encode(['-f', 'image2pipe', '-framerate', String(fps), '-i', '-'], ['-vf', COLOUR, ...x264(crf, preset), '-r', String(fps)]);
      let last = null, drawn = 0;
      try {
        for (let n = from; n < to; n++) {
          if (await p.eval(`(${draw})(${n}, ${n > from})`) !== 'same') { last = await p.shot('png'); drawn++; }
          await ff.write(last); progress(n - from + 1);
        }
        await ff.done();
      } catch (e) { ff.stop(); throw e; }
      return { mode: 'shot', why, drawn, reused: to - from - drawn, errors: p.errors };
    } finally { await close(); }
  }
  if (capture === 'shot') return shot('');
  try { return await gpu(); } catch (e) { if (capture === 'gpu') throw e; return shot(String(e.message).split('\n')[0]); }
}
export const DESCRIBE = { gpu: 'painted and encoded by the graphics card', shot: 'screenshots, encoded by x264' };
