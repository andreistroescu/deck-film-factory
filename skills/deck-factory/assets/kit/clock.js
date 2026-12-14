// The clock. Deck time is a pure function of what was pressed and when, so a live run, a recorded take and the
// automatic film are one thing read three ways: a list of presses, evaluated at a wall time.
//   stops    [{ t, g, hold? }]   rest poses in deck seconds, ascending; g names the scene a stop belongs to
//   presses  'next' | 'back' | 'goto' (with a stop index) | 'blank', each at a wall time w in seconds
// What a clicker can rely on: a press never skips a rest pose; next while a beat plays finishes it fast;
// back returns to the rest pose behind, fast.
export const FAST = 0.3;   // the longest a hurried finish or a step back takes, seconds
const EPS = 1e-6;

export function createClock(stops, start = 0) {
  const T = i => stops[i].t;
  let from = T(start), to = from, w0 = 0, dur = 0, target = start;   // the move in progress, or the last one made
  // the rest: which scene holds it, the seconds already rested there, and when this rest began (null while moving)
  let g = stops[start].g, acc = 0, since = 0;
  let blank = false, last = 0;

  const moving = w => w < w0 + dur;
  const pos = w => (moving(w) ? from + (to - from) * (w - w0) / dur : to);
  function settle(w) {   // the move has arrived: the rest begins, and it belongs to the scene arrived at
    if (since !== null || moving(w)) return;
    if (stops[target].g !== g) { g = stops[target].g; acc = 0; }
    since = w0 + dur;
  }
  function move(w, j, d) {
    const t = pos(w);
    if (since !== null) { acc += w - since; since = null; }
    from = t; to = T(j); w0 = w; dur = Math.max(d, 0); target = j;
    settle(w);
  }
  function press(k, w, i) {
    w = last = Math.max(w, last);
    settle(w);
    const t = pos(w), mv = moving(w), fwd = to > from;
    if (k === 'next') {
      if (mv && fwd) return move(w, target, Math.min(w0 + dur - w, FAST));
      const j = stops.findIndex(s => s.t > t + EPS);
      if (j >= 0) move(w, j, T(j) - t);
    } else if (k === 'back') {
      let j = -1;
      if (mv && !fwd) j = target - 1;
      else for (let n = 0; n < stops.length && T(n) < t - EPS; n++) j = n;
      if (j >= 0) move(w, j, Math.min(t - T(j), FAST));
    } else if (k === 'goto') {
      const j = Math.min(stops.length - 1, Math.max(0, i | 0));
      from = to = T(j); w0 = w; dur = 0; target = j; g = stops[j].g; acc = 0; since = w;
    } else if (k === 'blank') blank = !blank;
  }
  function read(w) {
    const mv = moving(w), t = pos(w);
    let rg = g, rs = acc;
    if (!mv) {
      if (since !== null) rs = acc + (w - since);
      else if (stops[target].g !== g) { rg = stops[target].g; rs = w - (w0 + dur); }
      else rs = acc + (w - (w0 + dur));
    }
    rs = Math.max(rs, 0);
    // idle(scene): seconds this scene has been at rest during this visit; it stands still while a beat plays and is
    // zero for every other scene, so a drift built on it never jumps
    return { t, moving: mv, target, dir: mv ? Math.sign(to - from) : 0, rest: { g: rg, s: rs }, blank, idle: x => (x === rg ? rs : 0) };
  }
  return { press, read };
}

// A list of presses as a function of wall time. Ask for times in ascending order.
export function run(stops, events = [], start = 0) {
  const c = createClock(stops, start);
  let n = 0;
  return w => {
    while (n < events.length && events[n].w <= w) { const e = events[n++]; c.press(e.k, e.w, e.i); }
    return c.read(w);
  };
}

// The presses of the automatic film: rest at every pose for its hold, then go on.
export function auto(stops, start = 0, hold = 2) {
  const events = [];
  let w = 0;
  for (let i = start; i < stops.length - 1; i++) {
    w += stops[i].hold ?? hold;
    events.push({ w, k: 'next' });
    w += stops[i + 1].t - stops[i].t;
  }
  return { events, start, duration: w + (stops[stops.length - 1].hold ?? hold) };
}

// A pose held still, for stills and for the check.
export const rest = (stops, i, s = 0) => ({ t: stops[i].t, moving: false, target: i, dir: 0, rest: { g: stops[i].g, s }, blank: false, idle: x => (x === stops[i].g ? s : 0) });
