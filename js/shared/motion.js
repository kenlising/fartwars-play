// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// How players move, the same in Classic and multiplayer: walking, staying inside the
// arena, turning to face the way they walk, and the skill moves (dash and leap).
// `body` is anything with x and y. Arenas are ww x wh.

// Keeps a point a player's radius inside the arena.
const inArenaX = (x, ww) => clamp(x, PLAYER.radius, ww - PLAYER.radius);
const inArenaY = (y, wh) => clamp(y, PLAYER.radius, wh - PLAYER.radius);

// Moves body, sliding round the map's obstacles (world/maps.js) and staying in the arena.
function moveBy(body, dx, dy, ww, wh) {
  body.x = inArenaX(body.x + dx, ww);
  body.y = inArenaY(body.y + dy, wh);
  if (!obstacles.length) return;
  pushOut(body, PLAYER.radius);
  body.x = inArenaX(body.x, ww);
  body.y = inArenaY(body.y, wh);
}

// Walks by the move controls (WASD or the left thumbstick, core/input.js).
function walk(body, dt, ww, wh) {
  const m = moveInput();
  const speed = PLAYER.speed * (body.speedMul || 1); // (speedMul: Speed Boots, carrying the bean)
  moveBy(body, m.x * speed * dt, m.y * speed * dt, ww, wh);
}

// ---------- facing the way you walk ----------

// Turns angle `cur` towards `target` the short way round, at up to `speed` radians a second.
function turnToward(cur, target, dt, speed = 14) {
  const d = Math.atan2(Math.sin(target - cur), Math.cos(target - cur));
  const step = speed * dt;
  return Math.abs(d) <= step ? target : cur + Math.sign(d) * step;
}

// Call after `body` moved from (px, py): it turns to face the way it went.
// Standing still (or pushing against a wall) keeps the way it was facing.
function updateFacing(body, px, py, dt) {
  if (body.facing === undefined) body.facing = Math.PI / 2; // start facing down the screen
  const dx = body.x - px, dy = body.y - py;
  if (dt > 0 && Math.hypot(dx, dy) > 30 * dt) body.facing = turnToward(body.facing, Math.atan2(dy, dx), dt);
}

// ---------- skill moves ----------

// Dash (Pig roll, Cow charge): the way you're moving, or the way you're aiming if standing still.
function startDash(sk, aim) {
  const m = moveInput();
  const len = Math.hypot(m.x, m.y);
  return {
    t: sk.dur, puffT: 0, kind: sk.kind, hit: new Set(),
    dx: len > 0.1 ? m.x / len : Math.cos(aim),
    dy: len > 0.1 ? m.y / len : Math.sin(aim),
  };
}

// Moves `body` along the dash. dropPuff(x, y) is called every `sk.every` seconds (if given).
function dashStep(dash, body, sk, dt, ww, wh, dropPuff) {
  dash.t -= dt;
  const x0 = body.x, y0 = body.y;
  moveBy(body, dash.dx * sk.speed * dt, dash.dy * sk.speed * dt, ww, wh);
  dash.puffT -= dt;
  if (!dropPuff || !sk.every) return;
  // every puff due in this step, each where it was due along the way moved, so a slow device's
  // longer steps leave the same trail as a fast one's (not just one puff a frame)
  for (let n = 0; dash.puffT <= Math.min(0, dash.t) && n < 4; n++) { // (none after the roll ended, part way through this step)
    const k = dt > 0 ? Math.max(0, Math.min(1, 1 + dash.puffT / dt)) : 1;
    dropPuff(x0 + (body.x - x0) * k, y0 + (body.y - y0) * k);
    dash.puffT += sk.every;
  }
  if (dash.puffT <= 0) dash.puffT = sk.every;
}

// Where a jump or throw from (x, y) towards (tx, ty) lands: no further than `range`, inside the arena.
function landingSpot(x, y, tx, ty, range, ww, wh) {
  const d = Math.hypot(tx - x, ty - y);
  const k = d > range ? range / d : 1;
  return { x: inArenaX(x + (tx - x) * k, ww), y: inArenaY(y + (ty - y) * k, wh) };
}

// Frog leap: fly from where you are to the landing spot.
function startLeap(sk, x, y, tx, ty, ww, wh) {
  const to = landingSpot(x, y, tx, ty, sk.range, ww, wh);
  return { t: sk.dur, dur: sk.dur, x0: x, y0: y, x1: to.x, y1: to.y };
}

function leapStep(leap, body, dt) {
  leap.t = Math.max(0, leap.t - dt);
  const k = 1 - leap.t / leap.dur;
  body.x = leap.x0 + (leap.x1 - leap.x0) * k;
  body.y = leap.y0 + (leap.y1 - leap.y0) * k;
  if (leap.t <= 0) pushOut(body, PLAYER.radius); // (it sails over obstacles, but can't land in one)
}

// How high the frog is (0 on the ground, 1 at the top of the jump).
const leapHeight = leap => (leap ? Math.sin(Math.PI * (1 - leap.t / leap.dur)) : 0);
