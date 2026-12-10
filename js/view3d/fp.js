// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// First person: looking around, moving the way you look, and aiming down the middle of the screen.
//
// The rules are still flat (2D). Looking around only turns one angle, fp.yaw: the way you
// face on the map. You aim where you look, so your shots go straight out from the middle.
//   Mouse: point at things with the mouse pointer and click to shoot; push it to a screen edge to
//          turn. Or press L for mouse-look: the mouse turns you and you shoot where the crosshair is
//          (Esc lets go).
//   Keys:  WASD walk and strafe the way you look, ← → turn
//   Touch: left stick walks the way you look; drag a finger on the right half of the screen to
//          look round; the fire stick fires (and turns, gently or fast by how far you push)
//
// fpUpdate(dt, me, targets, gunSpeed) each frame -> { aim, x, y }: the aim angle and the
// spot you aim at. A target right by the crosshair gets a gentle nudge (more on phones),
// which also tells a Fartzooka rocket how far to fly.
const fp = {
  yaw: -Math.PI / 2,   // the way you look (starts facing up the map)
  pitch: -0.12,        // looking up (+) or down (-): only the view and how far you aim, the rules stay flat
  lookY: 0,            // mouse movement up and down since last frame (pixels)
  look: 0,             // mouse movement since last frame (pixels)
  kick: 0,             // the gun's recoil (1 just after a shot, back to 0)
  locked: false,       // is the mouse grabbed?
  unlockedAt: -1e9,    // when it was let go (Esc lets it go and may also count as a key press)
  target: null,        // the player or enemy the crosshair is on
};
const FP_SENSITIVITY = 0.0032; // radians per pixel of mouse movement
const FP_TURN_SPEED = 2.8;     // radians a second, turning with the keys (or holding the right thumb at the stick's edge)
const FP_TOUCH_SENSITIVITY = 0.012; // phones: radians of turn for each unit a look finger drags
const FP_KEY_TURN = { slow: 1.2, fast: 3.9, rampUp: 0.35 }; // ← →: radians a second, from a tap to holding for rampUp seconds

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

// L: mouse-look on or off (first person, with a mouse).
addEventListener('keydown', e => {
  if ((e.key === 'l' || e.key === 'L') && !e.repeat && fpOn() && !touchMode) { if (fp.locked) fpUnlock(); else if (fpWantsLock()) fpLock(); }
});

// Esc pressed just as the mouse was let go: that press was for the mouse, not for leaving.
const fpJustUnlocked = () => fp.locked || performance.now() - fp.unlockedAt < 400;

document.addEventListener('mousemove', e => { if (fp.locked) { fp.look += e.movementX || 0; fp.lookY += e.movementY || 0; } });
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
  // Two ways to aim with a mouse:
  //   mouse grabbed (click once): move the mouse to look around; you shoot where the crosshair is
  //   mouse not grabbed (Esc, or the browser won't allow it): point at things with the mouse
  //     pointer and click; the view only turns when you push the pointer right to an edge
  const free = !touchMode && !fp.locked;
  let want = fp.look * FP_SENSITIVITY;
  fp.look = 0;
  // ← →: a quick tap turns a little (easy to line up a shot); holding speeds up (quick to spin round)
  const keyDir = (keys['arrowright'] ? 1 : 0) - (keys['arrowleft'] ? 1 : 0);
  fp.keyHold = keyDir ? (fp.keyHold || 0) + dt : 0;
  want += keyDir * (FP_KEY_TURN.slow + (FP_KEY_TURN.fast - FP_KEY_TURN.slow) * Math.min(1, fp.keyHold / FP_KEY_TURN.rampUp)) * dt;
  if (touchMode) {
    // phones: a finger dragged on the right half of the screen (off the buttons) turns you like a
    // mouse (a small drag is a small turn), while the other thumb walks
    if (touch.look) {
      if (touch.look.lx !== undefined) want += (touch.look.x - touch.look.lx) * FP_TOUCH_SENSITIVITY;
      if (touch.look.ly !== undefined) fp.lookY += (touch.look.y - touch.look.ly) * FP_TOUCH_SENSITIVITY / FP_SENSITIVITY; // (and up and down)
      touch.look.lx = touch.look.x; touch.look.ly = touch.look.y;
    }
    // ...and the fire stick turns by how far you push it sideways, squared: a small push turns
    // gently, a full push turns fast. Holding it fires.
    if (touch.aim) { const v = stickVector(touch.aim); want += Math.sign(v.x) * v.x * v.x * FP_TURN_SPEED * dt; }
  } else if (free) {
    const off = (mouse.x - W / 2) / (W / 2);
    if (Math.abs(off) > 0.85) want += Math.sign(off) * (Math.abs(off) - 0.85) / 0.15 * FP_TURN_SPEED * 0.7 * dt;
  }
  // where the aim line points: straight ahead, or (pointer aiming) through the mouse pointer
  const lineOf = () => fp.yaw + (free ? view3d.screenAngle(mouse.x) : 0);
  // aim friction: while you're on someone, turning TOWARDS them is a bit slower, so you don't
  // swing past; turning away is never held back
  let turn = want;
  if (fp.target && want) {
    const towards = Math.sign(want) === Math.sign(Math.atan2(Math.sin(Math.atan2(fp.target.y - me.y, fp.target.x - me.x) - lineOf()),
                                                               Math.cos(Math.atan2(fp.target.y - me.y, fp.target.x - me.x) - lineOf())));
    if (towards) turn *= 0.6;
  }
  fp.yaw = Math.atan2(Math.sin(fp.yaw + turn), Math.cos(fp.yaw + turn));
  fp.kick = Math.max(0, fp.kick - dt * 6);
  const line = lineOf();

  // aiming: along the aim line, snapped onto a target near it (and ahead of it if it's moving).
  // "Near" is generous, and more so the closer they are (as they look bigger): about 12 degrees
  // either side at a normal distance with a mouse, 17 on phones.
  // (aim help Off: no snapping at all, your shots go exactly along the aim line; Light: only very
  // close to it. See aimHelp in core/sticks.js.)
  trackTargets(targets);
  const help = aimHelp(), wide = help === 'light' ? 0.45 : 1;
  let best = null, bestScore = Infinity;
  for (const t of help === 'off' ? [] : targets) {
    const d = Math.hypot(t.x - me.x, t.y - me.y);
    if (d > 950) continue;
    const cone = (Math.atan2(touchMode ? 64 : 46, d) + (touchMode ? 0.08 : 0.05) + (t === fp.target ? 0.04 : 0)) * wide; // (stickier once locked)
    const gap = angleGap(Math.atan2(t.y - me.y, t.x - me.x), line);
    const score = gap / cone + d / 2000; // closest to the aim line first, then nearest
    if (gap < cone && score < bestScore) { best = t; bestScore = score; }
  }
  // turning away hard enough lets go of a target straight away
  if (best && want && Math.abs(want) > 0.01) {
    const a = Math.atan2(best.y - me.y, best.x - me.x), off = Math.atan2(Math.sin(a - line), Math.cos(a - line));
    if (Math.sign(off) !== Math.sign(want) && Math.abs(off) > 0.05) best = null;
  }
  fp.target = best;
  // looking up and down: mouse-look and a phone's look finger tilt the view; pointing with the mouse,
  // it tips down by itself when you're up high, so you can see who's below
  if (fp.locked || touchMode) fp.pitch = clamp(fp.pitch - fp.lookY * FP_SENSITIVITY, -0.8, 0.3);
  else fp.pitch += ((me.up ? -0.32 : -0.12) - fp.pitch) * Math.min(1, dt * 4);
  fp.lookY = 0;
  // how far you're aiming: the ground spot under the crosshair (the mouse pointer when pointing),
  // which tells a Fartzooka rocket or a carrot how far to go
  const spot = view3d.pick(free ? mouse.x : W / 2, free ? mouse.y : H / 2);
  const reach = clamp(Math.hypot(spot.x - me.x, spot.y - me.y) || 600, 40, 1200);
  let aim = line, x = me.x + Math.cos(line) * reach, y = me.y + Math.sin(line) * reach;
  if (best) {
    const p = leadPoint(me.x, me.y, best, gunSpeed);
    aim = Math.atan2(p.y - me.y, p.x - me.x); x = p.x; y = p.y;
    // aim pull (phones only): the view drifts gently onto someone right by the crosshair, unless
    // you're turning away. (With a mouse your shots snap onto them anyway, and a view that keeps
    // following a dodging target wobbles about and makes aiming harder.)
    const off = Math.atan2(Math.sin(aim - line), Math.cos(aim - line));
    if (touchMode && help === 'strong' && Math.abs(off) < 0.12 && (!want || Math.sign(want) === Math.sign(off))) fp.yaw = turnToward(fp.yaw, fp.yaw + off, dt, 0.9);
  }
  fp.aimAt = { x, y, free }; // (where the crosshair goes: drawFpOverlay)
  return { aim, x, y };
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
  // the crosshair goes where your shots go: on the mouse pointer when you point to aim, otherwise
  // on the aim line at gun height (a little below the middle: shots fly at gun height, not eye height)
  // (the crosshair is on the spot you're aiming at: the middle of the view, or the mouse pointer.
  // It stays still when you lock onto someone: the brackets show who.)
  let cx = W / 2, cy = H / 2;
  if (fp.aimAt && fp.aimAt.free) { cx = mouse.x; cy = mouse.y; }
  if (me.alive) {
    const c = fp.target ? '#ff5252' : '#ffffff';
    ctx.globalAlpha = 0.9;
    ring(cx, cy, 9 + fp.kick * 5, c, 2);
    circle(cx, cy, 2, c);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // little ticks, easy to see on any background
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(cx + dx * 13, cy + dy * 13); ctx.lineTo(cx + dx * 19, cy + dy * 19); ctx.stroke();
    }
    const t = fp.target;
    if (t) { // locked on: brackets round them, with who it is and their health underneath
      const at = view3d.toScreen(t.x, t.y, view3d.aimHeight + 10);
      if (!at.behind) {
        const s = Math.max(16, (t.r || PLAYER.radius) * MODEL_SCALE * 1.5 * at.s) * (1 + 0.08 * Math.sin(performance.now() / 120)); // (pulsing)
        ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath();
        for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          ctx.moveTo(at.x + sx * s * 0.6, at.y + sy * s); ctx.lineTo(at.x + sx * s, at.y + sy * s); ctx.lineTo(at.x + sx * s, at.y + sy * s * 0.6);
        }
        ctx.stroke();
        const max = t.maxHp || PLAYER.maxHp;
        if (t.n) { textStyle(12, '#fff', { bold: true, align: 'center' }); shadowText(t.n, at.x, at.y + s + 4, t.c || '#fff'); }
        if (typeof t.hp === 'number') drawBar(at.x - 22, at.y + s + (t.n ? 20 : 6), 44, 4, Math.max(0, t.hp) / max, '#ff5252');
      }
    }
    ctx.globalAlpha = 1;
  }
  if (view3d.inGas) { // standing in a fart cloud: the whole view goes green (view.js leaves the puff itself out)
    ctx.globalAlpha = 0.22 + 0.06 * Math.sin(performance.now() / 300);
    box(0, 0, W, H, '#8fb03a');
    ctx.globalAlpha = 1;
  }
  if (hurt > 0) { // ouch: the edges flash red
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(255, 0, 0, 0)'); g.addColorStop(1, `rgba(255, 30, 30, ${Math.min(0.55, hurt * 2.5)})`);
    box(0, 0, W, H, g);
  }
  drawRadar(me, blips);
  if (!touchMode && !fp.locked) {
    textStyle(13, '#fff', { bold: true, align: 'center' });
    shadowText('Point and click to shoot · push to an edge (or ← →) to turn · L: mouse-look', W / 2, H - (touchMode ? 250 : 92), '#fff');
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
