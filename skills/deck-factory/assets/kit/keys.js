// What a key means. The first two rows are everything a clicker sends; the rest is for the laptop before the talk.
export function keyOf(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key) {
    case 'PageDown': case 'ArrowRight': case 'ArrowDown': case ' ': case 'Enter': return 'next';
    case 'PageUp': case 'ArrowLeft': case 'ArrowUp': case 'Backspace': return 'back';
    case '.': case 'b': case 'B': return 'blank';      // the clicker's blank-screen button sends a full stop
    case 'F5': case 'f': case 'F': return 'show';      // the clicker's start button sends F5: full screen, never a reload
    case 'Home': return 'first';
    case 'End': return 'last';
    case 'w': case 'W': return 'presenter';
    case 'r': case 'R': return 'take';
  }
  return null;
}
