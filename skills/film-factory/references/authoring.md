# Authoring a film

Contents: the two files · scenes and time · entrances (`data-fx`) · things that stay across scenes · cuts ·
sizing type · drawing in code · recipes · putting it on a beat · what goes wrong.

## The two files

`films/<id>/index.html` holds the scenes as markup and the look as CSS. `films/<id>/film.js` holds the running
order and anything drawn in code. Fonts and images go in the same folder (`fonts/`, `assets/`).

```html
<link rel="stylesheet" href="/kit/film.css">          <!-- the frame; your <style> comes after it -->
<section data-scene="open"> … </section>              <!-- one per scene, any order in the file -->
<script type="module" src="film.js"></script>
```

```js
import { film, fit, beats } from '/kit/film.js';
await film({
  title: 'Name', width: 1080, height: 1350, fps: 30,
  margin: 64,                                   // the check fails anything that arrives closer to the edge
  fonts: ['900 100px "Brand Display"'],         // CSS font shorthands that must be loaded, or the render refuses
  scenes: [{ id: 'open', dur: 4.5 }, { id: 'ask', dur: 3, cut: 'cut' }, …],
  setup({ W, H, margin, scenes }) { … },        // once, after fonts and pictures: fit type, measure, build canvases
  frame(t, { W, H, scene, lt }) { … },          // every frame, after the scenes are drawn
});
```

## Scenes and time

A scene is `{ id, dur, cut, draw, rest }`. Scenes play in the order of the `scenes` list; the film's length is the
sum of `dur`. Inside a scene, time is **local**: `data-at="0.4"` means 0.4 s after the scene starts.

- `draw(lt, { t, W, H, scene, p })` runs every frame the scene is on screen: `lt` is local seconds (it can be a
  little negative during a push or fade into the scene), `p` is 0 to 1 through the scene.
- `rest` is the local second at which the scene is complete and nothing has left yet. Stills and the layout check
  look there. By default it is 0.3 s after the last entrance settles; set it when the default lands on a moving frame.

## Entrances: `data-fx`

Put `data-fx` and `data-at` on an element. It is hidden before `data-at` and settles afterwards.

| `data-fx` | what it does | options |
|---|---|---|
| `fade` | fades in over 0.4 s | |
| `rise` | fades in while moving up into place | `data-d` distance in px (36) |
| `pop` | scales up from half size with a small overshoot | |
| `words` | word by word, each rising into place | `data-gap` seconds between words |
| `punch` | word by word, each arriving large and snapping to size | `data-gap` (0.16) |
| `slam` | a whole line arriving from the side, leaning, then straight | `data-side` left / right, `data-d` |
| `throw` | a plate or card thrown in from the side, turning as it lands | `data-side`, `data-r` resting turn in degrees, `data-d` |
| `drop` | a plate dropping into place from the upper right with a swing | `data-r`, `data-d` |
| `window` | a sentence at reading pace: words fade in one at a time and nothing moves | `data-gap` (0.3), `data-hold` most words showing at once, `data-last` words left once it is said |
| `count` | a number counting up | `data-to`, `data-from` (0), `data-dur` (0.9), `data-pad` digits |

- `data-out="3.7"` on an element (or a wrapper) makes it leave at that local second: it fades up and out in 0.3 s.
- **A group**: `data-each="pop" data-at="1.5" data-step="0.055"` on a parent gives every child that entrance, one
  after another. With `slam` and `throw`, children alternate sides unless the parent sets `data-side`.
- Entrances write the CSS properties `translate`, `scale` and `rotate` (and `slam` also writes `transform`). So do
  not set those on the same element in CSS; use `transform` for an element's own skew or centring, or wrap it.
- Your own entrance types: `film({ fx: { name: { len: 0.5, run(el, s, i) { … } } } })`, where `s` is seconds since
  `data-at` (negative before it) and `i` the index inside a `data-each` group. `prep(el)` runs once if given.

## Things that stay across scenes

Anything outside a `<section data-scene>` stays for the whole film: a logo row, a background, a canvas overlay.
- Its `data-at` counts film seconds, not scene seconds.
- `data-during="open list end"` shows it only during those scenes.
- For anything finer (a tag that leaves and comes back, a ground that drifts), move it yourself in `frame(t)`.

## Cuts

`cut` on a scene says how that scene **arrives**:

| | |
|---|---|
| `'cut'` (default) | a hard cut |
| `{ type: 'wipe', color: 'var(--accent)' }` | one plate crosses the frame and the scene changes under it. Style `#film-wipe` in your CSS (colour, corner radius) so it is the brand's own shape, enlarged |
| `{ type: 'push', dir: 'up' }` | both scenes slide, as if the camera travelled to the next part of one long page (`up`, `down`, `left`, `right`) |
| `{ type: 'fade' }` | a short cross-fade |

Use one kind for one meaning: for example a push between parts of the same list, a wipe when the subject changes.
A change of background colour hides best under a wipe.

## Sizing type

`fit(el, targetWidth, { max, min, line })` sets the font size so the widest line is `targetWidth` pixels. Lines
must not wrap: give them the kit's `.ln` class (or `white-space: nowrap; width: max-content`).

```js
setup({ W, margin }) {
  const measure = W - 2 * margin;
  fit(document.querySelector('#head'), measure * 0.975, { line: '.ln' });          // a two-line headline, one size
  for (const l of document.querySelectorAll('.lock .ln')) fit(l, measure * 0.985, { max: 250 });   // a lockup: every line full width
}
```
Do it in `setup`, which runs after fonts have loaded. Sizes found before that are sizes of the fallback font.

Two things that bite with large type: rows set tighter than 0.9 line-height touch at descenders (add a few pixels
between `.ln` rows), and a turned or skewed plate is wider than its text (the layout check measures its real box).

## Drawing in code

When markup and `data-fx` are not enough, draw from time in `draw(lt)` or `frame(t)`. The kit exports what you need:

```js
import { clamp, lerp, expo, inout, ease_in, spring, soft, random, beats, put, fit, words } from '/kit/film.js';
put(el, { o: 1, x: 0, y: 20, s: 1.1, r: -2 });     // opacity, place, size, turn, in one call
```
- `expo` for things arriving, `ease_in` for things leaving, `inout` for camera moves, `spring` for a landing with
  bounce, `soft` for the same with half the bounce.
- The pattern is always the same: `const p = ease(clamp((lt - start) / length))`, then set a property from `p`.
- A `<canvas>` is fine: clear it and redraw it completely every frame from `t`.
- `random(seed)` returns a function giving the same sequence every run. Build random layouts once, in `setup`.

## Recipes

**A rolling counter (an odometer).** Each digit is a clipped column holding a strip of digits; move the strip.
```html
<div id="odo"><span class="col"><span class="strip" id="tens">0 1</span></span><span class="col"><span class="strip" id="units">0 1 2 … 9 0</span></span></div>
```
```js
draw(lt) { const v = 1 + 9 * inout(clamp((lt - 0.35) / 1.9));          // 1 → 10
  units.style.transform = `translateY(${-v * DIGIT}px)`; tens.style.transform = `translateY(${-clamp(v - 9) * DIGIT}px)`; }
```
Strips must be `display: block` (a transform does nothing on an inline element). `DIGIT` is the column height,
measured in `setup`.

**A camera travelling down one long page.** Either give consecutive scenes `cut: { type: 'push', dir: 'up' }`, or
make one scene with a tall inner element and move it: `world.style.transform = `translateY(${-page(lt) * H}px)``.

**A lockup of slammed lines.** Lines with `data-fx="slam"` and alternating `data-side`, each fitted to the full
measure in `setup`; put the last line on a plate with `data-fx="pop"`. Wrap them in an element with `data-over`.

**Faces in a grid, one after another.** `<div class="wall" data-each="pop" data-at="1.5" data-step="0.055">` with
one `<img>` per person. Give images `aspect-ratio: 1/1; object-fit: cover; border-radius: 50%`.

**Zoom through a shape.** Scale an element from its own centre (`transform-origin` measured in `setup`) with
`ease_in` until a hole in it fills the frame, then cut. Give the element `will-change: transform`.

**A field of dots that acts out the words** (optional kit module `/kit/dots.js`): a whole look of its own; see
`variant-dots.md`.

**Fireworks** (optional kit module): see the header of `/kit/sparks.js`. A canvas outside the scenes, cleared and
drawn in `frame(t)`, in the film's own colours.

**A ground that breathes.** Blurred colour blobs moved a few dozen pixels by `Math.sin(t * 0.9 + i)` in `frame(t)`.
Keep it slow; very large CSS blurs are what makes a frame expensive to draw.

## Putting it on a beat

If the film will have music, choose a tempo before timing anything: `const b = beats(80)` gives seconds for a count
of beats (`b(6)` is 4.5 s). Give every scene a whole number of beats and land the big moments on beats too. Music at
that tempo, or double it, then fits without moving the picture. Mark a few moments with sound (the big landing, the
end), not every move: a cue on everything reads as busy.

## What goes wrong

| symptom | cause and fix |
|---|---|
| the "same frame" gate fails at some second | something there moves by itself or remembers the last frame: a CSS `transition` or `animation`, a timer, `Math.random`, a value incremented per frame. Compute it from `t` |
| a transform does nothing | the element is inline (`span`). Make it `display: block` or `inline-block` |
| an entrance fights the element's own tilt | the element sets `rotate`, `scale` or `translate` in CSS. Use `data-r` for a plate's resting turn, or move the tilt to a wrapper |
| type is the wrong size on the first frame only | it was fitted before fonts loaded. Fit inside `setup` |
| "its fonts are loaded" fails | the `fonts` list names a face the page does not load: add `@font-face` with files in the film folder. A weight outside a variable font's range also fails |
| a gate reports something outside the margin that looks fine | a turned or skewed element's real box is wider than it looks; move it in a little. For something meant to run off the edge, put `data-bleed` on it |
| overlap warnings for plates that are meant to overlap | put `data-over` on them or their parent |
| everything sits low with empty space above | the layout was built like a poster. Centre scenes in the space under the top row |
| the render is slow | a huge blur, many full-frame layers or a very large canvas. `check.mjs` reports frame time. See also which way `render.mjs` says it went: screenshots are several times slower than the graphics card |
| the picture looks soft in the file | it was scaled. Render at the size it will be posted; set `width` and `height`, never scale the MP4 afterwards. `--scale 2` draws type at twice the size |
| emoji look different on another machine | they come from the system's emoji font. Use an inline SVG icon when it matters |
