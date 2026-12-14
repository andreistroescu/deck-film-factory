# Deck factory and film factory

Two skills for Claude Code. You describe what you want; Claude builds it as a web page and exports it.

- **deck-factory** makes presentations that move like a film and wait for you like slides. Each press of the clicker plays the next few seconds, then the picture holds while you talk.
- **film-factory** makes short motion-design films (announcements, explainers, social videos) and renders them to MP4.

Everything on screen is worked out from one number, the time. So any frame can be drawn on its own, checked, and drawn again exactly the same.

![Every pose of the starter deck](docs/deck.jpg)

*The starter deck, one picture per press. Claude replaces its colours and font with yours.*

![Moments from the dots film template](docs/dots.jpg)

*The "dots" film template.*

## What you need

- [Claude Code](https://claude.com/claude-code)
- Node 22 or later
- Chrome, Edge or Chromium
- FFmpeg, only for MP4 files

There are no packages to install. Built and tested on Windows 10 with Chrome. The code looks for browsers on macOS and Linux too, but nobody has tested it there yet.

## Install

```
git clone https://github.com/andreistroescu/deck-film-factory.git
```

Copy the folders you want from `skills/` into your Claude skills folder:

- macOS and Linux: `~/.claude/skills/`
- Windows: `C:\Users\<you>\.claude\skills\`

Start a new Claude Code session and ask, for example:

> Make a ten-minute talk from these notes. I'll present it with a clicker.

> Make a 30-second launch film from this post, 1080×1350, in our brand colours.

## Use it without Claude

The tools are plain Node scripts. Run them from any project folder:

```
node <skills>/deck-factory/scripts/new.mjs my-talk "My talk"
node <skills>/deck-factory/scripts/serve.mjs            # present at http://localhost:5340
node <skills>/deck-factory/scripts/stills.mjs my-talk   # pictures of every pose, and a PDF handout
node <skills>/deck-factory/scripts/check.mjs my-talk    # the checks
node <skills>/deck-factory/scripts/render.mjs my-talk   # MP4
node <skills>/deck-factory/scripts/pack.mjs my-talk     # a folder for another laptop
```

Film factory works the same way, with `films/` instead of `decks/` and no `pack.mjs`. Each skill's `SKILL.md` lists every option, and `references/authoring.md` explains how to write a deck or film.

## How the export works

Chrome paints the page into a canvas and the graphics card encodes it. The tool compares four frames with real screenshots before it trusts this. If they differ, or the browser can't do it, the tool takes a screenshot of every frame instead, which is slower. The quick way uses a browser feature that is still experimental.

Use `--fps 60` for fast movement, `--scale 2` for 4K, and `--small` for a smaller file.

## Limits

- It doesn't make PowerPoint, Keynote or Google Slides files.
- It doesn't compose music. Film factory can put a finished audio file under the picture.
- Claude checks still frames. It can't watch playback or hear sound, so do both before you share anything.

## Licence

[MIT](LICENSE). Deck factory includes [three.js](https://threejs.org), also MIT, with its own [licence file](skills/deck-factory/assets/kit/vendor/three/LICENSE). The dots look is inspired by Apple's 2013 film "Intention" and contains nothing from it. This project isn't connected with Apple or Anthropic.
