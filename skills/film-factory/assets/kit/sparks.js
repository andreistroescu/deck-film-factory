// Optional: fireworks drawn on a canvas, in real depth. Every shell is a sphere of sparks seen through a lens (near
// sparks large and bright, far ones small and dim) that turns slowly as it opens, sags under gravity and burns out.
// Positions are worked out from the time alone, so any frame can be drawn on its own.
//
//   import { sparkShow } from '/kit/sparks.js';
//   const show = sparkShow({ colours: ['211,255,51', '252,243,0', '253,253,253'], seed: 7 });   // "r,g,b" strings, the film's own
//   // in frame(t): ctx.clearRect(0, 0, W, H); show.draw(ctx, t, { at: 2.25, x: W / 2, y: 500, W, H, spread: 0.8, fade: 1 });
import { clamp, expo, random } from './film.js';

export function sparkShow({ colours, seed = 1, shells = 6, sparks = 110, lens = 1000 } = {}) {
  const rnd = random(seed);
  const SPOTS = [[-250, -150, 260, 520], [270, -60, -200, 600], [-40, 130, 60, 460], [-330, 210, -320, 520], [310, 240, 320, 420], [40, -260, -80, 500], [-180, -330, 120, 440], [200, 380, -260, 480]];
  const list = SPOTS.slice(0, shells).map(([dx, dy, z, size], i) => ({ dx, dy, z, size, delay: i * 0.14, colour: colours[i % colours.length], turn: (rnd() - 0.5) * 1.4, tilt: rnd() * Math.PI,
    sparks: Array.from({ length: sparks }, (_, k) => { const y = 1 - 2 * (k + 0.5) / sparks, r = Math.sqrt(1 - y * y), th = k * 2.39996 + rnd() * 0.3; return { x: Math.cos(th) * r, y, z: Math.sin(th) * r, v: 0.82 + rnd() * 0.3, tw: rnd() * 6 }; }) }))
    .sort((a, b) => a.z - b.z);                                                                  // drawn far to near
  const LIFE = 1.55;
  function draw(g, t, { at, x, y, W, H, spread = 1, fade = 1 }) {
    if (t < at - 0.4 || t > at + shells * 0.14 * spread + LIFE) return;
    for (const s of list) { const age = t - at - s.delay * spread, ox = x + s.dx, oy = y + s.dy, l0 = lens / (lens + s.z);
      if (age < 0) { const up = clamp((age + 0.32) / 0.32); if (up <= 0) continue;                // the shell climbs: a short streak
        for (let k = 0; k < 10; k++) { const q = expo(clamp(up - k * 0.035)); g.fillStyle = `rgba(${s.colour},${(0.8 - k * 0.08) * fade})`;
          g.beginPath(); g.arc(W / 2 + (ox - W / 2) * l0, H / 2 + (oy + (1 - q) * 520 - H / 2) * l0, (4.5 - k * 0.35) * l0, 0, 7); g.fill(); }
        continue; }
      if (age > LIFE) continue;
      const flash = 1 - clamp(age / 0.12); if (flash > 0) { g.fillStyle = `rgba(253,253,253,${0.5 * flash * fade})`; g.beginPath(); g.arc(W / 2 + (ox - W / 2) * l0, H / 2 + (oy - H / 2) * l0, 90 * l0 * (1 - flash * 0.5), 0, 7); g.fill(); }
      for (const p of s.sparks) for (let k = 7; k >= 0; k--) {                                    // each spark with the tail it leaves
        const a = age - k * 0.028; if (a <= 0) continue;
        const out = s.size * p.v * (1 - Math.exp(-3.2 * a)) / 1.9, ang = s.turn * a, ct = Math.cos(s.tilt), st = Math.sin(s.tilt);
        const x1 = p.x * Math.cos(ang) + p.z * Math.sin(ang), z1 = -p.x * Math.sin(ang) + p.z * Math.cos(ang), y1 = p.y * ct - z1 * st, z2 = p.y * st + z1 * ct;
        const X = ox + x1 * out, Y = oy + y1 * out + 150 * a * a, Z = s.z + z2 * out, l = lens / (lens + Z);
        const life = 1 - (a / LIFE) ** 2.2, near = clamp(0.62 - z2 * 0.38), twinkle = a > LIFE * 0.6 ? 0.55 + 0.45 * Math.sin(a * 46 + p.tw) : 1;
        const alpha = life * near * twinkle * (1 - k / 8) ** 1.4 * fade; if (alpha < 0.02) continue;
        const px = W / 2 + (X - W / 2) * l, py = H / 2 + (Y - H / 2) * l, rad = (k ? 5.6 - k * 0.52 : 7.2) * l * (0.75 + 0.25 * life);
        if (!k) { g.fillStyle = `rgba(${s.colour},${alpha * 0.2})`; g.beginPath(); g.arc(px, py, rad * 3.2, 0, 7); g.fill(); }
        g.fillStyle = `rgba(${k ? s.colour : '253,253,253'},${alpha})`; g.beginPath(); g.arc(px, py, rad, 0, 7); g.fill(); } }
  }
  return { draw, length: shells * 0.14 + LIFE };
}
