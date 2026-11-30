// Keyboard, mouse and touch input, read by the game every frame.
//
// Touch uses two floating thumbsticks:
//   left half of the screen  = move (put your thumb down anywhere and drag)
//   right half of the screen = aim, and fart while you hold it past the centre.
//     How far you push sets how far away you aim (handy for the Fartzooka).
// Tapping a gun slot switches guns; tapping the sound label mutes; the round button
// above the gas gauge uses your animal's skill (skills.js).
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
const touch = { move: null, aim: null, firing: false };
const STICK_R = 60;          // how far (game units) a stick can be pushed
const STICK_DEADZONE = 0.2;  // ignore tiny thumb wobbles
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
  if (state === 'play' && hudTap(p.x, p.y)) return;

  if (isMouse) { mouse.down = true; return; }

  const stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
  if (p.x < W / 2) { if (!touch.move) touch.move = stick; }
  else if (!touch.aim) touch.aim = stick;
  try { cv.setPointerCapture(e.pointerId); } catch (err) {}
});

addEventListener('pointermove', e => {
  const p = eventToGame(e);
  if (e.pointerType === 'mouse') { mouse.x = p.x; mouse.y = p.y; return; }
  for (const s of [touch.move, touch.aim]) {
    if (s && s.id === e.pointerId) {
      s.x = p.x; s.y = p.y;
      // if the thumb slides past the edge, drag the stick's centre along with it
      const dx = s.x - s.ox, dy = s.y - s.oy, len = Math.hypot(dx, dy);
      if (len > STICK_R) { s.ox = s.x - dx / len * STICK_R; s.oy = s.y - dy / len * STICK_R; }
    }
  }
});

function endPointer(e) {
  if (e.pointerType === 'mouse') { if (e.button === 0 || e.type === 'pointercancel') mouse.down = false; return; }
  if (touch.move && touch.move.id === e.pointerId) touch.move = null;
  if (touch.aim && touch.aim.id === e.pointerId) { touch.aim = null; touch.firing = false; }
}
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
cv.addEventListener('contextmenu', e => e.preventDefault());

function resetTouch() {
  touch.move = null; touch.aim = null; touch.firing = false;
}

// Stick position as a vector of length 0..1 (0 inside the dead zone).
function stickVector(s) {
  if (!s) return { x: 0, y: 0, mag: 0 };
  const dx = (s.x - s.ox) / STICK_R, dy = (s.y - s.oy) / STICK_R;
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

// Right stick: point the aim where the stick points, and fire while it's pushed.
function updateTouchAim() {
  const s = stickVector(touch.aim);
  touch.firing = s.mag > 0;
  if (s.mag > 0) {
    const dist = 80 + s.mag * 420; // push further = aim further away
    mouse.x = player.x + s.x / s.mag * dist;
    mouse.y = player.y + s.y / s.mag * dist;
  }
}

function drawTouchControls() {
  if (!touchMode || (state !== 'play' && state !== 'mp')) return;
  for (const s of [touch.move, touch.aim]) {
    if (!s) continue;
    const v = stickVector(s);
    const kx = s.ox + Math.max(-1, Math.min(1, (s.x - s.ox) / STICK_R)) * STICK_R;
    const ky = s.oy + Math.max(-1, Math.min(1, (s.y - s.oy) / STICK_R)) * STICK_R;
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(s.ox, s.oy, STICK_R, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = s === touch.aim && v.mag > 0 ? GUNS[player.gun].color : '#fff';
    ctx.beginPath(); ctx.arc(kx, ky, 24, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
