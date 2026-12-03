// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Bean Swarm: the foods that attack you. How they look, the formation they line up in,
// and the curved paths they fly (in, diving at you, and back to their place).
// Settings: SWARM in config.js. The game itself: swarm/game.js.

// ---------- curved paths ----------
// A path is a curve through 4 points (a cubic Bézier). The last point can be a function,
// so a foe flying home ends exactly on its place in the swaying formation.

const bezier = (a, b, c, d, t) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
const endOf = p => (typeof p.to === 'function' ? p.to() : p.to);

function makePath(from, c1, c2, to) {
  const end = typeof to === 'function' ? to() : to;
  const len = Math.hypot(c1.x - from.x, c1.y - from.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(end.x - c2.x, end.y - c2.y);
  return { from, c1, c2, to, t: 0, len: Math.max(1, len * 0.85) };
}

// Moves foe f `dist` along its path. Returns true at the end.
function followPath(f, dist) {
  const p = f.path, end = endOf(p);
  p.t = Math.min(1, p.t + dist / p.len);
  const x = bezier(p.from.x, p.c1.x, p.c2.x, end.x, p.t), y = bezier(p.from.y, p.c1.y, p.c2.y, end.y, p.t);
  if (x !== f.x || y !== f.y) f.ang = Math.atan2(y - f.y, x - f.x);
  f.x = x; f.y = y;
  return p.t >= 1;
}

// ---------- the formation ----------

const shipY = () => H - (touchMode ? (W > H ? 80 : 190) : 70);
const swarmCols = () => clamp(Math.floor((W - 60) / SWARM.gapX), 5, SWARM.maxCols);
// rows squeeze together on short screens (phones held sideways) to leave room to dodge
const rowGap = () => clamp((shipY() - 190 - formTop()) / (SWARM.foes.length - 1), 24, SWARM.gapY);
// below the HUD; higher on short screens (phones held sideways), lower on narrow ones (the HUD spans the width)
const formTop = () => (W < 640 ? 110 : H < 500 ? 70 : SWARM.top);

// Where foe f's place in the formation is right now (the whole formation sways).
// Columns squeeze in if the screen gets narrower mid-wave (a phone turned upright).
function slotPos(f, time) {
  const gap = Math.min(SWARM.gapX, (W - 50) / Math.max(1, f.cols - 1)), span = (f.cols - 1) * gap;
  const sway = clamp((W - span) / 2 - 25, 0, SWARM.sway);
  return { x: W / 2 - span / 2 + f.col * gap + Math.sin(time * 0.7) * sway, y: formTop() + f.row * rowGap() };
}

// A new wave's foes, waiting to fly in group by group (one row each, the toughest last).
function newFormation() {
  const cols = swarmCols(), list = [];
  SWARM.foes.forEach((type, row) => {
    const group = SWARM.foes.length - 1 - row;  // the bottom row comes in first
    for (let col = 0; col < cols; col++) {
      list.push({ ...type, maxHp: type.hp, row, col, cols, x: -100, y: -100, ang: Math.PI / 2,
                  mode: 'wait', wait: group * 1.5 + col * 0.11, side: group % 2 ? 1 : -1, flash: 0, blobs: 0 });
    }
  });
  return list;
}

// ---------- flying in, diving, flying home ----------

// Flying in: from low on one side, a big swoop across the screen and up to its place.
function enterPath(f, time) {
  const from = { x: f.side < 0 ? -40 : W + 40, y: H * 0.62 };
  return makePath(from, { x: W / 2, y: H * 0.95 }, { x: W / 2 - f.side * W * 0.2, y: 30 }, () => slotPos(f, time()));
}

// Diving: out of line with a little loop, down at the ship, and off the bottom.
function divePath(f, targetX) {
  const s = f.x < targetX ? -1 : 1; // loop away from the ship first
  return makePath({ x: f.x, y: f.y }, { x: f.x + s * 90, y: f.y - 70 },
                  { x: targetX + s * 140, y: H * 0.55 }, { x: targetX - s * 120, y: H + 60 });
}

// Back home: from above the top of the screen, down into its place.
function returnPath(f, time) {
  const home = slotPos(f, time());
  return makePath({ x: home.x, y: -40 }, { x: home.x, y: 20 }, { x: home.x, y: home.y - 60 }, () => slotPos(f, time()));
}

// ---------- the look ----------

// Angry little eyes on any foe (size r).
function angryEyes(r) {
  for (const s of [-1, 1]) {
    circle(s * r * 0.35, -r * 0.1, r * 0.24, '#fff');
    circle(s * r * 0.32, -r * 0.05, r * 0.12, '#111');
    ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1.5, r * 0.1);
    ctx.beginPath(); ctx.moveTo(s * r * 0.62, -r * 0.42); ctx.lineTo(s * r * 0.12, -r * 0.22); ctx.stroke();
  }
}

const FOE_ART = {
  bean(r) {
    ellipse(0, 0, r * 1.05, r * 0.82, '#9a5b2e');
    ellipse(-r * 0.3, -r * 0.35, r * 0.35, r * 0.15, '#c48552', -0.4); // shine
    angryEyes(r);
  },
  chili(r) {
    ellipse(0, r * 0.15, r * 0.7, r * 1.1, '#d63a2a');
    ellipse(-r * 0.25, -r * 0.1, r * 0.18, r * 0.5, '#f0705e');
    box(-r * 0.12, -r * 1.25, r * 0.24, r * 0.4, '#3d8b37');  // stalk
    ellipse(0, -r * 0.88, r * 0.55, r * 0.2, '#4caf50');       // cap
    angryEyes(r * 0.85);
  },
  broc(r, f) {
    const head = f.hp < f.maxHp ? '#b5b33a' : '#3fa34d';      // goes yellow once hit
    box(-r * 0.25, r * 0.2, r * 0.5, r * 0.8, '#9ccc65');      // stalk
    for (const [x, y, s] of [[-0.55, -0.1, 0.5], [0.55, -0.1, 0.5], [0, -0.45, 0.55], [-0.3, 0.2, 0.45], [0.3, 0.2, 0.45]]) {
      circle(x * r, y * r, s * r, head);
    }
    angryEyes(r * 0.9);
  },
};

function drawFoe(f, time) {
  ctx.save();
  ctx.translate(f.x, f.y);
  const flying = f.mode === 'dive' || f.mode === 'enter' || f.mode === 'return';
  if (flying) ctx.rotate(f.ang - Math.PI / 2);                 // nose first while flying
  const flap = 1 + 0.08 * Math.sin(time * 10 + f.col);        // a little wiggle
  ctx.scale(flap, 2 - flap);
  FOE_ART[f.kind](f.r, f);
  if (f.flash > 0) circle(0, 0, f.r * 1.1, 'rgba(255, 255, 255, 0.7)');
  ctx.restore();
}
