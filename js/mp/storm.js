// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The Fart Storm: a wall of gas that closes in during a multiplayer match.
//
// For the first STORM.startAfter seconds the whole arena is safe. Then the safe circle
// shrinks towards a random spot until STORM.holdLast seconds are left, and stays that
// size to the end. Outside the circle you lose health, faster as it closes.
// Knockouts by the storm give no kill point (assists still count).
//
// The host owns the storm (host.js) and sends the circle in each snapshot as
// st: [x, y, r]. Every player only draws it (and warns you when you're outside).

// ---------- rules (host) ----------

// A new storm: centred where the final circle fits inside the arena, starting big
// enough to cover every corner.
function newStorm(ww, wh) {
  const m = STORM.endRadius + 60;
  const x = m + Math.random() * (ww - 2 * m), y = m + Math.random() * (wh - 2 * m);
  const r0 = Math.hypot(Math.max(x, ww - x), Math.max(y, wh - y));
  return { x, y, r0, r: r0 };
}

// How far it has closed: 0 (not started) to 1 (final circle), from the seconds left.
function stormProgress(timeLeft) {
  const gone = MULTIPLAYER.matchSeconds - timeLeft;
  const shrink = MULTIPLAYER.matchSeconds - STORM.startAfter - STORM.holdLast;
  return clamp((gone - STORM.startAfter) / shrink, 0, 1);
}

// Sets the circle for this moment of the match. Returns the damage a second outside it.
function closeStorm(storm, timeLeft) {
  const k = stormProgress(timeLeft);
  storm.r = storm.r0 + (STORM.endRadius - storm.r0) * k;
  return k > 0 ? STORM.dps + (STORM.dpsMax - STORM.dps) * k : 0;
}

const outsideStorm = (storm, x, y) => !!storm && Math.hypot(x - storm.x, y - storm.y) > storm.r;

// A random spot in the arena, inside the safe circle (with a margin), for spawns and drops.
// list: the map's obstacles (world/maps.js), kept clear of.
function safeSpot(storm, ww, wh, edge, list = []) {
  for (let i = 0; i < 40; i++) {
    const x = edge + Math.random() * (ww - 2 * edge), y = edge + Math.random() * (wh - 2 * edge);
    if ((!storm || Math.hypot(x - storm.x, y - storm.y) < storm.r - 40) && !obstacleAt(x, y, list, PLAYER.radius + 14)) return { x, y };
  }
  const a = Math.random() * TAU, d = Math.random() * storm.r * 0.7; // tiny circle: somewhere near the middle
  return { x: storm.x + Math.cos(a) * d, y: storm.y + Math.sin(a) * d };
}

// ---------- the look (every player) ----------

// The gas outside the circle, its rolling edge, and a faint ring where it will stop.
// Drawn in arena units, over the players (they're inside the gas).
function drawStorm(st, ww, wh, camX, camY) {
  const [x, y, r] = st, t = performance.now() / 1000;
  ctx.fillStyle = 'rgba(120, 160, 40, 0.30)';
  ctx.beginPath();
  ctx.rect(-400, -400, ww + 800, wh + 800);
  ctx.arc(x, y, r, 0, TAU, true); // a hole where it's safe
  ctx.fill();

  // puffs rolling along the edge (only the ones near the screen)
  const vw = viewW() + 120, vh = viewH() + 120, n = Math.min(240, Math.max(12, r * TAU / 70 | 0));
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + t * 0.05, wob = Math.sin(t * 2 + i * 1.7) * 8;
    const px = x + Math.cos(a) * (r + wob), py = y + Math.sin(a) * (r + wob);
    if (px < camX - 60 || py < camY - 60 || px > camX + vw || py > camY + vh) continue;
    circle(px, py, 22 + 6 * Math.sin(t * 3 + i), 'rgba(150, 190, 60, 0.45)');
  }
  ring(x, y, r, 'rgba(200, 230, 90, 0.8)', 3);
  if (r > STORM.endRadius + 5) {
    ctx.setLineDash([12, 10]);
    ring(x, y, STORM.endRadius, 'rgba(255, 255, 255, 0.25)', 2);
    ctx.setLineDash([]);
  }
}

// Under the clock: when the storm comes, or that it's closing.
function stormLine(timeLeft) {
  const startIn = timeLeft - (MULTIPLAYER.matchSeconds - STORM.startAfter);
  if (startIn > 0) return startIn <= 15 ? `💨 Fart Storm in ${Math.ceil(startIn)}s` : '';
  return timeLeft > STORM.holdLast ? '💨 Fart Storm closing in' : '💨 Final circle';
}

// How loud the storm's rumble is for us: full outside, fading in over the last
// STORM.rumbleNear units inside the edge, silent otherwise (sounds.js plays it).
function stormRumble() {
  const s = mp.snap, me = mp.me;
  if (state !== 'mp' || mp.status !== 'playing' || !s || !s.st || s.ph !== 'play' || !me || !me.alive) return 0;
  const past = Math.hypot(me.x - s.st[0], me.y - s.st[1]) - s.st[2]; // how far past the edge
  return past > 0 ? 1 : clamp(1 + past / STORM.rumbleNear, 0, 1) * 0.3;
}

// You're in the gas: a warning, and an arrow from you to the safe circle.
// toScreen(x, y): where an arena spot is on screen (mp/draw.js's mpScreen: the 2D or 3D camera).
function drawStormWarning(st, me, toScreen) {
  const a = Math.atan2(st[1] - me.y, st[0] - me.x);
  const from = toScreen(me.x, me.y), to = toScreen(me.x + Math.cos(a) * 60, me.y + Math.sin(a) * 60);
  ctx.save();
  ctx.translate(to.x, to.y); ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  tri(16, 0, -10, -12, -10, 12, '#c8e65a');
  ctx.restore();
  const blink = (performance.now() / 300 | 0) % 2;
  textStyle(20, '#fff', { bold: true, align: 'center' });
  shadowText('☠ In the Fart Storm! Get inside the circle', W / 2, H - (touchMode ? 250 : 120), blink ? '#c8e65a' : '#fff');
}
