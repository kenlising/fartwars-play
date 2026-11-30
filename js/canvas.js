// Canvas setup: the drawing surface fills the whole window.
//
// The game works in "game units" (W x H). On big screens 1 game unit = 1 CSS pixel.
// On small screens (phones) everything is shrunk by SCALE so the play area is at
// least MIN_SIZE game units in its shortest direction, which keeps the game
// playable instead of everything being huge. DPR draws at the screen's real
// pixel density so it stays sharp on phones.
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const MIN_SIZE = 520;
let W, H, SCALE = 1, DPR = 1;

function resize() {
  const cw = innerWidth, ch = innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  SCALE = Math.min(1, Math.min(cw, ch) / MIN_SIZE);
  W = cw / SCALE;
  H = ch / SCALE;
  cv.width = Math.round(cw * DPR);
  cv.height = Math.round(ch * DPR);
  cv.style.width = cw + 'px';
  cv.style.height = ch + 'px';
}
addEventListener('resize', resize);
resize();

// Phones held sideways show the arena a bit closer (zoomed in), so your animal is easier
// to see; buttons and the HUD stay the same size. viewW/viewH: how much of the arena fits.
const viewZoom = () => (W > H && SCALE < 1 ? 1.3 : 1);
const viewW = () => W / viewZoom();
const viewH = () => H / viewZoom();

// Call at the start of every frame so drawing happens in game units.
function applyViewTransform() {
  ctx.setTransform(DPR * SCALE, 0, 0, DPR * SCALE, 0, 0);
}

// Converts a mouse/touch event position into game units.
function eventToGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / SCALE, y: (e.clientY - r.top) / SCALE };
}
