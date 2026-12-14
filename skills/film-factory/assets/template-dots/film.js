// __TITLE__: a film in the dots look. The words are in index.html; this file holds the running order and directs the
// one field of dots that acts them out. Read references/variant-dots.md in the skill before changing it.
import { film, ease_in, expo } from '/kit/film.js';
import { dotField, scatter, cloud, ring, heap, gather, poly } from '/kit/dots.js';

const W = 1920, H = 1080, cx = W / 2, cy = H / 2;
// scene lengths in seconds; `at` gives each scene's first second, so the dots can be timed against the words
const ORDER = [['busy', 5], ['heap', 4.5], ['focus', 5], ['yes', 5.5], ['simple', 4], ['sign', 4]];
const at = {}; ORDER.reduce((t, [id, dur]) => (at[id] = t, t + dur), 0);

const N = 120, field = dotField({ W, H, count: N, seed: 3, ground: 'light', light: '217,217,217', dark: '34,34,34' });
const BLUR = scatter(90, { x: cx, y: cy, w: W * 1.05, h: H * 0.8, r: [3, 16], a: [0.25, 0.8], z: [0.3, 1], d: 14, seed: 9 });
let ctx;

// busy: six dots draw outline over outline. The pile of lines is the busyness; they all go when the question ends.
field.to(at.busy + 0.2, ring(6, { x: cx, y: cy, R: 330, r: 5, turn: 0.4 }), { dur: 0.7, ease: expo })
  .trace(at.busy + 0.6, poly(4, { x: cx, y: cy, R: 300, turn: Math.PI / 4 }), { dur: 1.3, out: at.busy + 4.1 })
  .trace(at.busy + 1.3, poly(6, { x: cx, y: cy, R: 360, turn: 0 }), { dur: 1.4, out: at.busy + 4.1 })
  .trace(at.busy + 2.0, poly(8, { x: cx, y: cy, R: 330 }), { dur: 1.4, out: at.busy + 4.1 })
  .trace(at.busy + 2.6, poly(72, { x: cx, y: cy, R: 400 }), { dur: 1.5, out: at.busy + 4.1 })
// heap: more and bigger means excess. The dots stack up, then the heap tips and rolls off the frame.
  .to(at.heap + 0.1, heap(44, { x: cx, y: cy + 30, w: 520, r: [5, 40], seed: 5 }), { dur: 0.7, ease: expo, stagger: 0.022 })
  .to(at.heap + 2.6, (i, was) => ({ x: was.x + 420 + i * 6, y: H + 120 }), { dur: 0.9, ease: ease_in, stagger: i => (44 - Math.min(i, 44)) * 0.012 })
  .ground(at.heap + 3.4, 'dark', { type: 'sweep', dur: 0.7 })
// focus: everything drifts out of focus, then one dot comes forward, sharp, and carries the word.
  .to(at.heap + 4.1, BLUR.map(s => ({ ...s, a: 0 })), { dur: 0 })
  .to(at.heap + 4.1, BLUR, { dur: 0.9 })
  .to(at.focus + 2.6, (i, was) => (i ? { a: was.a * 0.45 } : { x: cx, y: cy, r: 78, a: 1, z: 0, d: 0 }), { dur: 0.6, ease: expo })
  .to(at.focus + 4.4, i => (i ? { a: 0 } : { r: 0 }), { dur: 0.45 })
// yes: the many ideas, at every depth, and each sends a line to the one that stays.
  .ground(at.yes, 'light')
  .to(at.yes + 0.1, [{ x: cx, y: cy + 230, r: 0, a: 0, z: 0, d: 0 }, ...cloud(N - 1, { x: cx, y: cy - 110, R: 330, r: [2, 12], a: [0.5, 1], z: [0, 0.7], d: 5, seed: 21 })], { dur: 0.7, ease: expo, stagger: 0.005 })
  .to(at.yes + 2.4, i => (i ? {} : { r: 9, a: 1 }), { dur: 0.3 })
  .rays(0, { at: at.yes + 2.4, dur: 0.9, out: at.yes + 4.0 })
  .to(at.yes + 3.6, i => (i ? { a: 0 } : {}), { dur: 0.6 })
// simple: the dot becomes a line, the line becomes a full disc. Each shape is made from the one before.
  .to(at.simple - 0.4, gather(N, { x: cx, y: cy, r: 9 }), { dur: 0.6 })
  .to(at.simple + 0.4, i => (i > 1 ? {} : { x: cx + (i ? 110 : -110), r: 0, a: 1 }), { dur: 0.5, ease: expo })
  .link(0, 1, { at: at.simple + 0.4, dur: 0.01, out: at.simple + 2.0 })
  .to(at.simple + 1.9, i => (i > 1 ? {} : { x: cx }), { dur: 0.4 })
  .to(at.simple + 2.3, i => (i ? {} : { r: 170 }), { dur: 0.5, ease: expo })
// sign: the disc opens until it is the ground (an iris), and the last line is plain type.
  .iris(at.sign - 0.6, 0, 'dark')
  .ripple(at.sign + 0.2, { x: cx, y: cy, R: 110, n: 2 });

await film({
  title: '__TITLE__',
  width: W, height: H, fps: 30,         // a screen. For a feed or a reel change W and H above; every place is worked out from them
  margin: 64,
  fonts: [],                            // e.g. ['400 44px "Brand Text"']: the render refuses to run in a fallback font
  scenes: ORDER.map(([id, dur]) => ({ id, dur })),      // hard cuts only: the field of dots is what carries one scene into the next
  setup() { const c = document.querySelector('#field'); c.width = W; c.height = H; ctx = c.getContext('2d'); },
  frame(t) { field.draw(ctx, t); },
});
