// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Touch screens: two thumbsticks that always sit in the same place, plus aim assist.
//   bottom-left  = move
//   bottom-right = fire. Hold it and you fart at the nearest target (and keep on that
//     target); drag it to choose a direction and it snaps onto any target close to it.
//     Shots are aimed ahead of moving targets so they land. With no target, how far
//     you drag sets how far away you aim (handy for the Fartzooka).
const touch = { move: null, aim: null, look: null, firing: false, lastAim: 0, target: null }; // (look: first person's look finger)
const STICK_DEADZONE = 0.2;  // ignore tiny thumb wobbles
const AUTO_AIM_RANGE = 650;  // the fire stick aims for targets this close
const ASSIST_CONE = 0.45;    // dragging: snap to a target within this angle (~26 degrees) of the drag

// How far (game units) a stick can be pushed: bigger when the phone is held sideways.
const stickR = () => (W > H ? 100 : 62);
const stickGrab = () => stickR() * 2.4; // a touch this close to a stick's centre grabs it

// Where the sticks sit (game units): in from the corners, where thumbs rest comfortably.
function moveStickPos() {
  const r = stickR();
  return W > H ? { x: r + 100, y: H - r - 70 } : { x: r + 70, y: H - r - 110 };
}
function fireStickPos() {
  const m = moveStickPos();
  return { x: W - m.x, y: m.y }; // the mirror image of the move stick
}

// ---------- fingers on the sticks ----------

// A finger touching down at p grabs whichever stick it's closest to (if it's close enough).
// A new finger always takes the stick over: if it still seemed held, that finger's
// lift was never reported, and refusing would leave the stick stuck.
function grabStick(id, p) {
  const m = moveStickPos(), f = fireStickPos();
  const dm = Math.hypot(p.x - m.x, p.y - m.y), df = Math.hypot(p.x - f.x, p.y - f.y);
  const stick = c => ({ id, ox: c.x, oy: c.y, x: p.x, y: p.y });
  if (dm < stickGrab() && dm <= df) touch.move = stick(m);
  else if (df < stickGrab()) { touch.aim = stick(f); touch.firing = false; touch.target = null; }
  else if (fpOn() && p.x > W / 2) touch.look = { id, x: p.x, y: p.y }; // first person: a look finger (view3d/fp.js)
  else return;
  try { cv.setPointerCapture(id); } catch (err) {}
}

function moveStick(id, p) {
  for (const s of [touch.move, touch.aim, touch.look]) if (s && s.id === id) { s.x = p.x; s.y = p.y; } // the centre stays put
}

function releaseStick(id) {
  if (touch.move && touch.move.id === id) touch.move = null;
  if (touch.aim && touch.aim.id === id) { touch.aim = null; touch.firing = false; touch.target = null; }
  if (touch.look && touch.look.id === id) touch.look = null;
}

function resetTouch() {
  touch.move = null; touch.aim = null; touch.look = null; touch.firing = false; touch.target = null;
}

// A stick's position as a vector of length 0..1 (0 inside the dead zone).
function stickVector(s) {
  if (!s) return { x: 0, y: 0, mag: 0 };
  const R = stickR();
  const dx = (s.x - s.ox) / R, dy = (s.y - s.oy) / R;
  const len = Math.hypot(dx, dy), mag = Math.min(1, len);
  if (mag < STICK_DEADZONE) return { x: 0, y: 0, mag: 0 };
  return { x: dx / len * mag, y: dy / len * mag, mag };
}

// ---------- aim assist ----------

// How fast each target is moving, worked out from where it was on earlier frames.
const aimTrack = new WeakMap();
function trackTargets(targets) {
  const now = performance.now() / 1000;
  for (const t of targets) {
    const k = aimTrack.get(t);
    if (!k) { aimTrack.set(t, { x: t.x, y: t.y, vx: 0, vy: 0, at: now }); continue; }
    const dt = now - k.at;
    if (dt < 0.01) continue;
    let vx = (t.x - k.x) / dt, vy = (t.y - k.y) / dt;
    if (Math.hypot(vx, vy) > 1500) { vx = 0; vy = 0; } // jumped (respawned or knocked away): not real speed
    k.vx = k.vx * 0.6 + vx * 0.4; k.vy = k.vy * 0.6 + vy * 0.4; // smoothed
    k.x = t.x; k.y = t.y; k.at = now;
  }
}

// Where to aim so a shot travelling at `speed` meets target t, if it keeps moving the same way.
function leadPoint(px, py, t, speed) {
  const k = aimTrack.get(t) || { vx: 0, vy: 0 };
  let time = Math.min(1, Math.hypot(t.x - px, t.y - py) / speed);
  for (let i = 0; i < 2; i++) { // refine: aiming further ahead means a longer flight
    time = Math.min(1, Math.hypot(t.x + k.vx * time - px, t.y + k.vy * time - py) / speed);
  }
  return { x: t.x + k.vx * time, y: t.y + k.vy * time };
}

// The fire stick, for a player at (px, py). Returns null when it isn't held, otherwise
// { x, y } to aim at. targets: things worth shooting at, as {x, y} (enemies, or other
// players). speed: how fast the current gun's shots fly (for aiming ahead of movers).
function touchAim(px, py, targets, speed = 900) {
  trackTargets(targets);
  if (!touch.aim) { touch.target = null; return null; }
  const s = stickVector(touch.aim);
  const dist = t => Math.hypot(t.x - px, t.y - py);
  // aim help (see aimHelp below): Off aims only where you push; Light only snaps onto targets close by
  const help = aimHelp(), range = help === 'strong' ? AUTO_AIM_RANGE : 420, cone = help === 'strong' ? ASSIST_CONE : ASSIST_CONE / 2;
  const live = help === 'off' ? [] : targets.filter(t => dist(t) < range);
  let best = null;

  if (s.mag > 0) {
    // dragged: the target closest to the direction you're pointing (keeping the current one if it's close)
    const a = Math.atan2(s.y, s.x);
    touch.lastAim = a;
    let bestScore = Infinity;
    for (const t of live) {
      const off = angleGap(Math.atan2(t.y - py, t.x - px), a);
      if (off > cone) continue;
      const score = off + dist(t) / range * 0.3 - (t === touch.target ? 0.15 : 0);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    if (!best) { // nothing that way: aim where the stick points, further the more it's pushed
      touch.target = null;
      const far = 80 + s.mag * 420;
      return { x: px + s.x / s.mag * far, y: py + s.y / s.mag * far };
    }
  } else {
    // held still: stay on the same target while it's in range, otherwise take the nearest
    if (touch.target && live.includes(touch.target)) best = touch.target;
    else for (const t of live) if (!best || dist(t) < dist(best)) best = t;
    if (!best) { // nobody near: keep facing the same way
      touch.target = null;
      return { x: px + Math.cos(touch.lastAim) * 300, y: py + Math.sin(touch.lastAim) * 300 };
    }
  }
  touch.target = best;
  const p = leadPoint(px, py, best, speed);
  touch.lastAim = Math.atan2(p.y - py, p.x - px);
  return p;
}

// ---------- aim help (a setting, kept on this device) ----------
// How much the game helps you aim: 'off' (shots go exactly where you point), 'light' (a small
// nudge onto a target that's right by your aim) or 'strong' (snaps onto targets and aims ahead
// of them). Until you pick, it's Off with a mouse and Strong on a touch screen. H changes it.
const AIM_HELP_KEY = 'fartwars-aim-help', AIM_HELPS = ['off', 'light', 'strong'];
let aimHelpChoice = AIM_HELPS.includes(store.get(AIM_HELP_KEY)) ? store.get(AIM_HELP_KEY) : null;
const aimHelp = () => aimHelpChoice || (touchMode ? 'strong' : 'off');
const aimHelpLabel = () => '🎯 Aim help: ' + { off: 'Off', light: 'Light', strong: 'Strong' }[aimHelp()];
function cycleAimHelp() {
  aimHelpChoice = AIM_HELPS[(AIM_HELPS.indexOf(aimHelp()) + 1) % AIM_HELPS.length];
  store.set(AIM_HELP_KEY, aimHelpChoice);
}
addEventListener('keydown', e => {
  if ((e.key === 'h' || e.key === 'H') && !e.repeat && ['play', 'mp', 'swarm'].includes(state)) {
    cycleAimHelp();
    callout = { text: aimHelpLabel(), t: 1.4 }; // (effects/feel.js)
  }
});

// ---------- drawing ----------

// The two sticks (always shown on touch screens while playing), and a marker on the
// auto-aim target. camX/camY: where the camera is.
// toScreen(x, y): where an arena spot is on screen, if not the 2D camera (camX, camY) (3D Brawl).
function drawTouchControls(camX, camY, toScreen = null) {
  if (!touchMode || !['play', 'mp', 'swarm'].includes(state)) return;
  if (touch.target) { // a spinning crosshair on whoever you're auto-aiming at
    const z = viewZoom(), t = performance.now() / 300;
    const at = toScreen ? toScreen(touch.target.x, touch.target.y)
      : { x: (touch.target.x - camX) * z, y: (touch.target.y - camY) * z, s: z };
    ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(at.x, at.y, Math.max(14, 26 * at.s), t, t + Math.PI * 1.5); ctx.stroke();
  }
  const R = stickR(), gunColor = GUNS[(player && player.gun) || 0].color;
  for (const [s, c, isFire] of [[touch.move, moveStickPos(), false], [touch.aim, fireStickPos(), true]]) {
    const kx = s ? c.x + clamp((s.x - c.x) / R, -1, 1) * R : c.x; // the knob, under the thumb
    const ky = s ? c.y + clamp((s.y - c.y) / R, -1, 1) * R : c.y;
    const color = isFire ? gunColor : '#fff';
    ctx.globalAlpha = s ? 0.5 : 0.3;
    circle(c.x, c.y, R, '#0006');
    ring(c.x, c.y, R, color, 3);
    ctx.globalAlpha = s ? 0.8 : 0.45;
    circle(kx, ky, R * 0.43, color);
    if (isFire) {
      ctx.globalAlpha = s ? 1 : 0.7;
      textStyle(Math.round(R * 0.22), '#111', { bold: true, align: 'center', base: 'middle' });
      ctx.fillText(s && stickVector(s).mag === 0 && touch.target ? 'AUTO' : 'FIRE', kx, ky);
    }
  }
  ctx.globalAlpha = 1;
}
