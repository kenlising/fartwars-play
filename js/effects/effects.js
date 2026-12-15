// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Visual effects: particle bursts, explosion rings, floating text and screen shake,
// plus the common moments built from them (explosions, eating, new guns, out of gas)
// so Classic and multiplayer show them the same way.
let particles = [];
let rings = [];
let floaters = [];
let shake = 0;
// (each list is capped, oldest first, so a huge chain of explosions, or a host sending far too
// many events, can't pile up thousands and freeze the game)
const EFFECT_CAPS = { particles: 1500, rings: 60, floaters: 30 };

function burst(x, y, color, n, spd = 200) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = Math.random() * spd;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, color });
  }
  capList(particles, EFFECT_CAPS.particles);
}

// An expanding shockwave ring (used by explosions).
function addRing(x, y, maxR, color) {
  rings.push({ x, y, r: 0, maxR, life: 0.35, maxLife: 0.35, color });
  capList(rings, EFFECT_CAPS.rings);
}

// Text that drifts up and fades, e.g. "+45 gas".
function addFloater(x, y, text, color = '#fff') {
  floaters.push({ x, y, text, color, life: 1.1 });
  capList(floaters, EFFECT_CAPS.floaters);
}

function addShake(amount) {
  if (!settings.shake) return; // (turned off in Settings, screens/settings.js)
  shake = Math.max(shake, amount);
}

// Clears every effect (a new game or match).
function clearEffects() {
  particles = []; rings = []; floaters = []; shake = 0;
  resetFeel();
}

// ---------- common moments ----------

// A Fartzooka blast.
function explosionEffects(x, y, radius) {
  addShake(20);
  addRing(x, y, radius, '#d8c060');
  burst(x, y, '#ffcc55', 30, 400);
  burst(x, y, '#8a6a3a', 30, 300);
  burst(x, y, '#a8c040', 30, 250);
  addFloater(x, y - 20, 'BRAAAP!', '#ffe082');
  sfx.explosion();
  buzz(60);
}

// Food eaten at (x, y). mine: we ate it (show what it was and play the sound).
function eatEffects(x, y, food, mine = true) {
  burst(x, y, '#a8c040', 14, 160);
  if (!mine) return;
  addFloater(x, y - 20, `${food.name}! +gas`, '#c8e65a');
  sfx.eat();
}

// We picked up gun i, standing at (x, y).
function gotGunEffects(x, y, i) {
  sfx.gunPickup();
  addFloater(x, y - 30, `Got the ${GUNS[i].name}!`, GUNS[i].color);
}

// Pulling the trigger with too little gas (at most once a second, using player.noGasCd).
function outOfGas(x, y) {
  if (player.noGasCd > 0) return;
  player.noGasCd = 1;
  addFloater(x, y - 30, 'OUT OF GAS! Eat something!', '#ff8a65');
  sfx.empty();
}

// ---------- every frame ----------

function updateEffects(dt) {
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.9; p.vy *= 0.9;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);

  for (const r of rings) { r.life -= dt; r.r = r.maxR * (1 - r.life / r.maxLife); }
  rings = rings.filter(r => r.life > 0);

  for (const f of floaters) { f.y -= 40 * dt; f.life -= dt; }
  floaters = floaters.filter(f => f.life > 0);

  shake *= 0.85;
  updateFeel(dt); // damage numbers, deflating, streaks (feel.js)
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life * 2);
    box(p.x - 2, p.y - 2, 4, 4, p.color);
  }
  for (const r of rings) {
    ctx.globalAlpha = r.life / r.maxLife;
    ring(r.x, r.y, r.r, r.color, 6);
  }
  ctx.globalAlpha = 1;
}

function drawFloaters() {
  textStyle(16, '#fff', { bold: true, align: 'center', base: 'middle' });
  for (const f of floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 2);
    shadowText(f.text, f.x, f.y, f.color);
  }
  ctx.globalAlpha = 1;
}
