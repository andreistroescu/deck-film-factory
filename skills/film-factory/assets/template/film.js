// __TITLE__: the running order. Markup and look are in index.html; this file says how long each scene is, how it
// arrives, and draws whatever markup cannot. Read references/authoring.md in the skill before changing it.
import { film, fit, beats } from '/kit/film.js';

const b = beats(80);                    // 80 beats a minute: one beat is 0.75 s. Scene lengths in whole beats sit on music later.

await film({
  title: '__TITLE__',
  width: 1080, height: 1350, fps: 30,   // 4:5 for a feed. 1080×1920 for stories and reels, 1920×1080 for a screen.
  margin: 64,                           // nothing that arrives may end up closer to the edge than this
  fonts: [],                            // e.g. ['900 100px "Brand Display"']: the render refuses to run in a fallback font
  scenes: [
    { id: 'open', dur: b(6) },
    { id: 'ask', dur: b(4), cut: 'cut' },
    { id: 'list', dur: b(5), cut: { type: 'wipe' } },                 // a plate crosses the frame (its colour: #film-wipe in the CSS)
    { id: 'end', dur: b(8), cut: { type: 'push', dir: 'up' } },       // the camera travels down to the next scene
  ],
  // once, after fonts and pictures are in: size type to the measure, measure things, build canvases
  setup({ W, margin }) {
    const measure = W - 2 * margin;
    for (const line of document.querySelectorAll('.lock .ln')) fit(line, measure * (line.classList.contains('on-plate') ? 0.9 : 0.985), { max: 250 });
    fit(document.querySelector('#call'), measure * 0.975, { line: '.ln' });
  },
  // every frame, after the scenes are drawn: grounds that breathe, overlays, anything that runs across scenes
  frame(t) {},
});
