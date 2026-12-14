// Time helpers, and entrances written in the markup. Everything here is a function of a time, never a timer:
// that is what lets a beat play forwards, backwards, live or into a film and land on the same picture.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ramp = (t, t0, d) => (d > 0 ? clamp((t - t0) / d) : t >= t0 ? 1 : 0);
export const out3 = k => 1 - (1 - k) ** 3;
export const out2 = k => 1 - (1 - k) ** 2;
export const in2 = k => k * k;
export const inOut = k => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
// Drift for a picture at rest, from idle seconds s. coast: seconds of travel that start at full speed and come to a
// stop, never passing tau (a push that carries on from the beat and settles). sway: -1..1, for something that breathes.
export const coast = (s, tau) => tau * (1 - Math.exp(-s / tau));
export const sway = (s, period) => Math.sin(2 * Math.PI * s / period);

// Entrances: data-a="type:delay:duration" on an element inside a scene (<section class="sc" id="sc-NAME">).
//   data-step="2"   the press it belongs to within its scene (default 1); delay counts from that press
//   data-until="3"  it is gone from the moment press 3 begins
// rise: a line comes up from behind its own edge · fade · draw / drawy: a rule or bar grows from its left / top ·
// pop: scales up · block: a line arrives late from behind a block of the accent colour · count: a number counts up
// to data-to (data-fix decimals, data-suffix)
// A deck can add its own (the subject's way of moving): own = { name: { dur, setup?(a), apply(a, s) } }, where a.el is
// the element, s the seconds since its entrance began (zero or less before it) and setup may set a.dur. apply must
// leave the element exactly at rest once s reaches a.dur.
const DUR = { rise: 0.55, fade: 0.4, draw: 0.7, drawy: 0.4, pop: 0.3, block: 0.9, count: 0.7 };

export function entrances(root = document, own = {}) {
  const all = new Map();
  for (const sc of root.querySelectorAll('.sc')) {
    const list = [];
    for (const el of sc.querySelectorAll('[data-a]')) {
      const [type, delay = 0, dur] = el.dataset.a.split(':');
      if (!(type in DUR) && !own[type]) throw new Error(`unknown entrance "${type}" in #${sc.id}`);
      const a = { el, type, step: Number(el.dataset.step ?? 1) - 1, delay: Number(delay), dur: dur === undefined ? DUR[type] ?? own[type].dur ?? 0.5 : Number(dur),
        until: el.dataset.until ? Number(el.dataset.until) - 1 : null, at: 0, off: Infinity };
      if (own[type]) { a.own = own[type]; a.own.setup?.(a); }
      if (type === 'rise') { el.innerHTML = `<span class="mask"><span class="mv">${el.innerHTML}</span></span>`; a.mv = el.querySelector('.mv'); el.style.display = 'block'; }
      if (type === 'block') { el.innerHTML = `<span class="blkw"><span class="t">${el.innerHTML}</span><i class="blk"></i></span>`; a.t = el.querySelector('.t'); a.blk = el.querySelector('.blk'); el.style.display = 'block'; a.dur = DUR.block; }
      if (type === 'count') { a.to = Number(el.dataset.to); a.fix = Number(el.dataset.fix ?? 0); a.suffix = el.dataset.suffix ?? ''; }
      list.push(a);
    }
    all.set(sc.id.replace(/^sc-/, ''), { el: sc, list });
  }
  let shown;
  return {
    el: id => all.get(id)?.el,
    // how long each press of a scene needs for its entrances to finish
    ends(id) { const out = []; for (const a of all.get(id)?.list ?? []) out[a.step] = Math.max(out[a.step] ?? 0, a.delay + a.dur); return [...out].map(x => x ?? 0); },
    bind(id, starts) {
      for (const a of all.get(id)?.list ?? []) {
        if (starts[a.step] === undefined) throw new Error(`#sc-${id}: data-step="${a.step + 1}" is past the scene's last press`);
        a.at = starts[a.step] + a.delay; a.off = a.until === null ? Infinity : starts[a.until] ?? Infinity;
      }
    },
    show(id) { if (shown === id) return; for (const [k, v] of all) v.el.style.display = k === id ? 'block' : 'none'; shown = id; },
    apply(id, t) {   // t: seconds since the scene began
      for (const a of all.get(id)?.list ?? []) {
        const { el } = a;
        if (a.own) a.own.apply(a, t - a.at);
        else if (a.type === 'rise') a.mv.style.transform = `translateY(${(1 - out3(ramp(t, a.at, a.dur))) * 112}%)`;
        else if (a.type === 'fade') el.style.opacity = ramp(t, a.at, a.dur);
        else if (a.type === 'draw') el.style.transform = `scaleX(${out3(ramp(t, a.at, a.dur))})`;
        else if (a.type === 'drawy') el.style.transform = `scaleY(${out3(ramp(t, a.at, a.dur))})`;
        else if (a.type === 'pop') el.style.transform = `scale(${out3(ramp(t, a.at, a.dur))})`;
        else if (a.type === 'block') {
          const k1 = inOut(ramp(t, a.at, 0.4)), k2 = inOut(ramp(t, a.at + 0.4, 0.5));
          a.t.style.opacity = t >= a.at + 0.4 ? 1 : 0;
          a.blk.style.transformOrigin = k2 > 0 ? '100% 50%' : '0 50%';
          a.blk.style.transform = `scaleX(${k2 > 0 ? 1 - k2 : k1})`;
        } else if (a.type === 'count') { el.textContent = (a.to * out2(ramp(t, a.at, a.dur))).toFixed(a.fix) + a.suffix; el.style.opacity = ramp(t, a.at, 0.12); }
        if (a.until !== null) {
          if (t > a.off + 1e-9) el.style.opacity = 0;   // still there in the rest pose before that press
          else if (!a.own && a.type !== 'fade' && a.type !== 'count') el.style.opacity = 1;
        }
      }
    },
  };
}
