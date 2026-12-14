// The deck's running order. Scenes are in index.html (<section class="sc" id="sc-NAME">); this list puts them in
// order, says how each one leaves (cut, fade, or wipe: a block of the accent colour crossing) and holds what the
// presenter sees: a label and one line of notes per press. `hold` is the seconds a pose rests in the automatic film.
import { mount } from '/kit/stage.js';
import { buildDeck } from '/kit/deck.js';

const deck = buildDeck({
  id: '__ID__', title: '__TITLE__',
  scenes: [
    { id: 'title', label: 'Title', exit: 'wipe', curtain: 'On screen while people sit down.', notes: ['Who you are, and what the next minutes are for.'] },
    { id: 'points', label: 'Three points', notes: ['Set up the three points.', 'First point.', 'Second point.', 'Third point: the one to remember.'] },
    { id: 'number', label: 'The number', exit: 'fade', notes: ['Say the number before it lands.', 'Where it comes from.'] },
    { id: 'close', label: 'Close', notes: ['The sentence they should leave with. Then stop.'] },
  ],
  // draw({ sc, lt, idle, exact }) { … }   for what markup cannot do: a canvas, a camera, a chart that redraws. See references/authoring.md.
});

await document.fonts.ready;
await mount(deck);
