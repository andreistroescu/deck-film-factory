// The clock's promises, checked without a browser: node --test clock.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock, run, auto, FAST } from '../assets/kit/clock.js';

const stops = [{ t: 0, g: 'a' }, { t: 2, g: 'a' }, { t: 5, g: 'b' }, { t: 6, g: 'c' }];
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} is not ${y}`);

test('next plays a beat in real time and rests at the pose', () => {
  const c = createClock(stops);
  c.press('next', 10);
  near(c.read(11).t, 1); assert.equal(c.read(11).moving, true);
  near(c.read(12.5).t, 2); assert.equal(c.read(12.5).moving, false); assert.equal(c.read(12.5).target, 1);
});
test('a burst of presses never skips a rest pose', () => {
  const c = createClock(stops);
  for (const w of [1, 1.05, 1.1, 1.15]) c.press('next', w);
  const s = c.read(4); near(s.t, 2); assert.equal(s.target, 1);
});
test('next during a beat finishes it fast', () => {
  const c = createClock(stops);
  c.press('next', 0); c.press('next', 0.5);
  near(c.read(0.5 + FAST).t, 2); assert.equal(c.read(0.5 + FAST + 0.01).moving, false);
});
test('back during a beat returns to the pose it left; back at rest goes one pose back; twice goes two', () => {
  const c = createClock(stops);
  c.press('next', 0); c.press('back', 1); near(c.read(1 + FAST).t, 0);
  c.press('next', 5); c.press('next', 10); near(c.read(20).t, 5);
  c.press('back', 20); near(c.read(20 + FAST).t, 2);
  c.press('next', 30); c.press('back', 40); c.press('back', 40.1); near(c.read(41).t, 0);
});
test('nothing happens past either end', () => {
  const c = createClock(stops, 3);
  c.press('next', 1); near(c.read(2).t, 6);
  const d = createClock(stops); d.press('back', 1); near(d.read(2).t, 0);
});
test('idle adds up inside a scene, stands still while a beat plays, and starts again in the next scene', () => {
  const c = createClock(stops);
  near(c.read(3).idle('a'), 3);
  c.press('next', 3); near(c.read(4).idle('a'), 3);              // the beat plays for 2 s: idle holds
  near(c.read(6).idle('a'), 4);                                  // at rest again in the same scene since 5
  c.press('next', 6); near(c.read(8).idle('a'), 4); near(c.read(8).idle('b'), 0);   // leaving: a keeps its value, b has none yet
  near(c.read(10).idle('b'), 1); near(c.read(10).idle('a'), 0);  // arrived in b at 9
});
test('a recorded run and the automatic film read the same clock', () => {
  const at = run(stops, [{ w: 1, k: 'next' }, { w: 4, k: 'next' }, { w: 4.2, k: 'blank' }]);
  near(at(2).t, 1); near(at(5).t, 3); assert.equal(at(5).blank, true);
  const film = auto(stops, 0, 1);
  near(film.duration, 4 * 1 + 6); assert.equal(film.events.length, 3);
  const f = run(stops, film.events); near(f(film.duration).t, 6);
});
