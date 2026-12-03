// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The Bunny's carrots, arcing through the air. In Classic a carrot bursts when it lands
// (onLand); in multiplayer they're only for show and the host decides what happens.
let carrots = [];

function throwCarrot(x0, y0, x1, y1, dur, onLand = null) {
  carrots.push({ x0, y0, x1, y1, t: 0, dur, onLand });
  capList(carrots, 30);
}

function updateCarrots(dt) {
  for (const c of carrots) {
    c.t += dt;
    if (c.t >= c.dur && !c.done) { c.done = true; if (c.onLand) c.onLand(c.x1, c.y1); }
  }
  carrots = carrots.filter(c => !c.done);
}

function drawCarrots() {
  for (const c of carrots) {
    const k = Math.min(1, c.t / c.dur);
    const x = c.x0 + (c.x1 - c.x0) * k, y = c.y0 + (c.y1 - c.y0) * k;
    groundShadow(x, y, 8, 3, 0.3);
    ctx.save();
    ctx.translate(x, y - Math.sin(Math.PI * k) * 60); // arcs up and down
    ctx.rotate(c.t * 14);
    tri(-5, -9, 5, -9, 0, 11, '#f08a24');
    ellipse(-3, -12, 2.5, 5, '#5cb83a', -0.4); // leaves
    ellipse(3, -12, 2.5, 5, '#5cb83a', 0.4);
    ctx.restore();
  }
}
