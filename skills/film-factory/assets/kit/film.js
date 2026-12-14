// Film factory runtime. A film is one web page whose picture is a function of one number: the time t, in seconds.
// The page never animates by itself (no CSS transitions, no timers); this file turns a frame number into t, shows
// the scene that t falls in, and moves everything marked in the markup. So any frame can be drawn on its own, in any
// order, and the tools can photograph it, check it and render it to an MP4 that comes out the same every time.
//
//   import { film } from '/kit/film.js';
//   film({ title, width, height, fps, margin, fonts, scenes: [{ id, dur, cut, draw, rest }], frame });
//
// Markup: <section data-scene="id"> per scene, entrances as data-fx attributes (see references/authoring.md).

// ---- easing --------------------------------------------------------------------------------------------------------
export const clamp = x => Math.min(1, Math.max(0, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const expo = x => (x >= 1 ? 1 : x <= 0 ? 0 : 1 - 2 ** (-10 * x));                       // fast start, long settle
export const inout = x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);                   // for camera moves and cuts
export const ease_in = x => x ** 3;                                                             // for things that leave
export const spring = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(11 * x));     // lands, overshoots about 15%, settles
export const soft = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(7.5 * x));      // the same with half the overshoot
// a seeded random source: the same numbers on every run, so a frame is always the same frame
export function random(seed = 1) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// seconds for a count of beats, to put scene lengths on a music grid: const b = beats(80); dur: b(6)
export const beats = bpm => n => Math.round(n * 60 / bpm * 1000) / 1000;

// ---- small tools for a film's own drawing ----------------------------------------------------------------------------
// Opacity, place, size and turn in one call. It writes the separate CSS properties `translate`, `scale` and `rotate`,
// so an element's own `transform` (a skew, a centring translate) is left alone.
export function put(el, { o, x = 0, y = 0, s = 1, r } = {}) {
  if (o !== undefined) el.style.opacity = o;
  el.style.translate = `${x}px ${y}px`; el.style.scale = s;
  if (r !== undefined) el.style.rotate = `${r}deg`;
}
// Size type so its widest line is `target` pixels wide: the "headline fills the measure" rule. Lines are elements
// matching `line` inside `el` (default: el itself); they must not wrap (white-space: nowrap; width: max-content).
export function fit(el, target, { max = 420, min = 16, line = null } = {}) {
  const lines = line ? [...el.querySelectorAll(line)] : [el], widest = () => Math.max(...lines.map(l => l.getBoundingClientRect().width));
  let lo = min, hi = max;
  for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; el.style.fontSize = `${mid}px`; if (widest() > target) hi = mid; else lo = mid; }
  el.style.fontSize = `${Math.floor(lo)}px`; return Math.floor(lo);
}
// Wrap every word of an element in <span class="w"> (spaces stay as text), for entrances that go word by word.
export function words(el) {
  const walk = node => { for (const c of [...node.childNodes]) {
    if (c.nodeType !== 3) { if (!c.classList?.contains('w')) walk(c); continue; }
    const frag = document.createDocumentFragment();
    for (const part of c.textContent.split(/(\s+)/)) { if (!part) continue; if (/^\s+$/.test(part)) frag.append(' '); else { const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.append(s); } }
    c.replaceWith(frag); } };
  if (!el.querySelector('.w')) walk(el);
  return [...el.querySelectorAll('.w')];
}

// ---- entrances: what data-fx means -----------------------------------------------------------------------------------
// Each takes the element, the seconds since its `data-at`, and its options; `len` is how long it takes to settle.
const num = (el, name, d) => (el.dataset[name] === undefined ? d : Number(el.dataset[name]));
const sideOf = (el, i) => (el.dataset.side === 'right' ? 1 : el.dataset.side === 'left' ? -1 : i % 2 ? 1 : -1);
const FX = {
  fade: { len: 0.4, run(el, s) { put(el, { o: clamp(s / 0.4) }); } },
  rise: { len: 0.6, run(el, s) { put(el, { o: clamp(s / 0.25), y: (1 - expo(clamp(s / 0.6))) * num(el, 'd', 36) }); } },
  pop: { len: 0.45, run(el, s) { put(el, { o: clamp(s / 0.12), s: s <= 0 ? 0.5 : lerp(0.5, 1, spring(clamp(s / 0.45))) }); } },
  // a line of type arriving from the side with a lean that straightens (data-side: left, right; default alternates)
  slam: { len: 0.5, run(el, s, i) { const side = sideOf(el, i), p = expo(clamp(s / 0.5)); put(el, { o: s > 0 ? 1 : 0, x: side * (1 - p) * num(el, 'd', 1250) }); el.style.transform = `skewX(${side * (1 - p) * -16}deg)`; } },
  // a plate or card thrown in from the side: it turns as it lands and settles at data-r degrees
  throw: { len: 0.7, run(el, s, i) { const side = sideOf(el, i), p = soft(clamp(s / 0.7)); put(el, { o: clamp(s / 0.1), x: side * (1 - p) * num(el, 'd', 450), y: (1 - p) * 30, r: num(el, 'r', 0) + side * (1 - p) * 7 }); } },
  // a plate dropping into a corner stack, with more swing
  drop: { len: 0.6, run(el, s) { const p = spring(clamp(s / 0.6)); put(el, { o: clamp(s / 0.06), x: (1 - p) * num(el, 'd', 520), y: (1 - p) * -60, r: num(el, 'r', 0) + (1 - p) * 16 }); } },
  // word by word, each rising into place
  words: { prep: words, len: el => 0.55 + Math.min(0.07, 0.9 / Math.max(1, el.querySelectorAll('.w').length)) * el.querySelectorAll('.w').length,
    run(el, s) { const ws = [...el.querySelectorAll('.w')], step = num(el, 'gap', Math.min(0.07, 0.9 / ws.length)); ws.forEach((w, k) => { const q = s - k * step; w.style.opacity = clamp(q / 0.18); w.style.translate = `0 ${(1 - expo(clamp(q / 0.55))) * 0.38}em`; }); } },
  // word by word, each arriving large and snapping to size
  punch: { prep: words, len: el => 0.5 + num(el, 'gap', 0.16) * el.querySelectorAll('.w').length,
    run(el, s) { const ws = [...el.querySelectorAll('.w')], step = num(el, 'gap', 0.16); ws.forEach((w, k) => { const q = s - k * step; w.style.opacity = clamp(q / 0.08); w.style.scale = lerp(1.7, 1, spring(clamp(q / 0.5))); }); } },
  // a sentence read through a moving window: words fade in at reading pace and nothing moves. data-hold="4" lets at
  // most four words show (the earliest fade as later ones arrive); data-last="1" leaves only the last word once it is said
  window: { prep: words, len: el => 0.35 + num(el, 'gap', 0.3) * (el.querySelectorAll('.w').length - 1) + (el.dataset.last ? 0.9 : 0),
    run(el, s) { const ws = [...el.querySelectorAll('.w')], n = ws.length, gap = num(el, 'gap', 0.3), hold = num(el, 'hold', 0), last = num(el, 'last', 0), said = (n - 1) * gap + 0.35;
      el.style.opacity = s > 0 ? 1 : 0; el.style.translate = '0 0';
      ws.forEach((w, k) => { const q = s - k * gap; let o = clamp(q / 0.35); if (hold && k < n - hold) o *= 1 - clamp((q - hold * gap) / 0.35); if (last && k < n - last) o *= 1 - clamp((s - said - 0.5) / 0.4); w.style.opacity = o; }); } },
  // a number counting up to data-to over data-dur seconds (data-from, default 0; data-pad: digits to pad to)
  count: { len: el => num(el, 'dur', 0.9), run(el, s) { const v = Math.round(lerp(num(el, 'from', 0), num(el, 'to', 0), expo(clamp(s / num(el, 'dur', 0.9))))); el.textContent = String(v).padStart(num(el, 'pad', 0), '0'); } },
};
const lenOf = (fx, el) => (typeof fx.len === 'function' ? fx.len(el) : fx.len);

// ---- the film --------------------------------------------------------------------------------------------------------
export async function film(def) {
  const W = def.width ?? 1080, H = def.height ?? 1350, FPS = def.fps ?? 30, margin = def.margin ?? 64;
  const q = new URLSearchParams(location.search), tool = q.has('tool');
  Object.assign(FX, def.fx ?? {});                                     // a film can add its own entrance types
  document.documentElement.style.setProperty('--W', `${W}px`); document.documentElement.style.setProperty('--H', `${H}px`);

  let t0 = 0;
  const scenes = def.scenes.map((s, i) => {
    const el = document.querySelector(`[data-scene="${s.id}"]`);
    if (!el) throw new Error(`no <section data-scene="${s.id}"> in the page`);
    const sc = { ...s, el, i, start: t0, end: t0 + s.dur, cut: typeof s.cut === 'string' ? { type: s.cut } : s.cut ?? { type: 'cut' } };
    t0 += s.dur; return sc;
  });
  const DURATION = Math.round(t0 * 1000) / 1000, FRAMES = Math.round(DURATION * FPS);
  for (const el of document.querySelectorAll('[data-scene]')) if (!scenes.some(s => s.el === el)) el.style.display = 'none';

  await document.fonts.ready;
  const missing = [];
  await Promise.all([...document.images].map(im => im.decode().catch(() => { missing.push(im.currentSrc || im.src); })));
  const fontsMissing = (def.fonts ?? []).filter(f => !document.fonts.check(f));
  if (def.setup) await def.setup({ W, H, FPS, margin, scenes });        // measure, fit type, build canvases: everything is laid out here

  // collect the entrances. Inside a scene their clock is the scene's; outside any scene it is the film's.
  const collect = (root, inScene) => {
    const list = [];
    const add = (el, name, at, i) => { const fx = FX[name]; if (!fx) throw new Error(`data-fx="${name}" is not an entrance (${Object.keys(FX).join(', ')})`); fx.prep?.(el); list.push({ el, fx, at, i, len: lenOf(fx, el) }); };
    for (const el of root.querySelectorAll('[data-fx]')) if (inScene || !el.closest('[data-scene]')) add(el, el.dataset.fx, num(el, 'at', 0), 0);
    for (const group of root.querySelectorAll('[data-each]')) if (inScene || !group.closest('[data-scene]')) [...group.children].forEach((el, i) => add(el, group.dataset.each, num(group, 'at', 0) + i * num(group, 'step', 0.08), i));
    return list;
  };
  for (const s of scenes) {
    s.fx = collect(s.el, true);
    s.outs = [...s.el.querySelectorAll('[data-out]')].map(el => ({ el, out: Number(el.dataset.out) }));
    s.settled = s.fx.reduce((m, f) => Math.max(m, f.at + f.len), 0);
    s.rest = Math.min(s.dur - 0.05, s.rest ?? Math.max(s.settled + 0.3, s.dur - 0.5));     // a moment when the scene is complete and nothing has left
  }
  const loose = collect(document, false);
  const during = [...document.querySelectorAll('[data-during]')].map(el => ({ el, ids: el.dataset.during.split(/\s+/) }));
  const wipe = document.createElement('div'); wipe.id = 'film-wipe'; document.body.append(wipe);

  const run = (list, lt) => { for (const f of list) f.fx.run(f.el, lt - f.at, f.i); };
  const CUT = { wipe: 0.34, push: 0.45, fade: 0.2, cut: 0 };
  function at(t) {
    t = Math.min(Math.max(t, 0), DURATION - 1e-6);
    const sc = scenes.find(s => t < s.end) ?? scenes.at(-1), next = scenes[sc.i + 1], half = c => CUT[c.type] ?? 0;
    // which scenes are on screen: this one, plus a neighbour while a push or a fade is under way
    const coming = next && (next.cut.type === 'push' || next.cut.type === 'fade') && next.start - t < half(next.cut) ? next : null;
    const going = sc.i && (sc.cut.type === 'push' || sc.cut.type === 'fade') && t - sc.start < half(sc.cut) ? scenes[sc.i - 1] : null;
    for (const s of scenes) { const on = s === sc || s === coming || s === going; s.el.style.display = on ? '' : 'none'; if (on) { s.el.style.translate = ''; s.el.style.opacity = ''; } }
    const pair = coming ? [sc, coming] : going ? [going, sc] : null;
    if (pair) { const c = pair[1].cut, p = inout(clamp((t - pair[1].start + half(c)) / (2 * half(c))));
      if (c.type === 'push') { const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[c.dir ?? 'up']; pair[0].el.style.translate = `${dx * p * W}px ${dy * p * H}px`; pair[1].el.style.translate = `${-dx * (1 - p) * W}px ${-dy * (1 - p) * H}px`; }
      else { pair[0].el.style.opacity = 1 - p; pair[1].el.style.opacity = p; } }
    for (const s of pair ?? [sc]) { const lt = t - s.start; run(s.fx, lt);
      for (const o of s.outs) { const p = clamp((lt - o.out) / 0.28); if (p > 0 || !o.el.dataset.fx) o.el.style.opacity = 1 - p; o.el.style.visibility = p >= 1 ? 'hidden' : 'visible'; if (p > 0) o.el.style.translate = `0 ${-28 * inout(p)}px`; }
      s.draw?.(lt, { t, W, H, scene: s, p: clamp(lt / s.dur) }); }
    run(loose, t);
    for (const d of during) d.el.style.display = d.ids.includes(sc.id) ? '' : 'none';
    // a wipe: one plate crosses the frame, and the scene changes while it covers everything
    const w = scenes.find(s => s.i && s.cut.type === 'wipe' && Math.abs(t - s.start) < CUT.wipe);
    if (w) { const p = (t - w.start + CUT.wipe) / (2 * CUT.wipe); wipe.style.display = 'block'; if (w.cut.color) wipe.style.background = w.cut.color; wipe.style.translate = `${(inout(p) * 2 - 1) * 1.12 * W * 1.6}px 0`; }
    else wipe.style.display = 'none';
    def.frame?.(t, { W, H, scene: sc, lt: t - sc.start });
    return sc;
  }

  // What the layout check looks at, on the frame now showing: is anything that arrived outside the margin, or on top of something else?
  function audit() {
    const problems = [], seen = [], vis = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false; } return true; };
    const say = el => `${el.dataset.fx ?? el.parentElement.dataset.each ?? 'keep'} "${(el.textContent || el.getAttribute('alt') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    for (const s of scenes) { if (s.el.style.display === 'none') continue;
      for (const el of s.el.querySelectorAll('[data-fx], [data-each] > *, [data-keep]')) { if (el.closest('[data-bleed]') || !vis(el)) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if (r.left < margin - 1 || r.right > W - margin + 1 || r.top < margin - 1 || r.bottom > H - margin + 1) problems.push({ scene: s.id, kind: 'outside', what: say(el), box: [r.left, r.top, r.right, r.bottom].map(Math.round) });
        if (!el.closest('[data-over]')) seen.push({ el, r, scene: s.id }); } }
    for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) { const a = seen[i], b = seen[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 3 && h > 3) problems.push({ scene: a.scene, kind: 'overlap', what: `${say(a.el)} and ${say(b.el)}`, by: [Math.round(w), Math.round(h)] }); }
    return problems;
  }

  const frame = n => at(n / FPS);
  window.renderFrame = frame;
  window.__film = { meta: { title: def.title ?? document.title, W, H, FPS, FRAMES, DURATION, margin, fontsMissing, missing,
    scenes: scenes.map(s => ({ id: s.id, start: s.start, end: s.end, rest: s.start + s.rest, cut: s.cut.type })) }, frame, at, audit };

  if (tool) at(0);
  else {                                                               // looking at it in a browser: ?t=12.5 for one moment, ?play to watch
    let now = Number(q.get('t') ?? q.get('play')) || 0, playing = q.has('play'), last = performance.now();
    const hud = document.createElement('div'); hud.id = 'film-hud'; document.body.append(hud);
    const show = () => { const sc = at(now); hud.textContent = `${now.toFixed(2)} s · ${sc.id}${playing ? '' : ' · paused'}`; };
    addEventListener('keydown', e => { if (e.key === ' ') playing = !playing; else if (e.key === 'ArrowRight') now = Math.min(DURATION, now + 1); else if (e.key === 'ArrowLeft') now = Math.max(0, now - 1); else if (e.key === 'Home') now = 0; else return; e.preventDefault(); last = performance.now(); show(); });
    (function loop(ts) { if (playing) { now = (now + (ts - last) / 1000) % DURATION; show(); } last = ts; requestAnimationFrame(loop); })(last);   // the only timer in the kit, and it only watches
    show();
    const fitWindow = () => { const k = Math.min(innerWidth / W, innerHeight / H, 1); document.body.style.zoom = k; }; fitWindow(); addEventListener('resize', fitWindow);
  }
  window.__ready = true;
  return window.__film;
}
