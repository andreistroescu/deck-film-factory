// Builds a deck from its scenes. A scene is a <section class="sc" id="sc-NAME"> and a line in the list below; each
// press inside it is a step. Step lengths come from the entrances in the markup, or from `steps` when something drawn
// in code (a camera move, a recording) needs longer. The rest pose after each step is a stop.
//   scenes: [{ id, steps?: [min seconds…], exit?: 'cut' | 'fade' | 'wipe', out?, label?, notes?: [per step], hold?: seconds or [per step], curtain? }]
//   draw({ state, sc, lt, t, total, idle, exact, scene })   optional: everything the markup cannot do. With `exact`
//        it may return a promise (stills and film wait for it); live it must not wait for anything.
//   prepare(i)   optional: called on arriving at stop i, to warm what the next beat needs
//   live         true, or a Set of scene ids that keep moving at rest (they are redrawn every frame while held)
//   fx           the deck's own entrance types, used in data-a like the built-in ones (see motion.js)
import { entrances, ramp, in2, out2 } from './motion.js';

const EXIT = { cut: 0, fade: 0.2, wipe: 0.24 };
const WIPE_OUT = 0.38;   // the block leaves in this long, into the next scene

export function buildDeck({ id, title = id, W = 1920, H = 1080, FPS = 30, scenes, draw, prepare, live, fx, start = 0, hold = 2, root = document }) {
  const ent = entrances(root, fx);
  const up = x => Math.ceil(x * FPS - 1e-6) / FPS;   // stops fall on film frames
  const stops = [{ t: 0, g: scenes[0].id, step: -1, label: 'Curtain', notes: scenes[0].curtain ?? '', hold: scenes[0].curtainHold ?? 1 }];
  let from = 0;
  scenes.forEach((sc, n) => {
    const need = ent.ends(sc.id), min = sc.steps ?? [], count = Math.max(need.length, min.length);
    if (!count) throw new Error(`scene "${sc.id}" has no steps: give it entrances (data-a) or steps: [seconds]`);
    sc.exit ??= 'cut';
    if (!(sc.exit in EXIT)) throw new Error(`scene "${sc.id}": exit is cut, fade or wipe`);
    sc.out = n < scenes.length - 1 ? sc.out ?? EXIT[sc.exit] : 0;
    sc.from = from; sc.starts = []; sc.stops = []; sc.el = ent.el(sc.id);
    let lt = 0;
    for (let k = 0; k < count; k++) {
      const len = up(Math.max(need[k] ?? 0, min[k] ?? 0));
      if (!(len > 0)) throw new Error(`scene "${sc.id}", step ${k + 1}: nothing happens in it`);
      sc.starts.push(lt); lt = up(lt + len); sc.stops.push(lt);
      stops.push({ t: up(from + lt), g: sc.id, step: k, label: (sc.label ?? sc.id) + (count > 1 ? ` · ${k + 1}/${count}` : ''),
        notes: sc.notes?.[k] ?? '', hold: (Array.isArray(sc.hold) ? sc.hold[k] : sc.hold) ?? hold });
    }
    sc.len = up(lt + sc.out); from = up(from + sc.len);
    ent.bind(sc.id, sc.starts);
  });
  const total = from, byId = new Map(scenes.map(s => [s.id, s]));
  const wipes = scenes.flatMap((s, i) => (i && scenes[i - 1].exit === 'wipe' ? [{ at: s.from, in: scenes[i - 1].out }] : []));
  let wipeEl = null;
  if (wipes.length) { wipeEl = document.createElement('div'); wipeEl.id = 'kit-wipe'; (root.getElementById?.('stage') ?? document.body).append(wipeEl); }

  function render(state, opts = {}) {
    const t = Math.min(Math.max(state.t, 0), total);
    // a scene owns its last instant: the rest pose before a cut is still the outgoing scene
    const sc = scenes.find(s => t <= s.from + s.len + 1e-9) ?? scenes[scenes.length - 1], lt = t - sc.from;
    ent.show(sc.id); ent.apply(sc.id, lt);
    if (sc.el) sc.el.style.opacity = sc.exit === 'fade' ? 1 - ramp(lt, sc.stops[sc.stops.length - 1], sc.out) : 1;
    if (wipeEl) {   // in from the left over the old scene, out to the right over the new one
      let k = 0, origin = '0 50%';
      for (const b of wipes) {
        if (t >= b.at - b.in && t <= b.at) k = in2(ramp(t, b.at - b.in, b.in));
        else if (t > b.at && t < b.at + WIPE_OUT) { k = 1 - out2(ramp(t, b.at + 0.04, WIPE_OUT - 0.04)); origin = '100% 50%'; }
      }
      wipeEl.style.transformOrigin = origin; wipeEl.style.transform = `scaleX(${k})`;
    }
    return draw?.({ state, sc, lt, t, total, idle: state.idle, exact: !!opts.exact, scene: x => byId.get(x) });
  }
  return { id, title, W, H, FPS, scenes, stops, total, start, live, render, prepare, scene: x => byId.get(x) };
}
