// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// First person: looking around, moving the way you look, and aiming down the middle of the screen.
//
// The rules are still flat (2D). Looking around only turns one angle, fp.yaw: the way you
// face on the map. You aim where you look, so your shots go straight out from the middle.
//   Mouse: click to grab the mouse, then move it to look (Esc lets it go)
//          (if the browser won't let the game grab it: push the mouse to a side of the screen)
//   Keys:  WASD walk and strafe the way you look, ← → turn
//   Touch: left stick walks the way you look; right stick turns (push it sideways) and fires
//
// fpUpdate(dt, me, targets, gunSpeed) each frame -> { aim, x, y }: the aim angle and the
// spot you aim at. A target right by the crosshair gets a gentle nudge (more on phones),
// which also tells a Fartzooka rocket how far to fly.
const fp = {
  yaw: -Math.PI / 2,   // the way you look (starts facing up the map)
  look: 0,             // mouse movement since last frame (pixels)
  kick: 0,             // the gun's recoil (1 just after a shot, back to 0)
  locked: false,       // is the mouse grabbed?
  unlockedAt: -1e9,    // when it was let go (Esc lets it go and may also count as a key press)
  target: null,        // the player or enemy the crosshair is on
};
const FP_SENSITIVITY = 0.0032; // radians per pixel of mouse movement
const FP_TURN_SPEED = 2.8;     // radians a second, turning with the keys or the right stick

// Is the first-person view in charge right now? (a game being played in first person)
const fpOn = () => view3dMode === 'first' && view3d.ready &&
  ((state === 'play' && !paused) || (state === 'mp' && !!mp.view3d && mp.status === 'playing'));

// Should a click grab the mouse? (on a computer, playing in first person, not grabbed yet)
const fpWantsLock = () => fpOn() && !fp.locked && !touchMode && !!cv.requestPointerLock;

function fpLock() {
  try {
    const p = cv.requestPointerLock();
    if (p && p.catch) p.catch(() => {}); // (refused, e.g. inside a frame: the mouse steers instead)
  } catch (e) {}
}

function fpUnlock() {
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
}

// Esc pressed just as the mouse was let go: that press was for the mouse, not for leaving.
const fpJustUnlocked = () => fp.locked || performance.now() - fp.unlockedAt < 400;

document.addEventListener('mousemove', e => { if (fp.locked) fp.look += e.movementX || 0; });
document.addEventListener('pointerlockchange', () => {
  fp.locked = document.pointerLockElement === cv;
  if (fp.locked) return;
  fp.unlockedAt = performance.now();
  releaseAll();                        // (a held button's release went unheard)
  if (state === 'play') setPaused(true); // Classic waits while you've let go of the mouse
});

// A shot of your own: the gun kicks back.
function fpKick() { fp.kick = 1; }

function fpUpdate(dt, me, targets, gunSpeed) {
  // turning: the grabbed mouse, the arrow keys, the right stick, or (mouse not grabbed) the
  // mouse held near the left or right edge
  // (aim friction: the mouse turns you a bit slower while the crosshair is on someone, so it's
  // easier to stay on them)
  let turn = fp.look * FP_SENSITIVITY * (fp.target ? 0.6 : 1);
  fp.look = 0;
  turn += ((keys['arrowright'] ? 1 : 0) - (keys['arrowleft'] ? 1 : 0)) * FP_TURN_SPEED * dt;
  if (touchMode) turn += stickVector(touch.aim).x * FP_TURN_SPEED * dt;
  else if (!fp.locked) {
    const off = (mouse.x - W / 2) / (W / 2);
    if (Math.abs(off) > 0.3) turn += Math.sign(off) * (Math.abs(off) - 0.3) / 0.7 * FP_TURN_SPEED * dt;
  }
  fp.yaw = Math.atan2(Math.sin(fp.yaw + turn), Math.cos(fp.yaw + turn));
  fp.kick = Math.max(0, fp.kick - dt * 6);

  // aiming: straight ahead, snapped onto a target near the crosshair (and ahead of it if it's moving).
  // "Near" is generous, and more so the closer they are (as they look bigger): about 12 degrees
  // either side at a normal distance with a mouse, 17 on phones.
  trackTargets(targets);
  let best = null, bestScore = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - me.x, t.y - me.y);
    if (d > 950) continue;
    const cone = Math.atan2(touchMode ? 64 : 46, d) + (touchMode ? 0.08 : 0.05) + (t === fp.target ? 0.04 : 0); // (stickier once locked)
    const gap = angleGap(Math.atan2(t.y - me.y, t.x - me.x), fp.yaw);
    const score = gap / cone + d / 2000; // closest to the crosshair first, then nearest
    if (gap < cone && score < bestScore) { best = t; bestScore = score; }
  }
  fp.target = best;
  if (!best) return { aim: fp.yaw, x: me.x + Math.cos(fp.yaw) * 600, y: me.y + Math.sin(fp.yaw) * 600 };
  const p = leadPoint(me.x, me.y, best, gunSpeed);
  const aim = Math.atan2(p.y - me.y, p.x - me.x);
  // aim pull: the view drifts gently onto them too (more on phones), so the crosshair follows them
  fp.yaw = turnToward(fp.yaw, aim, dt, touchMode ? 2.4 : 1.1);
  return { aim, x: p.x, y: p.y };
}

// Walking in first person: WASD and the left stick go the way you look
// (up = forwards, sideways = strafe). Called by moveInput (core/input.js).
function fpMove(x, y) {
  const fwd = -y, side = x, a = fp.yaw;
  return { x: Math.cos(a) * fwd - Math.sin(a) * side, y: Math.sin(a) * fwd + Math.cos(a) * side };
}

// Is the trigger held? (mouse button or Space; on phones, the right stick)
const fpFiring = () => (touchMode ? !!touch.aim : mouse.down || !!keys[' ']);

// ---------- what goes on the screen ----------

// The crosshair, a red edge when you're hurt, the radar, and a hint to grab the mouse.
// me: you { x, y, alive }   blips: everyone else [{ x, y, color }]
function drawFpOverlay(me, blips, hurt) {
  const cx = W / 2, cy = H / 2;
  if (me.alive) { // crosshair: red on a target, with who it is and their health underneath
    const c = fp.target ? '#ff5252' : '#ffffff';
    ctx.globalAlpha = 0.85;
    ring(cx, cy, 9 + fp.kick * 5, c, 2);
    circle(cx, cy, 2, c);
    if (fp.target) { // corner brackets: locked on
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath();
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(cx + sx * 16, cy + sy * 22); ctx.lineTo(cx + sx * 22, cy + sy * 22); ctx.lineTo(cx + sx * 22, cy + sy * 16); }
      ctx.stroke();
      const t = fp.target, max = t.maxHp || PLAYER.maxHp;
      if (t.n) { textStyle(12, '#fff', { bold: true, align: 'center' }); shadowText(t.n, cx, cy + 28, t.c || '#fff'); }
      if (typeof t.hp === 'number') drawBar(cx - 22, cy + (t.n ? 44 : 30), 44, 4, Math.max(0, t.hp) / max, '#ff5252');
    }
    ctx.globalAlpha = 1;
  }
  if (hurt > 0) { // ouch: the edges flash red
    const g = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(255, 0, 0, 0)'); g.addColorStop(1, `rgba(255, 30, 30, ${Math.min(0.55, hurt * 2.5)})`);
    box(0, 0, W, H, g);
  }
  drawRadar(me, blips);
  if (!touchMode && !fp.locked && state === 'mp') {
    textStyle(15, '#fff', { bold: true, align: 'center' });
    shadowText('Click to look around with the mouse (Esc lets it go)', cx, cy + 40, '#fff');
  }
}

// A round radar (top left, under the HUD): you in the middle looking up, everyone else as dots.
function drawRadar(me, blips) {
  const R = 52, x = 22 + R, y = (touchMode ? 150 : 82) + R, range = 900;
  circle(x, y, R, 'rgba(0, 0, 0, 0.45)');
  ring(x, y, R, 'rgba(255, 255, 255, 0.5)', 2);
  ctx.globalAlpha = 0.35; // the way you're looking
  tri(x, y, x - R * 0.6, y - R * 0.95, x + R * 0.6, y - R * 0.95, '#ffffff');
  ctx.globalAlpha = 1;
  for (const b of blips) {
    const dx = b.x - me.x, dy = b.y - me.y, d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) - fp.yaw - Math.PI / 2; // turned so ahead is up
    const r = Math.min(R - 4, d / range * R);
    circle(x + Math.cos(a) * r, y + Math.sin(a) * r, d / range * R > R - 4 ? 2.5 : 3.5, b.color);
  }
  tri(x, y - 6, x - 5, y + 5, x + 5, y + 5, '#ffffff'); // you
}

// A flat map turned so the way you look is up, centred low on the screen: where arrows that
// point from you to somewhere go in first person (the storm warning's arrow, mp/draw.js).
function fpScreen(x, y) {
  const me = mp.me, dx = x - me.x, dy = y - me.y;
  const a = Math.atan2(dy, dx) - fp.yaw - Math.PI / 2, d = Math.hypot(dx, dy);
  return { x: W / 2 + Math.cos(a) * d, y: H * 0.62 + Math.sin(a) * d, s: 1 };
}
