// Shared by the tools. Nothing to install: Node 22 or later and an installed Chrome, Edge or Chromium, driven over
// its DevTools connection. FFmpeg is needed only for MP4 (render.mjs).
// A project is any folder with films/<id>/ in it; run the tools from there (or pass --root). Positional arguments
// first, then --name value flags.
// Optional film-factory.json in the project: { "chrome": "path", "ffmpeg": "path" }.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { delimiter, dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const A = (() => {
  const out = { _: [] }, v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) {
    if (!v[i].startsWith('--')) out._.push(v[i]);
    else if (v[i + 1] === undefined || v[i + 1].startsWith('--')) out[v[i].slice(2)] = true;
    else out[v[i].slice(2)] = v[++i];
  }
  return out;
})();
export const arg = (name, fallback) => A[name] ?? fallback;
export const positional = A._;

export const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = resolve(String(arg('root', process.cwd())));
// a project may carry its own copy of the kit; otherwise the skill's
export const KIT = [join(ROOT, 'kit'), join(SKILL, 'assets', 'kit')].find(p => existsSync(join(p, 'film.js')));
const CONFIG = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'film-factory.json'), 'utf8')); } catch { return {}; } })();

export const films = () => (existsSync(join(ROOT, 'films')) ? readdirSync(join(ROOT, 'films')).filter(d => existsSync(join(ROOT, 'films', d, 'index.html'))) : []);
export function filmId() {
  const all = films(), id = positional[0] ?? (all.length === 1 ? all[0] : null);
  if (!id || !all.includes(id)) { console.error(`Which film? In ${ROOT}: ${all.join(', ') || 'none (make one with new.mjs)'}`); process.exit(1); }
  return id;
}
export const outDir = async (id, ...more) => { const p = join(ROOT, 'out', id, ...more); await mkdir(p, { recursive: true }); return p; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- finding the browser and FFmpeg -----------------------------------------------------------------------------
function which(name) {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) { const p = join(dir, name); if (dir && existsSync(p)) return p; }
  return null;
}
export function findChrome() {
  for (const p of [process.env.CHROME_PATH, CONFIG.chrome]) if (p && existsSync(p)) return p;
  let list;
  if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    list = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'Chromium/Application/chrome.exe'].flatMap(x => roots.map(r => join(r, x)));
  } else if (process.platform === 'darwin') {
    list = ['Google Chrome', 'Microsoft Edge', 'Chromium'].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`);
  } else list = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(which).filter(Boolean);
  const hit = list.find(p => existsSync(p));
  if (!hit) throw new Error('No Chrome, Edge or Chromium found. Install one, or set CHROME_PATH (or "chrome" in film-factory.json) to its executable.');
  return hit;
}
export function findFfmpeg() {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  for (const p of [process.env.FFMPEG, CONFIG.ffmpeg, which(exe), join(ROOT, 'node_modules', 'ffmpeg-static', exe)]) if (p && existsSync(p)) return p;
  return null;
}

// ---- the server -------------------------------------------------------------------------------------------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const indexPage = () => `<!doctype html><meta charset="utf-8"><title>Films</title>
<style>body{background:#111;color:#eee;font:18px/1.5 system-ui,"Segoe UI",sans-serif;margin:48px}a{color:#fff}li{margin:10px 0}small,p{color:#999}</style>
<h1>Films</h1><ul>${films().map(d => `<li><a href="/films/${esc(d)}/?play">${esc(d)}</a> <small>· <a href="/films/${esc(d)}/">first frame</a></small></li>`).join('') || '<li>None yet.</li>'}</ul>
<p>While it plays: space pauses, left and right step a second, Home goes to the start.</p>`;

// Serves the project: /films and /out from the project folder, /kit from the kit.
export function serve({ port = 0, host = '127.0.0.1' } = {}) {
  const server = createServer(async (req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if (p === '/') { res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }); return res.end(indexPage()); }
      const base = p.startsWith('/kit/') ? KIT : ROOT;
      let path = normalize(join(base, p.startsWith('/kit/') ? p.slice(4) : p));
      if (path !== base && !path.startsWith(base + sep)) { res.writeHead(403); return res.end(); }
      let info = await stat(path).catch(() => null);
      if (info?.isDirectory()) {
        if (!p.endsWith('/')) { res.writeHead(302, { location: `${p}/` }); return res.end(); }
        path = join(path, 'index.html'); info = await stat(path).catch(() => null);
      }
      if (!info) { res.writeHead(404); return res.end(); }
      const head = { 'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (r && (r[1] || r[2])) {   // a video being seeked asks for part of its file
        const start = r[1] ? Number(r[1]) : info.size - Number(r[2]), end = r[1] && r[2] ? Math.min(Number(r[2]), info.size - 1) : info.size - 1;
        res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${info.size}`, 'content-length': end - start + 1 });
        return createReadStream(path, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...head, 'content-length': info.size });
      createReadStream(path).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e.message)); }
  });
  return new Promise((ok, no) => {
    server.once('error', no);
    server.listen(port, host, () => ok({ url: `http://${host === '127.0.0.1' ? 'localhost' : host}:${server.address().port}`, close: () => new Promise(c => { server.closeAllConnections?.(); server.close(c); }) }));
  });
}

// ---- the browser ------------------------------------------------------------------------------------------------
const KEYS = { PageDown: 34, PageUp: 33, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13, Backspace: 8, F5: 116, '.': 190 };

// Headless, with the machine's own GPU where there is one (canvas and WebGL scenes need it to be quick).
// On Windows the page itself is put together without the GPU: with it, Chrome 159 on an AMD Vega 8 took about a second per
// screenshot and some frames did not come out the same twice (2026-12-12). WebGL still runs on the GPU.
// `film` (export.mjs) leaves it on: it takes hardly any screenshots, and the graphics card paints and encodes the frames.
export async function launch({ width = 1080, height = 1350, film = false } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'film-factory-'));
  const proc = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', '--ignore-gpu-blocklist', '--enable-gpu-rasterization',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required', ...(process.platform === 'win32' ? ['--use-angle=d3d11', ...(film ? [] : ['--disable-gpu-compositing'])] : []),
    // a film is for any screen, so no LCD smoothing (it leaves coloured edges on type); and what export.mjs needs to film the page from inside
    '--disable-lcd-text', ...(film ? ['--enable-blink-features=CanvasDrawElement', '--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
    ...(process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : []),   // a root shell in a container cannot start Chrome's sandbox
    'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((ok, no) => {
    let buf = ''; const timer = setTimeout(() => no(new Error('The browser did not start within 30 s')), 30000);
    proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(timer); ok(m[1]); } });
    proc.once('exit', c => { clearTimeout(timer); no(new Error(`The browser exited (${c}) before it could be reached`)); });
  });
  process.once('exit', () => { try { proc.kill(); } catch {} });   // a tool that dies takes its browser with it
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('No DevTools connection')); });
  let seq = 0; const waiting = new Map(), listeners = new Set();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (!m.id) { for (const f of listeners) f(m); return; }
    const p = waiting.get(m.id); waiting.delete(m.id);
    if (p) m.error ? p.no(new Error(`${p.method}: ${m.error.message}`)) : p.ok(m.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no, method }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

  // a new page, or (with targetId) one the browser already has, such as a window another page opened
  async function page({ width: w = width, height: h = height, targetId: existing } = {}) {
    const targetId = existing ?? (await send('Target.createTarget', { url: 'about:blank' })).targetId;
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    const errors = [], requests = [], waiters = [];
    const text = a => a.value ?? a.description ?? a.type;
    const on = m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(text).join(' '));
      else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`.trim());
      else if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
      for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].method === m.method) waiters.splice(i, 1)[0].ok();
    };
    listeners.add(on);
    // the page has loaded (a change of #fragment alone loads nothing, and counts); never wait for ever
    const loaded = (within = true) => new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('the page did not load within 60 s')), 60000);
      const done = () => { clearTimeout(timer); ok(); };
      waiters.push({ method: 'Page.loadEventFired', ok: done });
      if (within) waiters.push({ method: 'Page.navigatedWithinDocument', ok: done });
    });
    for (const d of ['Page', 'Runtime', 'Log', 'Network']) await s(`${d}.enable`);
    await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    const self = {
      errors, requests, send: s,
      size: (w2, h2) => s('Emulation.setDeviceMetricsOverride', { width: w2, height: h2, deviceScaleFactor: 1, mobile: false }),
      async goto(url) { const done = loaded(); await s('Page.navigate', { url }); await done; },
      async reload() { const done = loaded(false); await s('Page.reload', { ignoreCache: true }); await done; },
      // run a function (or an expression) in the page; its arguments must be plain data
      async eval(fn, ...args) {
        const expression = typeof fn === 'string' ? fn : `(${fn})(${args.map(a => JSON.stringify(a ?? null)).join(',')})`;
        const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      async waitFor(fn, timeout = 120000, ...args) {
        const end = Date.now() + timeout;
        for (;;) { const v = await self.eval(fn, ...args); if (v) return v; if (Date.now() > end) throw new Error(`waited ${timeout / 1000} s for ${String(fn).slice(0, 80)}`); await sleep(40); }
      },
      async shot(format = 'png', quality) {
        const { data } = await s('Page.captureScreenshot', { format, ...(quality ? { quality } : {}), fromSurface: true, optimizeForSpeed: true });
        return Buffer.from(data, 'base64');
      },
      async pdf(opts = {}) { const { data } = await s('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, ...opts }); return Buffer.from(data, 'base64'); },
      async key(key) {
        const letter = /^[a-z]$/i.test(key), vk = KEYS[key] ?? (letter ? key.toUpperCase().charCodeAt(0) : undefined);
        const e = { key, code: key === '.' ? 'Period' : letter ? `Key${key.toUpperCase()}` : key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
        await s('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...e }); await s('Input.dispatchKeyEvent', { type: 'keyUp', ...e });
      },
      close: () => { listeners.delete(on); return send('Target.closeTarget', { targetId }); },
    };
    return self;
  }
  async function close() {
    await Promise.race([send('Browser.close').catch(() => {}), sleep(3000)]);
    try { ws.close(); } catch {}
    if (proc.exitCode === null) { await Promise.race([new Promise(r => proc.once('exit', r)), sleep(3000)]); if (proc.exitCode === null) proc.kill(); }
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
  }
  const targets = async () => (await send('Target.getTargets')).targetInfos.filter(t => t.type === 'page');
  return { page, close, targets };
}

// One film, loaded for the tools: fonts and pictures in, first frame drawn, the page sized to the film.
export async function openFilm(browser, base, id) {
  const p = await browser.page();
  await p.goto(`${base}/films/${id}/?tool`);
  for (let waited = 0, since = null; !(await p.eval(() => window.__ready === true)); waited += 50) {
    if (p.errors.length) since ??= waited;   // an error while loading usually means it will never be ready
    if (waited > 120000 || (since !== null && waited - since > 3000)) throw new Error(`${id} did not come up${p.errors.length ? `: ${[...new Set(p.errors)].join(' | ')}` : ' within two minutes'}`);
    await sleep(50);
  }
  const meta = await p.eval(() => window.__film.meta);
  await p.size(meta.W, meta.H);
  await p.eval(() => window.__film.frame(0));
  return { p, meta };
}

// A sheet of pictures (files under out/<id>/stills) with a caption each, as one JPG.
export async function sheet(browser, base, id, items, file, { cols = 4, cw = 480, ratio = 1.25 } = {}) {
  const q = await browser.page(), ch = Math.round(cw * ratio), lab = 30, rows = Math.ceil(items.length / cols);
  const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${cw}px);font:600 16px/${lab}px system-ui,sans-serif;color:#fff}
figure{margin:0}img{display:block;width:${cw}px;height:${ch}px}figcaption{height:${lab}px;padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style>
${items.map(i => `<figure><img src="${esc(i.src)}"><figcaption>${esc(i.label)}</figcaption></figure>`).join('')}`;
  const dir = await outDir(id, 'stills');
  await writeFile(join(dir, 'sheet.html'), html);
  await q.size(cw * cols, rows * (ch + lab));
  await q.goto(`${base}/out/${id}/stills/sheet.html`);
  await q.waitFor(() => [...document.images].every(i => i.complete));
  await writeFile(file, await q.shot('jpeg', 85));
  await q.close();
}
