// Keyboard, mouse and touch input, read by the game every frame.
//
// Touch screens get two thumbsticks that always sit in the same place:
//   bottom-left  = move
//   bottom-right = fire. Hold it and you fart at the nearest target (and keep on that
//     target); drag it to choose a direction and it snaps onto any target close to it.
//     Shots are aimed ahead of moving targets so they land. With no target, how far
//     you drag sets how far away you aim (handy for the Fartzooka).
// Tapping a gun slot switches guns; tapping the sound label mutes; the round button
// above the fire stick uses your animal's skill (skills.js).
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
const touch = { move: null, aim: null, firing: false, lastAim: 0, target: null };
const STICK_DEADZONE = 0.2;  // ignore tiny thumb wobbles
// How far (game units) a stick can be pushed: bigger when the phone is held sideways.
const stickR = () => (W > H ? 100 : 62);
const stickGrab = () => stickR() * 2.4; // a touch this close to a stick's centre grabs it
const AUTO_AIM_RANGE = 650;  // the fire stick aims for targets this close
const ASSIST_CONE = 0.45;    // dragging: snap to a target within this angle (~26 degrees) of the drag

// Where the sticks sit (game units): in from the corners, where thumbs rest comfortably.
function moveStickPos() {
  const r = stickR();
  return W > H ? { x: r + 100, y: H - r - 70 } : { x: r + 70, y: H - r - 110 };
}
function fireStickPos() {
  const m = moveStickPos();
  return { x: W - m.x, y: m.y }; // the mirror image of the move stick
}
let touchMode = matchMedia('(pointer: coarse)').matches; // switches on at the first touch anyway

addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') e.preventDefault(); // stop Space from scrolling the page
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  const p = eventToGame(e);

  const isMouse = e.pointerType === 'mouse';
  touchMode = !isMouse;
  if (isMouse) {
    mouse.x = p.x; mouse.y = p.y;
    if (e.button === 2) { requestSkill(); return; } // right-click: animal skill (skills.js)
    if (e.button !== 0) return;
  }

  // menus and buttons first
  if (state === 'menu') { menuTap(p.x, p.y); return; }
  if (state === 'mpmenu') { mpMenuTap(p.x, p.y); return; }
  if (state === 'look') { lookTap(p.x, p.y); return; }
  if (state === 'dead') { if (canStart()) state = 'menu'; return; }
  if (state === 'mp' && mpTap(p.x, p.y)) return;
  if (state === 'play' && paused) { if (inside(p.x, p.y, soundRect())) sfx.toggleMute(); else setPaused(false); return; }
  if (state === 'play' && hudTap(p.x, p.y)) return;

  if (isMouse) { mouse.down = true; return; }

  // grab whichever stick the touch is closest to (if it's close enough)
  const m = moveStickPos(), f = fireStickPos();
  const dm = Math.hypot(p.x - m.x, p.y - m.y), df = Math.hypot(p.x - f.x, p.y - f.y);
  const stick = c => ({ id: e.pointerId, ox: c.x, oy: c.y, x: p.x, y: p.y });
  const grab = stickGrab();
  if (!touch.move && dm < grab && dm <= df) touch.move = stick(m);
  else if (!touch.aim && df < grab) touch.aim = stick(f);
  else return;
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
});

addEventListener('pointermove', e => {
  const p = eventToGame(e);
  if (e.pointerType === 'mouse') { mouse.x = p.x; mouse.y = p.y; return; }
  for (const s of [touch.move, touch.aim]) {
    if (s && s.id === e.pointerId) { s.x = p.x; s.y = p.y; } // the stick's centre stays put
  }
});

function endPointer(e) {
  if (e.pointerType === 'mouse') { if (e.button === 0 || e.type === 'pointercancel') mouse.down = false; return; }
  if (touch.move && touch.move.id === e.pointerId) touch.move = null;
  if (touch.aim && touch.aim.id === e.pointerId) { touch.aim = null; touch.firing = false; touch.target = null; }
}
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
cv.addEventListener('contextmenu', e => e.preventDefault());

function resetTouch() {
  touch.move = null; touch.aim = null; touch.firing = false; touch.target = null;
}

// Stick position as a vector of length 0..1 (0 inside the dead zone).
function stickVector(s) {
  if (!s) return { x: 0, y: 0, mag: 0 };
  const R = stickR();
  const dx = (s.x - s.ox) / R, dy = (s.y - s.oy) / R;
  const mag = Math.min(1, Math.hypot(dx, dy));
  if (mag < STICK_DEADZONE) return { x: 0, y: 0, mag: 0 };
  const len = Math.hypot(dx, dy);
  return { x: dx / len * mag, y: dy / len * mag, mag };
}

// Movement direction from WASD and/or the left stick (length up to 1).
function moveInput() {
  let x = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);
  let y = (keys['s'] ? 1 : 0) - (keys['w'] ? 1 : 0);
  const s = stickVector(touch.move);
  x += s.x; y += s.y;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y };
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
    const x = t.x + k.vx * time, y = t.y + k.vy * time;
    time = Math.min(1, Math.hypot(x - px, y - py) / speed);
  }
  return { x: t.x + k.vx * time, y: t.y + k.vy * time };
}

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// The fire stick, for a player at (px, py). Returns null when it isn't held, otherwise
// { x, y } to aim at. targets: things worth shooting at, as {x, y} (enemies, or other
// players). speed: how fast the current gun's shots fly (for aiming ahead of movers).
function touchAim(px, py, targets, speed = 900) {
  trackTargets(targets);
  if (!touch.aim) { touch.target = null; return null; }
  const s = stickVector(touch.aim);
  const dist = t => Math.hypot(t.x - px, t.y - py);
  const live = targets.filter(t => dist(t) < AUTO_AIM_RANGE);
  let best = null;

  if (s.mag > 0) {
    // dragged: the target closest to the direction you're pointing (keeping the current one if it's close)
    const a = Math.atan2(s.y, s.x);
    touch.lastAim = a;
    let bestScore = Infinity;
    for (const t of live) {
      const off = angleGap(Math.atan2(t.y - py, t.x - px), a);
      if (off > ASSIST_CONE) continue;
      const score = off + dist(t) / AUTO_AIM_RANGE * 0.3 - (t === touch.target ? 0.15 : 0);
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

// Classic: aim and fire with the fire stick.
function updateTouchAim() {
  const a = touchAim(player.x, player.y, enemies, GUNS[player.gun].speed);
  touch.firing = !!a;
  if (a) { mouse.x = (a.x - cam.x) * viewZoom(); mouse.y = (a.y - cam.y) * viewZoom(); } // the mouse is in screen units
}

// The two sticks (always shown on touch screens), and a marker on the auto-aim target.
// camX/camY: where the camera is (multiplayer scrolls; Classic doesn't).
function drawTouchControls(camX = 0, camY = 0) {
  if (!touchMode || (state !== 'play' && state !== 'mp')) return;
  if (touch.target) { // crosshair on whoever you're auto-aiming at
    const z = viewZoom(), x = (touch.target.x - camX) * z, y = (touch.target.y - camY) * z, t = performance.now() / 300;
    ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 26 * z, t, t + Math.PI * 1.5); ctx.stroke();
  }
  for (const [s, c, isFire] of [[touch.move, moveStickPos(), false], [touch.aim, fireStickPos(), true]]) {
    const v = stickVector(s);
    const R = stickR();
    const kx = s ? c.x + Math.max(-1, Math.min(1, (s.x - c.x) / R)) * R : c.x;
    const ky = s ? c.y + Math.max(-1, Math.min(1, (s.y - c.y) / R)) * R : c.y;
    ctx.globalAlpha = s ? 0.5 : 0.3;
    ctx.fillStyle = '#0006';
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isFire ? GUNS[player.gun].color : '#fff'; ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = s ? 0.8 : 0.45;
    ctx.fillStyle = isFire ? GUNS[player.gun].color : '#fff';
    ctx.beginPath(); ctx.arc(kx, ky, R * 0.43, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = s ? 1 : 0.7;
    ctx.fillStyle = '#111'; ctx.font = `bold ${Math.round(R * 0.22)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (isFire) ctx.fillText(s && v.mag === 0 && touch.target ? 'AUTO' : 'FIRE', kx, ky);
  }
  ctx.globalAlpha = 1;
}
