---
name: deck-factory
description: Build presentations that play like a film the presenter controls with a clicker. One continuous animated piece (HTML, CSS, optional canvas or three.js) where each press plays the next beat and the picture then waits while the presenter talks. From the same source it also makes stills of every pose, a notes handout (PDF), an MP4 (automatic, or replaying a recorded rehearsal with the presenter's voice) and a folder to carry to another laptop. Use this whenever the user wants a talk, pitch, keynote, lecture, demo walkthrough or "slides" they will present live and pace themselves and that should look designed and move, when they want to turn a video, a website or a document into something they can talk over, or when they say interactive presentation, presentation as an app, animated deck, or clicker. Works for any topic. Do not use it when they ask for a PowerPoint, Keynote or Google Slides file, or for a document meant to be read alone.
compatibility: Needs Node 22 or later and an installed Chrome, Edge or Chromium. FFmpeg only for MP4 export. Nothing to install.
---

# Deck factory

A film cannot wait for the speaker and cannot go back for a question. A slide deck can, but it jumps from still to still.
This skill builds the thing in between: one animated piece, cut into **beats**. A press on the clicker plays the next beat
(a second or three of motion), the picture comes to a **rest pose** that looks finished, and it stays there for as long
as the presenter talks. Back returns to the pose behind. That is the whole interface, on purpose: most rooms hand you a
clicker with two buttons, so a deck must be completable with two buttons.

How it works underneath, because the rules below follow from it: everything on screen is drawn as a function of one
number, the deck time `t`. The clock turns presses into `t`. Nothing animates by itself (no CSS transitions, no timers),
so the same deck can be played live, stepped backwards, photographed pose by pose, or rendered to a film frame by frame,
and it lands on the same picture every time.

## What you need

Node 22+ and Chrome, Edge or Chromium on the machine. The tools are in this skill's `scripts/` folder and need no
installing; run them from the **project folder** (any folder; decks live in `decks/<id>/`, results in `out/<id>/`).
FFmpeg is needed only for MP4; if it is missing, say so and carry on with everything else.

## How to make a deck

### 1. The brief
Find out, from what the user gave you first and by asking only for what is missing:
- who is in the room and how long the talk is;
- the one sentence the audience should leave with;
- the material (notes, a document, a site, an existing deck, a video, data) and what in it is fact, with sources;
- **whose visual identity it wears**: a brand, a site, a logo, fonts, a previous deck. This decides the look.
- the language of the talk.

### 2. The beat sheet, before any code
Write the talk as a table and show it to the user: one row per press, with what the presenter says and what appears.
Group rows into scenes (one screen-worth of content). It is cheap to change here and expensive later, so get a yes
before building. Rules of thumb: one idea to a press; a press every 15 to 40 seconds of talking; numbers get a press of
their own; the last press is the sentence they should leave with.

### 3. The look
Take it from the subject, not from habit: their colours, their typeface (as font files inside the deck folder), their
way of ruling, spacing and cropping. If there is no identity to borrow, ask, or propose one specific direction and say
why. The template's colours and system font are placeholders and must not survive into a finished deck.
Build **one scene to final quality first** and show its still to the user; people judge the idea through the finish,
so a rough pass of the whole thing reads as poor work.

### 4. Build
```
node <skill>/scripts/new.mjs <id> "Title"        # decks/<id>/ from the template
node <skill>/scripts/serve.mjs                   # http://localhost:5340/decks/<id>/
```
Edit `decks/<id>/index.html` (scenes as markup, entrances as `data-a` attributes, the look as CSS) and
`decks/<id>/deck.js` (running order, how each scene leaves, a label and a line of speaker notes per press).
Read `references/authoring.md` before writing: it has the markup grammar, the scene options, how to draw things markup
cannot (charts, a camera, 3D, recordings) and what goes wrong.

### 5. Look at every pose
```
node <skill>/scripts/stills.mjs <id>             # out/<id>/stills/NN.jpg, sheet-N.jpg, out/<id>/handout.pdf
```
Open the contact sheets (`sheet-N.jpg`) and actually look: is each pose finished, readable from the back of a room,
different from the one before, on-brand? Fix and repeat. `--only 3,7` re-renders single poses.

### 6. The gates
```
node <skill>/scripts/check.mjs <id>
```
It must pass before you hand the deck over: it loads without errors; it asks for nothing from the internet; every pose
comes out identical whatever was shown before it; next alone walks every pose to the end, a burst of presses skips
nothing, back returns, a reload comes back to the same pose; and it reports frame times on this machine. A failure
names the pose or the cause. The fixes are in the reference.

### 7. Hand over
Tell the user, briefly:
- how to present: `node <skill>/scripts/serve.mjs`, open the address in Chrome or Edge, **F** (or the clicker's start
  button) for full screen. Clicker: next, back, blank. **W** opens the presenter window (notes, next pose, timer); the
  clicker works from either window.
- rehearsal: **R** records a take (the presses and the microphone); `render.mjs <id> --take latest` turns that exact
  performance into an MP4 with their voice. Without a take, `render.mjs <id>` makes the automatic film.
- what else exists: the handout PDF, the stills, and `pack.mjs <id>` when someone else presents or another laptop is
  used. It makes a folder (and a zip) that opens by double-clicking `index.html`, with nothing to install, for decks
  made of markup, pictures and fonts; and a folder with its own server (needs Node) for any deck.
Say plainly what you did not verify (you cannot hear audio; a venue projector may be slower than this machine).

### How the MP4 is made
`render.mjs` first tries the quick way: Chrome paints the page into a canvas and the graphics card encodes it. It compares
four frames with screenshots before trusting that, and if anything is missing or different it takes a screenshot per frame
and encodes with x264 instead. It prints which way it went; both are fine to hand over. A held pose
is not drawn again, so holds cost almost nothing.
- `--fps 60`: for anything with fast moves (wipes, long slides) shown on a screen. 30 is enough for calm pieces and for feeds.
- `--scale 2`: 4K from a 1080p deck, with type and shapes drawn at that size. Pictures and any `<canvas>` keep the pixels they have.
- `--small`: when the file has to be sent. About half the size, some time longer.

## Rules that keep a deck presentable

- **Two buttons finish it.** Nothing may need a mouse, a keyboard or a third button during the talk. Richer input is
  for rehearsal and setup only.
- **A rest pose looks finished.** When a beat ends, nothing is half-faded or mid-move, because the presenter may stand
  on that pose for three minutes. Step lengths are computed from the entrances, so this holds by construction for
  markup; for anything drawn in code, give the step enough seconds (`steps`).
- **Only time moves things.** No CSS `transition` or `animation`, no `setTimeout`, no `requestAnimationFrame` of your
  own, no `Date`, no unseeded `Math.random`, no autoplaying video. They cannot be stepped back, photographed or
  rendered, and the "same pose" gate will catch them.
- **Movement at rest comes from `idle()`** (seconds this scene has been held): a slow push, a drift, a page that keeps
  scrolling. Keep it slow and bounded; it is there so the screen is alive, not to compete with the speaker. For a deck
  shown through a shared screen in a video call, leave it out altogether: a picture that never stops moving makes the
  call re-send every frame and softens the type for everyone watching, while a still pose arrives sharp.
- **Everything travels with the deck.** Fonts, images, data and libraries sit in the deck folder or the kit. No CDN,
  no web fonts by link: venue Wi-Fi is not part of the plan.
- **Motion means something or is left out.** A camera move shows where things are; a number counts because it is a
  quantity; a block wipes between chapters. Decoration that moves reads as a gimmick and tires a room.
- **Every fact on screen has its source** on the pose or in the notes, and placeholder copy never ships.

## Commands

| | |
|---|---|
| `new.mjs <id> "Title"` | start a deck from the template |
| `serve.mjs [--port 5340] [--open]` | serve the project for a live run; also receives recorded takes |
| `stills.mjs [id] [--only 3,7] [--idle 8]` | every rest pose as a JPG, contact sheets, handout PDF (`--idle`: as it looks after that many seconds held) |
| `check.mjs [id] [--budget 34]` | the gates |
| `render.mjs [id] [--take latest] [--fps 60] [--scale 2] [--small] [--from f --to f] [--capture shot]` | MP4 (needs FFmpeg) |
| `pack.mjs [id]` | `out/<id>/standalone/` and a zip: opens from the folder in Chrome or Edge, nothing to install (not for decks that fetch data, play recordings or use three.js; it says so). `out/<id>/portable/`: deck + kit + server, for a laptop with Node |
| `node --test scripts/clock.test.mjs` | the clock's own tests, if you ever change the kit |

`[id]` can be left out when the project has one deck. Positional arguments come before `--flags`. `--root <folder>`
points the tools at a project from elsewhere. A `deck-factory.json` in the project can name `"chrome"` and `"ffmpeg"`
paths when they are not found by themselves.

The runtime (`assets/kit/`) is served at `/kit/` straight from this skill, so decks stay small and pick up kit fixes;
`pack.mjs` copies it in when a deck has to leave the machine. Do not edit the kit to suit one deck: put deck-specific
drawing in that deck's `deck.js`.
