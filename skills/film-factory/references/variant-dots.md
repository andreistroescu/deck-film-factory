# The dots look

A way of making a film out of almost nothing: two greys, one typeface at one small size, and a field of dots and
thin lines that **acts out each line of text**. The approach is inspired by Apple's 2013
film "Intention"; nothing from that film is included here, and a film made with this look needs its own words. Use it when the film is an argument or a belief said in short sentences, and the subject is
abstract (a way of working, a promise, a philosophy). Do not use it when the viewer needs to see the thing itself
(a product, a place, a face, a number that must be read): it has no room for pictures or data.

Start one with `node <skill>/scripts/new.mjs <id> "Title" --look dots`. The template is a 28 second film that runs
every method below once; replace its words and re-direct its dots. Read `authoring.md` first for scenes and time.

Contents: the one rule · the methods · writing the script · directing the field (`/kit/dots.js`) · the words ·
light and dark · what goes wrong.

## The one rule

**The dots do what the sentence says, with the same dots from the first frame to the last.** No scene brings in a new
picture. Each scene rearranges what the last scene left: a heap tips over and its dots become the out-of-focus specks
of the next scene, one of those comes forward as a disc, the disc opens into the next ground. If a line cannot be
acted out with dots and lines, show it as type alone on an empty ground, which is also a method.

Restraint is what makes it work. The moment a second colour, a photo, an icon or a second type size appears, it
becomes an ordinary explainer.

## The methods

Each is a way of showing one kind of statement. Pick by what the line means, not by what looks good.

| the line is about | the picture | how |
|---|---|---|
| busyness, noise, everyone doing everything | a few dots draw outline over outline (square, hexagon, octagon, circle) and nothing is erased until the sentence ends | `trace()` several `poly()` outlines, started a little apart, all with the same `out` |
| too much, excess, more | dots swell, multiply and stack into a heap | `heap()` with a `stagger` |
| it does not hold, it fails, the cost | the heap tips and the dots roll off the frame | a function key with `ease_in` and a `stagger` |
| a turn in the argument (problem to answer) | a tilted edge sweeps the ground from light to dark; dots still in flight carry across | `ground(t, 'dark', { type: 'sweep' })` |
| vagueness, the many possibilities | specks drifting at many depths, most out of focus | `scatter()` with `z: [0.3, 1]` and `d` drift |
| focus, the one thing | one speck comes forward sharp as a disc and the word sits inside it | a function key: dot 0 to the middle with `z: 0`, the others dimmed |
| a pause before the question | an empty ground for a beat, then type alone | no key, no words, half a second to a second |
| a feeling or quality, one word at a time | a two-second pun per word: a burst (delight), a ring of specks popping round one dot on a hard cut (surprise), two dots overlapping (love), two dots joined by a line that shortens until they merge (connection) | `cloud()`, `ring()`, two dots and `link()` |
| time, patience | dots appearing one by one beside the words, like a slow count | a key with a large `stagger` |
| many rejected for one chosen | a field of dots each sends a line to a single point, then everything but the point fades | `rays(k)` then a key fading the rest |
| simplify, reduce | the dot becomes a line; later the line becomes a disc. Each shape is made from the one before | two dots with radius 0 and a `link()`, parting and rejoining |
| reaching someone, touch | a dot gives off rings, like a tap on glass | `ripple()` |
| it grows, it gives | a disc swells and settles back, as a breath | keys on one dot's `r` with `inout` |
| the conclusion, the signature | the disc opens until it is the ground (an iris), and the last line is plain type, nothing else on screen | `iris()` then a `window` line |

Things the original never does, and neither should a film in this look: move the text, bounce anything, use more
than one accent, let a shape appear from nowhere when an existing dot could become it, or fill a silence with motion.

## Writing the script

The script comes before the storyboard, because here the words are the film.

- One sentence of four to seven words per scene, lower case, said the way a person would say it. A long thought is
  split across scenes at the point where the picture should change ("a hundred ideas go in" / "and one comes out.").
- Write it as an arc in chapters, and give each chapter a ground: light for the problem, dark for the question,
  light for the work, dark for the promise, light for the name. Three to five chapters.
- For every sentence, write beside it the verb the dots perform (pile up, fall, sharpen, converge, open). If you
  cannot name the verb, the sentence is too abstract to show: rewrite it or set it as type alone.
- Every claim still comes from the source. This look makes vague copy sound profound; that is a reason to check each
  line against what the subject actually said, not a licence to write slogans for them.
- Pace: about 0.3 s a word for the words to arrive, then a second of stillness. Three to five seconds a scene.
  Sixty to ninety seconds carries about twenty lines.

## Directing the field

`/kit/dots.js` keeps one set of dots for the whole film on a canvas outside the scenes (so it never cuts), and draws
the ground too. You give it keys in **film seconds**; between keys every dot travels from where it was.

```js
import { dotField, scatter, cloud, ring, heap, gather, poly } from '/kit/dots.js';
const field = dotField({ W, H, count: 120, seed: 3, ground: 'light', light: '217,217,217', dark: '34,34,34' });
field.to(5.1, heap(44, { x: cx, y: cy, w: 520, r: [5, 40] }), { dur: 0.7, ease: expo, stagger: 0.022 });
// in film(): setup() sizes the canvas and takes its context; frame(t) { field.draw(ctx, t); }
```

**Where the dots are**: `to(t, form, { dur, ease, stagger })`.
- A form is a list of dot states `{ x, y, r, a, z, d }`: place, radius, opacity, how far out of focus (0 sharp, 1 a
  soft blob), and pixels of drift while resting. Dots the list does not reach fade out where they are.
- Makers: `scatter(n, { x, y, w, h })` evenly over an area · `cloud(n, { x, y, R })` dense in the middle ·
  `ring(n, { x, y, R })` · `heap(n, { x, y, w })` resting on the line `y` · `gather(n, { x, y, r })` everything into
  one visible dot. `r`, `a` and `z` take a number or a `[from, to]` range.
- Or a function `(i, was) => changes` that alters where each dot already is. This is how most of the acting is
  done: `i => (i ? { a: 0 } : { r: 170 })` keeps dot 0 and fades the rest; `(i, was) => ({ y: H + 120 })` drops them.
- `stagger` delays each dot by its number (a number of seconds, or a function of `i`). `dur: 0` places them at once,
  which is how to move hidden dots to where they will next appear.
- Dot 0 is the protagonist by convention: the one that becomes the disc, the yes, the signature. Keep it alive.

**Lines**: `trace(t, pts, { dur, out })` an outline that draws itself with a dot on its tip, `poly(sides, { x, y, R })`
for its corners · `link(i, j, { at, dur, out })` a line between two dots that follows them · `rays(k, { at, dur, out })`
a line from every visible dot to dot `k` · `ripple(t, { x, y } or { dot })` rings from a place.

**The ground**: `ground(t, 'dark', { type })` with `cut`, `fade` or `sweep`; `iris(t, dot, 'dark')` grows a dot until
it covers the frame and makes its tone the ground at the same instant. Dots are always drawn in the opposite tone.

Time the field against the words by scene: the template keeps scene lengths in one `ORDER` list and derives `at.<id>`,
each scene's first second, so a key reads `at.heap + 2.6`. All scene cuts stay hard cuts; the field is the transition.

## The words

- One size, one weight, centred on the frame or just under the picture (`.say` with `--x`, `--y` offsets). About
  2.3% of the frame's width (44 px at 1920). It will feel small; that is the look. Check it on the contact sheet at
  phone size, and if it cannot be read there, raise the size for the whole film, never for one line.
- `data-fx="window"`: the words fade in one at a time at reading pace and never move. `data-gap` sets the pace
  (0.3 s). `data-hold="4"` shows at most four words, the earliest fading as later ones arrive, for a long line.
  `data-last="1"` leaves only the last word once the line is said ("what would you keep?" ends on "keep?").
- A word inside a disc takes the ground's tone (`.say.in-disc`) and arrives with `fade` after the disc has landed.
- Give every line a `data-out` before the scene ends, so the ground is empty for a beat before the next line.
- The scene's class says which tone its words are (`class="dark"` on the section for a dark ground); keep it in step
  with the `ground()` keys, and keep words off screen while a sweep is crossing.

## Light and dark

Take the two tones from the subject: its paper and its ink, or its darkest and lightest brand neutrals. They should be
a soft pair (the original is about 85% and 13% grey), not pure white and black, so that out-of-focus dots have room to
be fainter than sharp ones. Set them in the CSS (`--light`, `--dark`) and in `dotField()`, in step. One accent colour
can be justified only for the signature, and usually is not.

## What goes wrong

| symptom | cause and fix |
|---|---|
| a flash of the wrong tone for one frame at a ground change | a dot was hidden with a short key just before a `ground()` cut. Use `iris()`, or give the hiding key `dur: 0` at the same second as the cut |
| dots fly in from the middle at the start of a scene | they were last parked at the centre or off the frame. Place them first with a `dur: 0` key whose states have `a: 0`, then fade them in with a second key at the same second |
| the field looks like a screensaver | motion that means nothing. Every key should be nameable as a verb in the script; cut the rest, and let `d` drift stay under about 15 px |
| a scene feels empty | it probably is right. Check it is one of the deliberate pauses, then leave it |
| the heap reads as a smudge | too many small dots. Fewer, larger: 30 to 50 dots with `r` up to about 4% of the frame height |
| text and dots collide | the layout gate does not see the canvas. Look at the contact sheet; offset the line with `--y` |
| the render is slow | several hundred out-of-focus dots (each is a gradient). Keep `count` under about 200 |
