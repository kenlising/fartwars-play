// Keyboard, mouse and taps. The game reads `keys` and `mouse` every frame; taps on buttons
// go to the current screen. Touch screens' thumbsticks and aim assist are in sticks.js.
const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };
let touchMode = matchMedia('(pointer: coarse)').matches; // switches on at the first touch anyway

addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') e.preventDefault(); // stop Space from scrolling the page
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

// Taps and clicks on buttons, by screen. Returns true if the tap was used up
// (otherwise it can fire, or grab a thumbstick on touch screens).
function screenTap(x, y) {
  switch (state) {
    case 'menu': menuTap(x, y); return true;           // screens/menu.js
    case 'mpmenu': mpMenuTap(x, y); return true;       // mp/screens.js
    case 'look': lookTap(x, y); return true;           // screens/look.js
    case 'dead': if (canStart()) state = 'menu'; return true;
    case 'mp': return mpTap(x, y);                     // mp/screens.js
    case 'play': return classicTap(x, y);              // classic/hud.js
  }
  return false;
}

cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  const p = eventToGame(e);
  const isMouse = e.pointerType === 'mouse';
  touchMode = !isMouse;
  if (isMouse) {
    mouse.x = p.x; mouse.y = p.y;
    if (e.button === 2) { requestSkill(); return; } // right-click: animal skill (skills/skills.js)
    if (e.button !== 0) return;
  }
  if (screenTap(p.x, p.y)) return;
  if (isMouse) mouse.down = true;
  else grabStick(e.pointerId, p);
});

addEventListener('pointermove', e => {
  const p = eventToGame(e);
  if (e.pointerType === 'mouse') { mouse.x = p.x; mouse.y = p.y; }
  else moveStick(e.pointerId, p);
});

function endPointer(e) {
  if (e.pointerType !== 'mouse') return releaseStick(e.pointerId);
  if (e.button === 0 || e.type === 'pointercancel') mouse.down = false;
}
addEventListener('pointerup', endPointer);
addEventListener('pointercancel', endPointer);
cv.addEventListener('contextmenu', e => e.preventDefault());

// Lets go of everything (when a screen changes, so nothing keeps firing or walking).
function releaseAll() {
  resetTouch();
  mouse.down = false;
}

// Movement direction from WASD and/or the left thumbstick (length up to 1).
function moveInput() {
  const s = stickVector(touch.move);
  let x = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0) + s.x;
  let y = (keys['s'] ? 1 : 0) - (keys['w'] ? 1 : 0) + s.y;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y };
}
