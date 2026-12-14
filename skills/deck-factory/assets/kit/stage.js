// The stage runs a deck. Live: the clicker's keys become presses, the clock turns presses into a time, the deck
// draws that time. For the tools (?tool): no keys and no loop, only window.__deck to ask for a pose or a film frame.
import { createClock, run, auto, rest } from './clock.js';
import { keyOf } from './keys.js';

export const TOOL = new URLSearchParams(location.search).has('tool');

export async function mount(deck) {
  const { W, H, FPS, stops } = deck;
  const stage = document.getElementById('stage');
  stage.style.width = `${W}px`; stage.style.height = `${H}px`;
  const fit = () => { stage.style.transform = `translate(-50%,-50%) scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  fit(); addEventListener('resize', fit);
  const add = id => { const el = document.createElement('div'); el.id = id; document.body.append(el); return el; };
  const blankEl = add('kit-blank'), noteEl = add('kit-note');
  const paint = (state, opts) => { blankEl.style.display = state.blank ? 'block' : 'none'; return deck.render(state, opts); };

  let film = null, last = null;
  const alive = s => !s.moving && (deck.live === true || deck.live?.has?.(s.rest.g));
  const api = window.__deck = {
    meta: { id: deck.id, title: deck.title, W, H, FPS, start: deck.start, stops: stops.map(({ t, g, step, label, notes, hold }) => ({ t, g, step, label, notes, hold })) },
    pose: (i, s = 0) => paint(rest(stops, i, s), { exact: true }),
    // a film is a list of presses: a recorded take, or the automatic one that rests at every pose for its hold
    film(take) { const f = take ?? auto(stops, deck.start); film = run(stops, f.events, f.start ?? deck.start); last = null; return { duration: f.duration, frames: Math.round(f.duration * FPS) }; },
    frame: n => paint(film(n / FPS), { exact: true }),
    // the same for a whole film in order, but a frame that would repeat the one before it is not drawn: it says 'same'.
    // The rule is the live loop's own, so a film leaves out exactly what an audience would not see redrawn.
    step(n, reuse = true) {
      const s = film(n / FPS), same = reuse && last && s.t === last.t && s.blank === last.blank && !alive(s);
      last = s; return same ? 'same' : paint(s, { exact: true });
    },
  };
  if (TOOL) { await api.pose(deck.start); window.__ready = true; return api; }

  // ---- live ---------------------------------------------------------------------------------------------------
  const origin = performance.now(), wall = () => (performance.now() - origin) / 1000;
  const fromHash = () => { const n = parseInt(location.hash.slice(1), 10); return Number.isInteger(n) && n >= 0 && n < stops.length ? n : null; };
  const clock = createClock(stops, fromHash() ?? deck.start);
  // The presenter window is reached two ways: a channel shared by every window of this address, and, for a deck opened
  // straight from a folder (where windows share nothing), a direct line to the window this one opened.
  const paths = window.__deckPaths ?? { presenter: '/kit/presenter.html', stills: `/out/${deck.id}/stills/` };
  let ch = null, pw = null;
  try { ch = new BroadcastChannel(`deck-factory:${deck.id}`); } catch {}
  const say = m => { try { ch?.postMessage(m); } catch {} try { if (pw && !pw.closed) pw.postMessage({ ...m, deck: deck.id }, '*'); } catch {} };
  let take = null, prev = null, drawn = null, lastFrame = 0, noteTimer = 0;
  const stats = new Map();   // per beat (the stop it heads for): gaps between frames and time spent drawing, ms

  const note = (text, cls = '', ms = 2500) => {
    noteEl.textContent = text; noteEl.className = cls; noteEl.style.display = text ? 'block' : 'none';
    clearTimeout(noteTimer); if (text && ms) noteTimer = setTimeout(() => note(''), ms);
  };
  const tell = () => { const s = clock.read(wall()); say({ type: 'state', target: s.target, moving: s.moving, blank: s.blank, taking: !!take }); };
  function arrived(i) {
    if (fromHash() !== i) try { history.replaceState(null, '', `#${i}`); } catch {}   // a reload comes back to this pose
    deck.prepare?.(i); tell();
  }
  function press(k, i) {
    const w = wall();
    clock.press(k, w, i);
    if (take && w >= take.w0) take.events.push({ w: +(w - take.w0).toFixed(4), k, ...(k === 'goto' ? { i } : {}) });
    if (k === 'goto') arrived(clock.read(w).target);
    tell();
  }

  function tick() {
    const now = performance.now(), s = clock.read(wall());
    if (prev?.moving && !s.moving) arrived(s.target);
    if (!drawn || s.t !== drawn.t || s.blank !== drawn.blank || alive(s)) {
      paint(s);
      if (s.moving && prev?.moving && prev.target === s.target) {
        let b = stats.get(s.target); if (!b) stats.set(s.target, b = { gaps: [], draws: [] });
        b.gaps.push(now - lastFrame); b.draws.push(performance.now() - now);
      }
      drawn = s;
    }
    prev = s; lastFrame = now;
  }
  // the screen's own rhythm, with a slow timer behind it for a window the browser has stopped painting
  let lastRaf = 0;
  const loop = () => { lastRaf = performance.now(); tick(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  setInterval(() => { if (performance.now() - lastRaf > 250) tick(); }, 100);

  async function show() {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.().catch(() => {});
    navigator.wakeLock?.request('screen').catch(() => {});   // a long pause for talking must not put the screen to sleep
  }
  const post = (file, body) => fetch(`/__take/${deck.id}/${take.id}/${file}`, { method: 'POST', body });
  async function toggleTake() {
    if (take?.busy) return;
    if (!take) {   // a take starts from the rest pose on screen, drift at zero, and records the presses and the voice
      const s = clock.read(wall()); if (s.moving) return note('Wait for the beat to finish, then press R');
      const d = new Date(), two = n => String(n).padStart(2, '0');
      take = { id: `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`, start: s.target, events: [], chunks: [], w0: Infinity, busy: true };
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        take.rec = new MediaRecorder(stream); take.stream = stream;
        take.rec.ondataavailable = e => e.data.size && take.chunks.push(e.data);
        await new Promise(r => { take.rec.onstart = r; take.rec.start(); });
      } catch { take.rec = null; }
      clock.press('goto', wall(), take.start); take.w0 = wall(); take.busy = false;
      note(take.rec ? 'Recording presses and voice. R to stop.' : 'Recording presses (no microphone). R to stop.', 'rec', 0); tell();
    } else {
      take.busy = true;
      const body = { deck: deck.id, id: take.id, fps: FPS, start: take.start, stops: stops.map(s => s.t), events: take.events, duration: +(wall() - take.w0).toFixed(3), voice: take.rec ? 'voice.webm' : null };
      try {
        if (take.rec) { await new Promise(r => { take.rec.onstop = r; take.rec.stop(); }); take.stream.getTracks().forEach(t => t.stop()); await post('voice.webm', new Blob(take.chunks, { type: 'audio/webm' })); }
        const r = await post('take.json', JSON.stringify(body, null, 1));
        note(r.ok ? `Take ${take.id} saved` : 'Take not saved: run the deck from the kit server', '', 5000);
      } catch { note('Take not saved: run the deck from the kit server', '', 5000); }
      take = null; tell();
    }
  }
  function act(k) {
    if (k === 'next' || k === 'back' || k === 'blank') press(k);
    else if (k === 'first') press('goto', 0);
    else if (k === 'last') press('goto', stops.length - 1);
    else if (k === 'show') show();
    else if (k === 'presenter') pw = window.open(`${paths.presenter}?deck=${encodeURIComponent(deck.id)}&stills=${encodeURIComponent(paths.stills)}`, 'deck-presenter', 'width=980,height=720') ?? pw;
    else if (k === 'take') toggleTake();
  }
  addEventListener('keydown', e => {
    const k = keyOf(e); if (!k) return;
    e.preventDefault();
    if (!e.repeat) act(k);   // a held button is one press
  });
  addEventListener('hashchange', () => { const i = fromHash(); if (i !== null && i !== clock.read(wall()).target) press('goto', i); });
  const hear = m => {
    if (m.type === 'hello') { say({ type: 'meta', meta: api.meta }); tell(); }
    else if (m.type === 'key') act(m.k);
  };
  if (ch) ch.onmessage = e => hear(e.data);
  addEventListener('message', e => {   // the direct line; a presenter window that outlived a reload of this one is taken back
    if (e.data?.deck !== deck.id || !e.source || (location.protocol !== 'file:' && e.origin !== location.origin)) return;
    pw = e.source; hear(e.data);
  });

  Object.assign(api, {
    act,
    state: () => { const s = clock.read(wall()); return { t: s.t, target: s.target, moving: s.moving, blank: s.blank, idle: s.rest.s }; },
    stats: () => Object.fromEntries([...stats].map(([k, v]) => [k, v])),
  });
  tick(); arrived(clock.read(wall()).target);
  window.__ready = true;
  return api;
}
