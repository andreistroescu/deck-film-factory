# Authoring a deck

Contents: 1 Files · 2 Scenes and steps · 3 Entrances · 4 The running order (deck.js) · 5 Drawing in code: time and idle ·
6 Pictures, recordings, 3D · 7 Fonts and other files · 8 Good rest poses · 9 Presenting and takes · 10 When a gate fails ·
11 What frames cost

## 1. Files

```
<project>/
  decks/<id>/index.html     scenes as markup, the look as CSS
  decks/<id>/deck.js        running order, notes, and any drawing in code
  decks/<id>/…              fonts/, images, data: everything the deck shows
  out/<id>/stills/          NN.jpg per pose, sheet-N.jpg, handout.html
  out/<id>/handout.pdf · <id>.mp4 · takes/<date-time>/ · portable/
```
The page loads `/kit/stage.css`, then `deck.js` as a module. The stage is `<div id="stage">`, 1920×1080 by default
(`W`, `H` in `buildDeck` change it), scaled to fit any screen. Place things on it in pixels with `position:absolute`,
like a poster. Reset margins with `:where(#stage *){margin:0;padding:0;box-sizing:border-box}`; a plain `#stage *` rule
would outrank the kit's own classes.

## 2. Scenes and steps

A scene is `<section class="sc" id="sc-NAME">`. One scene is on screen at a time. Each press inside a scene is a
**step**; elements say which step they belong to with `data-step` (default 1). An element with no `data-a` is simply
there for the whole scene.

```html
<section class="sc" id="sc-points">
  <h2 data-a="rise:0.4">One idea to a press.</h2>                    <!-- press 1 -->
  <p data-step="2" data-a="rise:0">The first point.</p>              <!-- press 2 -->
  <p data-step="3" data-a="fade:0.2" data-until="4">A caption.</p>   <!-- press 3, gone when press 4 begins -->
</section>
```
The first pose of a deck (pose 0, the curtain) is the first scene before its first press: whatever in it has no
`data-a`. Give it something to show while people sit down (a title caption, a logo), or leave it as the bare ground.

## 3. Entrances

`data-a="type:delay:duration"`: delay in seconds counted from the element's press; duration optional.

| type | what happens | default s |
|---|---|---|
| `rise` | the line comes up from behind its own bottom edge (wrap each line in its own element) | 0.55 |
| `fade` | opacity 0 to 1 | 0.4 |
| `draw` / `drawy` | a rule or bar grows from its left / from its top (set `transform-origin` in CSS) | 0.7 / 0.4 |
| `pop` | scales up from nothing | 0.3 |
| `block` | a block of `--accent` crosses, and the line is there when it leaves | 0.9 fixed |
| `count` | a number counts up to `data-to`; `data-fix` decimals, `data-suffix` | 0.7 |

A step lasts as long as its slowest entrance (`delay + duration`), so stagger delays to pace a build and the rest pose
is finished by construction. Set `--accent` in `:root`. Entrances put inline styles on the element (transform, opacity,
`display:block` for rise and block), so keep your own transforms on a parent.

**The subject's own way of moving.** When a brand already moves a certain way (a film, a site, motion guidelines), give
the deck its own entrance types and use them in `data-a` exactly like the built-in ones; step lengths still work
themselves out. Pass them to `buildDeck({ fx })`:

```js
const fx = {
  // comes up 36px while it fades in
  lift: { dur: 0.6, apply(a, s) { a.el.style.opacity = clamp(s / 0.3); a.el.style.translate = `0 ${(1 - ease(clamp(s / 0.6))) * 36}px`; } },
  // words arrive one after another; setup runs once and may set a.dur from what it finds
  words: { setup(a) { /* split a.el into spans, a.words = […], a.dur = … */ }, apply(a, s) { /* place each word from s */ } },
};
```
`a.el` is the element, `s` the seconds since its entrance began (zero or negative before it). `apply` must leave the
element exactly at rest once `s` reaches `a.dur`, and must set every property it touches every time it is called.

## 4. The running order (deck.js)

```js
import { mount } from '/kit/stage.js';
import { buildDeck } from '/kit/deck.js';
const deck = buildDeck({
  id: 'my-talk', title: 'My talk',            // W, H, FPS (30), hold (2 s) are optional
  scenes: [
    { id: 'title', label: 'Title', exit: 'wipe', curtain: 'note for pose 0', notes: ['what to say on press 1'] },
    { id: 'points', notes: ['press 1', 'press 2', 'press 3'], hold: [2, 3, 3] },
    { id: 'chart', steps: [1.2, 0.8], exit: 'fade' },
  ],
  draw, prepare, live,                        // optional, see section 5
});
await document.fonts.ready;
await mount(deck);
```
Scene markup can also be written from data in `deck.js` (one list of items, one template) as long as it is in the page
before `buildDeck` runs; do that when the same thing repeats, so a renamed item changes in one place.
Per scene: `id` (matches `sc-ID`; a scene may have no markup at all if code draws it), `label` (presenter window and
handout), `notes` (one string per press), `exit` (`cut` default, `fade` 0.2 s, `wipe`: a block of `--accent` crosses in
0.24 s and leaves over the next scene; use it between chapters), `out` (override the exit seconds), `hold` (seconds each
pose rests in the automatic film; a number or one per press), `steps` (minimum seconds per press, for what code draws;
also how you add presses that have no markup). `buildDeck` returns the deck with `scenes` (each now has `from`,
`starts[]`, `stops[]`, `len` in seconds), `stops` (every pose) and `total`.

## 5. Drawing in code: time and idle

`draw({ sc, lt, t, total, idle, exact, state, scene })` runs after the markup for every frame.
- `sc` the current scene, `lt` seconds since it began, `sc.starts[k]` when press k+1 began, so `lt - sc.starts[1]` is
  "seconds since the second press" (negative before it).
- `idle('NAME')` seconds scene NAME has been held at rest during this visit. It stands still while a beat plays and is
  0 for other scenes, so anything built on it never jumps. Scenes that use it must be listed in `live`
  (`live: new Set(['map'])` or `true`), otherwise a held pose is not redrawn.
- `exact` is true for stills, the check and film: return a promise and it is awaited (use it to wait for an image or a
  recorded frame). Live, never wait: draw what you have.

Helpers in `/kit/motion.js`: `clamp`, `lerp`, `ramp(t, start, dur)` (0 to 1), eases `out3`, `out2`, `in2`, `inOut`,
`coast(s, tau)` (seconds of drift that start at full speed and settle, for a push that carries on from the beat) and
`sway(s, period)` (-1 to 1, for something that breathes).

```js
const ctx = document.querySelector('#chart').getContext('2d');
function draw({ sc, lt, idle }) {
  if (sc.id !== 'chart') return;
  const grow = out3(ramp(lt, 0.2, 1.0)), second = out3(ramp(lt - sc.starts[1], 0, 0.8));   // press 1, press 2
  const drift = 6 * sway(idle('chart'), 20);                                                 // alive while held
  ctx.clearRect(0, 0, 1920, 1080);
  bars.forEach((b, i) => ctx.fillRect(200 + i * 160, 800 - b * grow * 500 + drift, 100, b * grow * 500));
  if (second > 0) drawTarget(second);
}
```
Write every value as a function of `lt` and `idle`; never accumulate ("x += speed"), never read the previous frame.
`prepare(i)` is called on arriving at pose i: start loading what the next beat needs.

## 6. Pictures, recordings, 3D

- **Images**: plain `<img>` or CSS backgrounds in the deck folder. Decode before `mount` (`await img.decode()`), so the
  first pose that shows one does not stutter.
- **Recordings** (a screen capture, a product in use): as numbered frames, not `<video>`, so they can be stepped and
  rendered. `clip({ url: n => \`rec/${n}.jpg\`, frames })` from `/kit/clip.js`; live use `clip.at(n)` (nearest decoded
  frame, fetches ahead), with `exact` use `await clip.exact(n)`; call `clip.warm(n, 30)` in `prepare`. Frames are
  ImageBitmaps flipped for WebGL (`flipY: false` on a three.js texture; pass `flipY: false` to `clip` for a 2D canvas).
  Play a recording as part of a beat and end the beat on a frame where the picture is settled.
- **three.js** ships with the kit: `<script type="importmap">{ "imports": { "three": "/kit/vendor/three/three.module.js" } }</script>`.
  Fix the size (`setPixelRatio(1)`, `setSize(W, H, false)`), set `preserveDrawingBuffer: TOOL` (import `TOOL` from
  `/kit/stage.js`; stills need it, live does not), and send textures to the GPU as they load (`renderer.initTexture(t)`)
  rather than on first use. Reach for 3D when space carries meaning (a camera travelling between things); flat scenes
  are cheaper and usually clearer.
- **Charts**: draw them (canvas, SVG with attributes set from `lt`). Chart libraries animate by themselves; if you use
  one, turn its animation off and feed it values computed from `lt`.

## 7. Fonts and other files

Fonts are files in the deck folder with `@font-face` (woff2), never a link to a font service; wait for them
(`await document.fonts.ready`, or `document.fonts.load('700 40px "Name"')` per weight) before `mount`, or the stills
are taken in the fallback face. The same for data: import a JSON file from the folder, do not call an API at show time.
The "offline" gate lists every outside address the deck asked for.

## 8. Good rest poses

- Finished: nothing mid-fade, no half-drawn rule, a recording stopped on a settled frame.
- One new thing since the last pose, and it is the thing being said.
- Readable from the back: on a 1920×1080 stage, body text 34 px or more, nothing that matters under 24 px.
- Different from the pose before (the check warns when two consecutive poses are identical).
- The last pose is the takeaway, and pressing next there does nothing.

## 9. Presenting and takes

Keys: next = PageDown, Right, Down, Space, Enter · back = PageUp, Left, Up, Backspace · blank = `.` or B · full screen =
F5 or F (a clicker's start button sends F5; it never reloads) · Home / End · W presenter window · R take.
The address carries the pose (`#12`), so a reload or a crash comes back to where it was.
Next while a beat plays finishes it fast and stops at its pose; presses never skip a pose. Back returns in 0.3 s.

A **take** (R to start and stop, from a rest pose) saves the presses and the microphone to
`out/<id>/takes/<date-time>/` through the kit server. `render.mjs <id> --take latest` replays it frame by frame, so the
film is the rehearsal exactly, at full quality, with the voice under it. The microphone needs the browser's permission
the first time; without it the presses are still recorded.

The presenter window shows the note for the current pose, the next pose's picture (from `out/<id>/stills/`, so run
`stills.mjs` first), the pose count and a timer that starts with the first press.

**Handing a deck to someone else.** Run `stills.mjs` and then `pack.mjs`. The standalone folder runs straight from
disk, so it suits a presenter with no tools: it keeps the clicker keys, full screen, the address that remembers the
pose and the presenter window (opened with W from the stage), and loses only takes. The packer joins the deck's code
and the kit into one ordinary script, so keep each `import` and `export` on one line, and it refuses decks that
`fetch`, use `clip`, or need an import map; those go in the portable folder or on a static host. In a video call the
presenter shares the stage window and keeps the presenter window to themselves.

## 10. When a gate fails

| gate | usual cause | fix |
|---|---|---|
| loads | a missing file, a typo in an import, a `data-step` past the scene's last press | read the error; it names the file or scene |
| offline | a font or script linked from the web | download it into the deck folder, with the user's agreement, and link it locally |
| same pose | CSS transition or animation, `will-change` on moving text, a value accumulated across frames, a texture or image set in one scene and assumed in another, randomness | make it a function of `lt`/`idle`; set every property a scene depends on in that scene. The gate reports how many pixels are clearly apart (it ignores the level or two by which a graphics card rounds the edges of very large type), so a small number points at one small element |
| clicker | a step of zero length, an exception thrown inside `draw` on some pose | give the step content or `steps: [seconds]`; check that pose with `stills.mjs --only N` |
| every press shows something (warning) | a press whose entrances are all invisible, or only notes changed | merge the press or give it a visible change |
| frame time (warning) | a large texture uploaded every frame, heavy DOM effects (blur, big shadows) animating, too many layers | see below |

## 11. What frames cost

Measured on a laptop with integrated graphics (AMD Vega 8), 1920×1080: markup entrances and a three.js scene of a few
textured planes draw in 1 to 2 ms a frame and hold 60 frames a second. A recording played as frames costs about 7 ms
for each new 1600×900 frame (the upload), which is fine at 30 frames a second of recording but leaves little room
beside it. Do not regenerate mipmaps for a texture that changes every frame unless the camera sees it from afar.
CSS `filter: blur` and `backdrop-filter` on large moving areas are the usual way to lose the frame rate.
A rich background (stacked gradients, a large SVG with filters, a photograph) that sits in the same layer as moving
text is redrawn under that text on every frame: one deck went from a quarter of its frames late to none by giving
each background `will-change: opacity` (a layer of its own, drawn once) and its full-frame cut element
`will-change: transform`. Put `will-change` only on things that hold still or carry no text: on moving text it is the
fault the "same pose" gate catches.
The venue's machine may be slower than the one the deck was built on: run `check.mjs` there if you can, or keep the
heaviest beat modest.
