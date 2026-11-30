// Visual effects: particle bursts, explosion rings, floating text and screen shake.
let particles = [];
let rings = [];
let floaters = [];
let shake = 0;

function burst(x, y, color, n, spd = 200) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = Math.random() * spd;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, color });
  }
}

// An expanding shockwave ring (used by explosions).
function addRing(x, y, maxR, color) {
  rings.push({ x, y, r: 0, maxR, life: 0.35, maxLife: 0.35, color });
}

// Text that drifts up and fades, e.g. "+45 gas".
function addFloater(x, y, text, color = '#fff') {
  floaters.push({ x, y, text, color, life: 1.1 });
}

function addShake(amount) {
  shake = Math.max(shake, amount);
}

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
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  for (const r of rings) {
    ctx.globalAlpha = r.life / r.maxLife;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters() {
  ctx.font = 'bold 16px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.fillStyle = '#000';
    ctx.fillText(f.text, f.x + 1, f.y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}
