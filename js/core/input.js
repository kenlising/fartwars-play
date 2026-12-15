// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Keyboard, mouse and taps. The game reads `keys` and `mouse` every frame; taps on buttons
// go to the current screen. Touch screens' thumbsticks and aim assist are in sticks.js.
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
let touchMode = matchMedia('(pointer: coarse)').matches; // switches on at the first touch anyway

addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') e.preventDefault(); // stop Space from scrolling the page
});
addEventListener('keyup', e => {
  keys[e.key.toLowerCase()] = false;
  // Macs don't report other keys being let go while Cmd is held, so they'd stick
  if (e.key === 'Meta') for (const k in keys) keys[k] = false;
});

// Taps and clicks on buttons, by screen. Returns true if the tap was used up
// (otherwise it can fire, or grab a thumbstick on touch screens).
function screenTap(x, y) {
  switch (state) {
    case 'menu': menuTap(x, y); return true;           // screens/menu.js
    case 'mpmenu': mpMenuTap(x, y); return true;       // mp/screens.js
    case 'menu3d': menu3dTap(x, y); return true;       // view3d/play3d.js
    case 'look': lookTap(x, y); return true;           // screens/look.js
    case 'settings': settingsTap(x, y); return true;   // screens/settings.js
    case 'dead': if (canStart()) state = view3dMode ? 'menu3d' : 'menu'; return true;
    case 'mp': return mpTap(x, y);                     // mp/screens.js
    case 'play': return classicTap(x, y);              // classic/hud.js
    case 'swarm': return swarmTap(x, y);               // swarm/draw.js
  }
  return false;
}

cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  const p = eventToGame(e);
  const isMouse = e.pointerType === 'mouse';
  touchMode = !isMouse;
  if (isMouse && fp.locked) { // first person, mouse grabbed: buttons fire and use skills, nothing to tap (view3d/fp.js)
    if (e.button === 2) requestSkill(); else if (e.button === 0) mouse.down = true;
    return;
  }
  if (isMouse) {
    mouse.x = p.x; mouse.y = p.y;
    if (e.button === 2) { requestSkill(); return; } // right-click: animal skill (skills/skills.js)
    if (e.button !== 0) return;
  }
  if (screenTap(p.x, p.y)) return;
  if (isMouse) { mouse.down = true; try { cv.setPointerCapture(e.pointerId); } catch (err) {} } // hear the release even outside the window
  else grabStick(e.pointerId, p);
});

addEventListener('pointermove', e => {
  const p = eventToGame(e);
  if (e.pointerType === 'mouse') {
    mouse.x = p.x; mouse.y = p.y;
    if (!(e.buttons & 1)) mouse.down = false; // the button was let go somewhere we didn't hear about
  } else moveStick(e.pointerId, p);
});

function endPointer(e) {
  if (e.pointerType !== 'mouse') return releaseStick(e.pointerId);
  if (e.button === 0 || e.type === 'pointercancel') mouse.down = false;
}
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
cv.addEventListener('lostpointercapture', e => { if (e.pointerType !== 'mouse') releaseStick(e.pointerId); });
// Last fingers off the screen: let go of both sticks, even if a lift went unreported
// (edge swipes, notifications and system gestures can swallow one).
addEventListener('touchend', e => { if (!e.touches.length) resetTouch(); }, { passive: true });
addEventListener('touchcancel', e => { if (!e.touches.length) resetTouch(); }, { passive: true });
// Switching to another window or app: let-gos happen there and we never hear them.
addEventListener('blur', () => releaseAll());
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
cv.addEventListener('contextmenu', e => e.preventDefault());

// The mouse wheel switches to your next (or previous) gun (not too fast: one step per notch).
let wheelAt = 0;
cv.addEventListener('wheel', e => {
  if (!['play', 'mp', 'swarm'].includes(state) || !player || !player.owned) return;
  e.preventDefault();
  if (performance.now() - wheelAt < 120) return;
  wheelAt = performance.now();
  const n = GUNS.length, dir = Math.sign(e.deltaY) || 1;
  for (let i = 1; i < n; i++) {
    const g = ((player.gun + dir * i) % n + n) % n;
    if (player.owned[g]) { switchGun(g); break; }
  }
}, { passive: false });

// Lets go of everything (when a screen changes, so nothing keeps firing or walking).
function releaseAll() {
  resetTouch();
  mouse.down = false;
  for (const k in keys) keys[k] = false;
}

// Asks a question in a browser pop-up (null if cancelled or blocked). Anything held
// when it opened is let go, because the pop-up swallows the release.
function askText(question, answer = '') {
  let v = null;
  try { v = prompt(question, answer); } catch (e) {}
  releaseAll();
  return v;
}

// Movement direction from WASD and/or the left thumbstick (length up to 1).
function moveInput() {
  const s = stickVector(touch.move);
  let x = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0) + s.x;
  let y = (keys['s'] ? 1 : 0) - (keys['w'] ? 1 : 0) + s.y;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return fpOn() ? fpMove(x, y) : { x, y }; // first person: forwards is the way you look (view3d/fp.js)
}
