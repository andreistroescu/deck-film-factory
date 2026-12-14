---
name: film-factory
description: Make short motion-design films (promo, announcement, explainer, social video, title sequence) as code and render them to MP4. The picture is one web page (HTML, CSS, optional canvas) drawn as a function of time, so every frame is reproducible, and the same source gives contact sheets to review, layout and determinism checks, and a frame-exact H.264 file. Use this whenever the user wants an animated video, a promo or launch film, a reel, a kinetic-typography piece, an animated version of a post or announcement, a video "like the last one" for another brand, or says motion design, animate this, or make an mp4, and the content is type, shapes, photos and data rather than filmed footage. Picture only; it does not compose music, though it can lay a finished audio file under the picture. Do not use it for editing filmed video, for photoreal 3D, or for a presentation someone will click through live.
compatibility: Needs Node 22 or later and an installed Chrome, Edge or Chromium. FFmpeg only for the MP4 itself. Nothing to install.
---

# Film factory

A film made here is a web page that never moves by itself. Everything on screen is drawn from one number, the time
`t` in seconds. The kit turns a frame number into `t`, shows the scene `t` falls in, and moves whatever the markup
marks. Because of that, any frame can be drawn on its own and in any order: you can photograph one moment, check the
layout of every scene, and render 1,300 frames to an MP4 that comes out identical every time.

It suits films made of type, colour, shapes, photos and numbers: the kind a brand posts to announce something. Good
ones are usually 20 to 60 seconds.

## What you need

Node 22+ and Chrome, Edge or Chromium on the machine. The tools are in this skill's `scripts/` folder and need no
installing; run them from the **project folder** (any folder; films live in `films/<id>/`, results in `out/<id>/`).
FFmpeg is needed only to write the MP4; if it is missing, say so and carry on with stills and checks.

## How to make a film

### 1. The brief
Find out, from what the user gave you first, and ask only for what is missing:
- what the film is for and where it will be posted (this decides the frame: 1080×1350 for a LinkedIn or Instagram
  feed, 1080×1920 for stories and reels, 1920×1080 for a screen);
- the one thing a viewer should do or remember;
- the source text and facts (a post, a page, a document). Copy comes from there. Do not invent facts, names or dates;
- **whose visual identity it wears**: colours, typeface, logo, the shapes they use. This decides the look;
- whether people's faces appear, and whether they have agreed to that use.

### 2. The storyboard, before any code
Write the film as a table and show it to the user: one row per scene, with its seconds, what is on screen, and how it
arrives. It is cheap to change here. Rules of thumb:
- **It must work with the sound off.** Feeds autoplay muted. Everything a viewer needs is on screen as text.
- The first two seconds decide whether anyone watches. Open on the strongest thing, not on a logo.
- One idea per scene. A line of text needs about 0.3 s a word to be read, plus the time it takes to arrive.
- The last scene says what to do and by when, and holds for at least two seconds after everything has arrived.
- If music will be added, put scene lengths on a beat grid from the start (`beats(bpm)` in the kit): then every cut
  can land on a beat and nothing has to be retimed later.

### 3. The look
Take it from the subject: their colours, their typeface (as font files inside the film folder), their shapes and
their rules. If they have a design system, read it and obey it. A design system describes still layouts; it says
nothing about time, scale or camera, so that is where a film is free to invent. Keep every frame legal as a still
and put the invention into how things move. The template's colours and system font are placeholders and must not
survive into a finished film.

Build **one scene to final quality first** and show its still. People judge the idea through the finish.

**A ready-made look: dots.** When the film is an argument or a belief said in short sentences and the user wants it
spare ("like the Apple Intention film", "minimal", "just dots and type"), start with `new.mjs <id> "Title" --look dots`
and read `references/variant-dots.md`: two tones, one small type size, and one field of dots that acts out every line
(`/kit/dots.js`). It still wears the subject's own two tones and typeface. It cannot show products, faces or data.

### 4. Build
```
node <skill>/scripts/new.mjs <id> "Title"        # films/<id>/ from the template
node <skill>/scripts/serve.mjs                   # http://localhost:5350/films/<id>/?play
```
Edit `films/<id>/index.html` (scenes as markup, entrances as `data-fx` attributes, the look as CSS) and
`films/<id>/film.js` (scene order, lengths and cuts, type fitting, and anything drawn in code).
**Read `references/authoring.md` before writing**: it has the markup grammar, the entrances, the cuts, how to draw
what markup cannot (a rolling counter, a camera travelling down a long page, particles), and what goes wrong.

### 5. Look at it
```
node <skill>/scripts/stills.mjs <id>                       # every scene mid-entrance and at rest, on contact sheets
node <skill>/scripts/stills.mjs <id> --at 2.2,14.5         # particular moments
node <skill>/scripts/stills.mjs <id> --every 0.1 --from 3 --to 4.5    # a strip through one move
```
Open the sheets and actually look. Is each scene finished at rest? Readable at phone size (the sheet is about that
size)? Does the eye know where to go? Does anything touch, crowd an edge, or sit low with empty space above it?
Fix and repeat. You cannot judge pacing from stills; say so and let the user watch the render.

### 6. The gates
```
node <skill>/scripts/check.mjs <id>
```
It must pass before you render the final: the page loads without errors, in its own fonts, with every picture; it
asks for nothing from the internet; a frame is the same frame whatever was drawn before it; at every scene's rest
nothing that arrived sits outside the margin. Overlaps are listed as warnings for you to judge. A failure names the
scene and the cause; the fixes are in the reference.

### 7. Render and hand over
```
node <skill>/scripts/render.mjs <id>                       # out/<id>/<id>.mp4, silent
node <skill>/scripts/render.mjs <id> --audio track.wav     # the same picture with a finished track under it
```
Tell the user, briefly: where the file is, its length and size, what is in each stretch of it, and what you could
not verify. You saw frames, not playback, and you cannot hear. List anything they should check before posting:
names and dates against the source, anyone whose face appears, any brand rule you bent on purpose.

When they ask for changes, change the source and render again; a 45 second film takes a few minutes.

### How the MP4 is made
`render.mjs` first tries the quick way: Chrome paints the page into a canvas and the graphics card encodes it. It compares
four frames with screenshots before trusting that, and if anything is missing or different it takes a screenshot per frame
and encodes with x264 instead. It prints which way it went; both are fine to hand over.
- `--fps 60`: for anything with fast moves (wipes, long slides) shown on a screen. 30 is enough for calm pieces and for feeds.
- `--scale 2`: 4K from a 1080p film, with type and shapes drawn at that size. Pictures and any `<canvas>` keep the pixels they have.
- `--small`: when the file has to be sent. About half the size, some time longer.

## Rules that keep a film renderable and good

- **Only time moves things.** No CSS `transition` or `animation`, no `setTimeout`, no `requestAnimationFrame` of your
  own, no `Date`, no unseeded `Math.random`, no autoplaying video. They cannot be photographed or rendered, and the
  "same frame" gate will catch them. Use `random(seed)` from the kit when something needs chance.
- **No state between frames.** A frame is drawn from `t` alone. Never add to a counter or a position each frame;
  compute it from `t`.
- **Everything travels with the film.** Fonts, images and data sit in the film folder. No CDN, no web fonts by link.
- **Type is the picture.** Size headlines to the measure (`fit`), not to a habit. Check every line at phone size.
- **Motion means something or is left out.** A number counts because it is a quantity; a camera travels because the
  content continues; a plate crosses because the subject changes. When the user says it is too much, halve it:
  half the distance, half the turn, half the bounce.
- **Hold what matters.** A big moment needs a beat of stillness after it lands before the next move starts.
- **Use the frame.** Centre the content in the space under any top row, a little above the middle. Bottom-anchored
  layouts that suit a poster leave a film looking empty at the top.
- **Every fact on screen comes from the source.** Placeholder copy never ships. Spell names as the people do.
- **Faces need consent.** A photo being public is not permission to put it in a promotion. Say so when you use any.

## Commands

| | |
|---|---|
| `new.mjs <id> "Title" [--look dots]` | start a film from the template, or from the dots look |
| `serve.mjs [--port 5350] [--open]` | serve the project to watch a film: `?play` (space pauses, arrows step a second), `?t=12.5` for one moment |
| `stills.mjs [id] [--at 2,14.5] [--every 0.5 --from a --to b]` | pictures and contact sheets in `out/<id>/stills/` |
| `check.mjs [id] [--budget 400]` | the gates |
| `render.mjs [id] [--fps 60] [--scale 2] [--small] [--from s --to s] [--audio file] [--out file] [--force] [--capture shot]` | the MP4 (needs FFmpeg) |

`[id]` can be left out when the project has one film. Positional arguments come before `--flags`. `--root <folder>`
points the tools at a project from elsewhere. A `film-factory.json` in the project can name `"chrome"` and `"ffmpeg"`
paths when they are not found by themselves.

The runtime (`assets/kit/`) is served at `/kit/` straight from this skill. Do not edit the kit to suit one film: put
film-specific drawing in that film's `film.js`, and add entrance types through the `fx` option.
