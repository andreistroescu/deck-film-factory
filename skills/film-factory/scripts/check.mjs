// The gates a film passes before it is rendered and handed over.
//   node check.mjs [film] [--budget 400]
// 1 it loads without errors, in its own fonts, with every picture   2 it asks for nothing from the internet
// 3 a frame is the same frame whatever was drawn before it          4 at every scene's rest nothing sits outside the
// margin (overlaps are listed as warnings)                           5 how long a frame takes to draw here
import { createHash } from 'node:crypto';
import { arg, filmId, launch, openFilm, serve } from './lib.mjs';

const id = filmId(), srv = await serve(), browser = await launch(), fails = [], warns = [];
const NL = '\n        ';
const ok = (pass, line, why) => { console.log(`${pass ? 'ok  ' : 'FAIL'}  ${line}${pass || !why ? '' : NL + why}`); if (!pass) fails.push(line); };
try {
  const { p, meta } = await openFilm(browser, srv.url, id);
  ok(!p.errors.length, 'loads without errors', [...new Set(p.errors)].join(' | '));
  ok(!meta.fontsMissing.length, 'its fonts are loaded', `not loaded: ${meta.fontsMissing.join(', ')} (font files belong in the film folder, with @font-face)`);
  ok(!meta.missing.length, 'every picture is there', meta.missing.join(', '));
  const outside = [...new Set(p.requests.filter(u => /^https?:/.test(u) && !u.startsWith(srv.url)))];
  ok(!outside.length, 'asks for nothing from the internet', outside.slice(0, 6).join(', '));

  // the same frame, reached three ways: in order, walking backwards, and after a jump to the end
  const hash = async n => { await p.eval(x => window.__film.frame(x), n); return createHash('sha1').update(await p.shot('png')).digest('hex'); };
  const probes = meta.scenes.flatMap(s => [Math.round((s.start + 0.4) * meta.FPS), Math.round(s.rest * meta.FPS)]).filter(n => n < meta.FRAMES);
  const first = [], drift = new Set();
  for (const n of probes) first.push(await hash(n));
  for (const [k, n] of [...probes.entries()].reverse()) if (await hash(n) !== first[k]) drift.add(n);
  for (const [k, n] of probes.entries()) { if (k % 2) continue; await hash(meta.FRAMES - 1); if (await hash(n) !== first[k]) drift.add(n); }
  ok(!drift.size, `a frame is always the same frame (${probes.length} frames, three orders)`,
    `differs at ${[...drift].sort((a, b) => a - b).map(n => `${(n / meta.FPS).toFixed(2)} s`).join(', ')}: something there moves by itself (a CSS transition or animation, a timer, Math.random, a video) or keeps state between frames`);

  const problems = [];
  for (const s of meta.scenes) { await p.eval(t => window.__film.at(t), s.rest); problems.push(...await p.eval(() => window.__film.audit())); }
  const out = problems.filter(x => x.kind === 'outside');
  ok(!out.length, `everything that arrives stays inside the ${meta.margin}px margin`, out.map(x => `${x.scene}: ${x.what} at ${x.box.join(', ')}`).join(NL));
  for (const x of problems.filter(x => x.kind === 'overlap')) warns.push(`${x.scene}: ${x.what} overlap by ${x.by.join('x')}px (meant? put data-over on them or their parent)`);

  // drawing time: a film is rendered frame by frame, so this is about patience, not playback
  const times = [];
  for (let n = 0; n < meta.FRAMES; n += Math.max(1, Math.floor(meta.FRAMES / 60))) { const t0 = performance.now(); await p.eval(x => window.__film.frame(x), n); await p.shot('jpeg', 60); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  const med = times[times.length >> 1], slow = times[Math.floor(times.length * 0.95)], budget = Number(arg('budget', 400));
  ok(slow < budget, `a frame draws in ${med.toFixed(0)} ms (slowest 5%: ${slow.toFixed(0)} ms): about ${Math.round(meta.FRAMES * med / 1000)} s to render ${meta.DURATION.toFixed(1)} s of film`, `over ${budget} ms a frame: a very large blur, a huge canvas or too many layers`);
  if (p.errors.length) warns.push(`page errors while drawing: ${[...new Set(p.errors)].join(' | ')}`);
  for (const w of warns) console.log(`warn  ${w}`);
  console.log(fails.length ? `\n${fails.length} gate${fails.length > 1 ? 's' : ''} failed.` : `\nAll gates passed${warns.length ? `, ${warns.length} warning${warns.length > 1 ? 's' : ''}` : ''}. ${meta.scenes.length} scenes, ${meta.DURATION.toFixed(1)} s, ${meta.W}x${meta.H} at ${meta.FPS} fps.`);
} catch (e) { console.error(`FAIL  ${e.message}`); fails.push('crash'); }
finally { await browser.close(); await srv.close(); }
process.exit(fails.length ? 1 : 0);
