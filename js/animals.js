// Drawing the players: an animal face (see ANIMALS in config.js) holding a fart gun.
// The face stays upright and its eyes look where the player aims; the gun points at the aim.
//
// drawCharacter({ x, y, aim, gun, animal, flash, ring, spin, alpha, lift, facing })
//   animal: index into ANIMALS   flash: true while hurt (white flash)   spin: tumble angle (Pig roll)
//   alpha: see-through (Fox sneak)   lift: height off the ground (Frog leap)
//   facing: the way the animal walks (radians; its nose points that way, see updateFacing)
//   ring:   outline colour, or null for none (multiplayer uses each player's colour,
//           so two players who chose the same animal can still be told apart)

function drawGun(g, aim) {
  ctx.save();
  ctx.rotate(aim);
  if (g.rocket) { // the Fartzooka is a fat tube
    ctx.fillStyle = '#5a4a30'; ctx.fillRect(-6, -7, 40, 14);
    ctx.fillStyle = g.color;   ctx.fillRect(30, -9, 8, 18);
  } else {        // the others: a barrel with a coloured nozzle
    ctx.fillStyle = '#555';    ctx.fillRect(4, -4, 22, 8);
    ctx.fillStyle = g.color;   ctx.fillRect(22, -5, 6, 10);
  }
  ctx.restore();
}

// small drawing helpers (all centred on the animal's head, in units of its radius r)
function ellipse(x, y, rx, ry, color, rot = 0) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
}
function tri(x1, y1, x2, y2, x3, y3, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
}

// Eyes that look towards the aim. white: draw white eyeballs (for dark faces).
function eyes(r, aim, { y = -0.15, apart = 0.36, size = 0.13, white = false } = {}) {
  const lx = Math.cos(aim) * r * 0.05, ly = Math.sin(aim) * r * 0.05;
  for (const s of [-1, 1]) {
    const ex = s * apart * r, ey = y * r;
    if (white) ellipse(ex, ey, size * r * 1.5, size * r * 1.5, '#fff');
    ellipse(ex + lx, ey + ly, size * r, size * r, '#111');
    ellipse(ex + lx - size * r * 0.35, ey + ly - size * r * 0.35, size * r * 0.35, size * r * 0.35, '#fff');
  }
}

// Each animal: things behind the head (ears), then the face on top of the head.
const ANIMAL_PARTS = {
  pig: {
    back(r, a) { for (const s of [-1, 1]) tri(s * 0.25 * r, -0.85 * r, s * 0.85 * r, -0.95 * r, s * 0.7 * r, -0.35 * r, a.dark); },
    face(r, a, aim) {
      eyes(r, aim, { y: -0.25 });
      ellipse(0, 0.3 * r, 0.4 * r, 0.28 * r, a.dark);
      ellipse(-0.14 * r, 0.3 * r, 0.07 * r, 0.11 * r, '#8a3a55');
      ellipse(0.14 * r, 0.3 * r, 0.07 * r, 0.11 * r, '#8a3a55');
    },
  },
  skunk: {
    back(r, a) {
      for (const s of [-1, 1]) {
        tri(s * 0.3 * r, -0.8 * r, s * 0.75 * r, -1.1 * r, s * 0.85 * r, -0.4 * r, a.fur);
        tri(s * 0.45 * r, -0.75 * r, s * 0.72 * r, -0.95 * r, s * 0.75 * r, -0.55 * r, a.light);
      }
    },
    face(r, a, aim) {
      ellipse(0, -0.55 * r, 0.16 * r, 0.42 * r, a.light); // white stripe
      eyes(r, aim, { y: -0.05, apart: 0.4, white: true });
      ellipse(0, 0.38 * r, 0.12 * r, 0.09 * r, '#f08aa5');
    },
  },
  cat: {
    back(r, a) {
      for (const s of [-1, 1]) {
        tri(s * 0.2 * r, -0.8 * r, s * 0.75 * r, -1.15 * r, s * 0.85 * r, -0.35 * r, a.fur);
        tri(s * 0.35 * r, -0.75 * r, s * 0.7 * r, -0.98 * r, s * 0.72 * r, -0.5 * r, a.light);
      }
    },
    face(r, a, aim) {
      eyes(r, aim, { y: -0.15 });
      tri(-0.1 * r, 0.15 * r, 0.1 * r, 0.15 * r, 0, 0.28 * r, '#e0607e');
      ctx.strokeStyle = '#0008'; ctx.lineWidth = Math.max(1, r * 0.05);
      for (const s of [-1, 1]) for (const dy of [-0.06, 0.1]) {
        ctx.beginPath(); ctx.moveTo(s * 0.25 * r, 0.25 * r); ctx.lineTo(s * 0.85 * r, (0.2 + dy * 2) * r); ctx.stroke();
      }
    },
  },
  dog: {
    back() {},
    face(r, a, aim) {
      ellipse(0, 0.28 * r, 0.42 * r, 0.32 * r, a.light);
      eyes(r, aim, { y: -0.22 });
      ellipse(0, 0.12 * r, 0.15 * r, 0.11 * r, '#111');
      for (const s of [-1, 1]) ellipse(s * 0.82 * r, -0.05 * r, 0.24 * r, 0.5 * r, a.dark, s * -0.35); // floppy ears
    },
  },
  bear: {
    back(r, a) { for (const s of [-1, 1]) { ellipse(s * 0.65 * r, -0.7 * r, 0.3 * r, 0.3 * r, a.fur); ellipse(s * 0.65 * r, -0.7 * r, 0.16 * r, 0.16 * r, a.dark); } },
    face(r, a, aim) {
      ellipse(0, 0.3 * r, 0.38 * r, 0.3 * r, a.light);
      eyes(r, aim, { y: -0.18 });
      ellipse(0, 0.18 * r, 0.14 * r, 0.1 * r, '#111');
    },
  },
  frog: {
    back(r, a) { for (const s of [-1, 1]) ellipse(s * 0.45 * r, -0.72 * r, 0.32 * r, 0.32 * r, a.fur); },
    face(r, a, aim) {
      eyes(r, aim, { y: -0.72, apart: 0.45, size: 0.14, white: true });
      ellipse(0, 0.3 * r, 0.5 * r, 0.22 * r, a.light);
      ctx.strokeStyle = a.dark; ctx.lineWidth = Math.max(1.2, r * 0.08);
      ctx.beginPath(); ctx.arc(0, 0.05 * r, 0.5 * r, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
    },
  },
  panda: {
    back(r, a) { for (const s of [-1, 1]) ellipse(s * 0.65 * r, -0.72 * r, 0.28 * r, 0.28 * r, a.dark); },
    face(r, a, aim) {
      for (const s of [-1, 1]) ellipse(s * 0.36 * r, -0.12 * r, 0.22 * r, 0.3 * r, a.dark, s * -0.5);
      const lx = Math.cos(aim) * r * 0.05, ly = Math.sin(aim) * r * 0.05;
      for (const s of [-1, 1]) ellipse(s * 0.36 * r + lx, -0.15 * r + ly, 0.09 * r, 0.09 * r, '#fff');
      ellipse(0, 0.25 * r, 0.13 * r, 0.09 * r, a.dark);
    },
  },
  fox: {
    back(r, a) {
      for (const s of [-1, 1]) {
        tri(s * 0.15 * r, -0.75 * r, s * 0.75 * r, -1.3 * r, s * 0.9 * r, -0.3 * r, a.fur);
        tri(s * 0.55 * r, -1.0 * r, s * 0.75 * r, -1.3 * r, s * 0.8 * r, -0.95 * r, a.dark);
      }
    },
    face(r, a, aim) {
      ctx.fillStyle = a.light; // white cheeks
      ctx.beginPath(); ctx.moveTo(-0.95 * r, 0.05 * r); ctx.quadraticCurveTo(0, -0.05 * r, 0.95 * r, 0.05 * r);
      ctx.quadraticCurveTo(0.6 * r, 0.85 * r, 0, 0.98 * r); ctx.quadraticCurveTo(-0.6 * r, 0.85 * r, -0.95 * r, 0.05 * r); ctx.fill();
      eyes(r, aim, { y: -0.2 });
      ellipse(0, 0.55 * r, 0.12 * r, 0.09 * r, '#111');
    },
  },
  bunny: {
    back(r, a) { for (const s of [-1, 1]) { ellipse(s * 0.35 * r, -1.1 * r, 0.22 * r, 0.6 * r, a.fur, s * 0.15); ellipse(s * 0.35 * r, -1.05 * r, 0.1 * r, 0.42 * r, a.light, s * 0.15); } },
    face(r, a, aim) {
      eyes(r, aim, { y: -0.18 });
      tri(-0.1 * r, 0.15 * r, 0.1 * r, 0.15 * r, 0, 0.26 * r, a.light);
      ctx.fillStyle = '#fff'; ctx.fillRect(-0.09 * r, 0.32 * r, 0.18 * r, 0.2 * r);
      ctx.strokeStyle = '#0006'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0.32 * r); ctx.lineTo(0, 0.52 * r); ctx.stroke();
    },
  },
  cow: {
    back(r, a) {
      for (const s of [-1, 1]) {
        tri(s * 0.35 * r, -0.75 * r, s * 0.6 * r, -1.15 * r, s * 0.6 * r, -0.65 * r, '#efe2b8'); // horns
        ellipse(s * 0.95 * r, -0.35 * r, 0.3 * r, 0.14 * r, a.fur, s * 0.4);
      }
    },
    face(r, a, aim) {
      ellipse(-0.45 * r, -0.45 * r, 0.3 * r, 0.24 * r, a.dark, 0.4); // spots
      ellipse(0.55 * r, -0.05 * r, 0.2 * r, 0.26 * r, a.dark);
      eyes(r, aim, { y: -0.2, white: true });
      ellipse(0, 0.45 * r, 0.5 * r, 0.32 * r, a.light);
      ellipse(-0.18 * r, 0.45 * r, 0.07 * r, 0.1 * r, '#8a3a55');
      ellipse(0.18 * r, 0.45 * r, 0.07 * r, 0.1 * r, '#8a3a55');
    },
  },
};

// Draws one animal's head at the current origin.
function drawAnimal(index, r, aim = Math.PI / 2, { flash = false, ring = null, spin = 0 } = {}) {
  const a = ANIMALS[index] || ANIMALS[0];
  const parts = ANIMAL_PARTS[a.id];
  if (spin) { ctx.save(); ctx.rotate(spin); }
  parts.back(r, a);
  ctx.fillStyle = a.fur;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = Math.max(2, r * 0.18); ctx.stroke(); }
  else { ctx.strokeStyle = '#ffffff38'; ctx.lineWidth = Math.max(1, r * 0.06); ctx.stroke(); } // dark animals show up on the dark ground
  parts.face(r, a, aim);
  if (flash) { ctx.globalAlpha *= 0.75; ellipse(0, 0, r * 1.05, r * 1.05, '#fff'); ctx.globalAlpha /= 0.75; }
  if (spin) ctx.restore();
}

// A player in the game: gun behind, animal head on top.
function drawCharacter({ x, y, aim, gun, animal, flash = false, ring = null, r = PLAYER.radius, spin = 0, alpha = 1, lift = 0, facing = Math.PI / 2 }) {
  ctx.save();
  if (lift > 0) { // in the air (Frog leap): shadow on the ground, drawn higher and bigger
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.6, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y - lift);
  if (lift > 0) ctx.scale(1 + lift / 120, 1 + lift / 120);
  drawGun(GUNS[gun] || GUNS[0], aim);
  // faces are drawn nose-down, so turn the head by how far `facing` is from straight down;
  // the eyes still look where you aim
  const turn = spin + facing - Math.PI / 2;
  drawAnimal(animal, r, aim - turn, { flash, ring, spin: turn });
  ctx.restore();
}

// ---------- turning to face the way you walk ----------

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

// ---------- the player's choice (kept on this device only) ----------

const ANIMAL_KEY = 'fartwars-animal';
const cleanAnimal = v => (Number.isInteger(v) && v >= 0 && v < ANIMALS.length ? v : 0);
let myAnimal = (() => {
  try {
    const i = ANIMALS.findIndex(a => a.id === localStorage.getItem(ANIMAL_KEY));
    if (i >= 0) return i;
  } catch (e) {}
  return Math.random() * ANIMALS.length | 0; // first visit: a random animal
})();

function setMyAnimal(i) {
  myAnimal = cleanAnimal(i);
  try { localStorage.setItem(ANIMAL_KEY, ANIMALS[myAnimal].id); } catch (e) {}
}
