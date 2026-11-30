// Fart clouds: lingering gas that damages enemies standing in it.
let clouds = [];

// drift: false keeps the puff still (multiplayer, so everyone sees it in the same place)
function spawnCloud(x, y, radius, cfg, drift = true) {
  clouds.push({
    x, y,
    r: radius * 0.4, maxR: radius,          // puffs swell up to full size
    life: cfg.duration, maxLife: cfg.duration,
    dps: cfg.dps,
    vx: drift ? (Math.random() - 0.5) * 20 : 0, vy: drift ? (Math.random() - 0.5) * 20 : 0, // slow drift
    seed: Math.random() * 100,
  });
}

// Where the puffs of a cloud go, as a list of {x, y, r}. Kept separate from
// spawning so multiplayer can work the puffs out once and send them to everyone.

// A fan of gas spreading out from (x, y) in direction `ang` (the shotgun's cloud).
// Puffs further from the muzzle are bigger, so the cloud widens like a cone.
function fanPuffs(x, y, ang, spread, cfg) {
  const puffs = [];
  for (let i = 0; i < cfg.count; i++) {
    const a = ang + (Math.random() - 0.5) * spread;
    const d = 25 + ((i + Math.random()) / cfg.count) * cfg.reach;
    puffs.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: cfg.radius * (0.6 + 0.7 * d / cfg.reach) });
  }
  return puffs;
}

// A round blob of gas centred on (x, y) (the Fartzooka's cloud).
function blobPuffs(x, y, cfg) {
  const puffs = [{ x, y, r: cfg.radius * 1.2 }];
  for (let i = 1; i < cfg.count; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * cfg.reach;
    puffs.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: cfg.radius * (0.7 + Math.random() * 0.5) });
  }
  return puffs;
}

function fartFan(x, y, ang, spread, cfg) {
  for (const p of fanPuffs(x, y, ang, spread, cfg)) spawnCloud(p.x, p.y, p.r, cfg);
}

function fartBlob(x, y, cfg) {
  for (const p of blobPuffs(x, y, cfg)) spawnCloud(p.x, p.y, p.r, cfg);
}

function updateClouds(dt) {
  for (const c of clouds) {
    c.life -= dt;
    c.x += c.vx * dt; c.y += c.vy * dt;
    c.r += (c.maxR - c.r) * Math.min(1, dt * 6);
  }
  clouds = clouds.filter(c => c.life > 0);
}

// Each enemy takes damage from the strongest cloud it's standing in.
// (Overlapping puffs don't stack, otherwise a shotgun fan would melt everything.)
function applyGasDamage(dt) {
  for (const e of enemies) {
    let dps = 0;
    for (const c of clouds) {
      if (Math.hypot(e.x - c.x, e.y - c.y) < c.r + e.r * 0.5) dps = Math.max(dps, c.dps);
    }
    if (dps > 0) {
      e.hp -= dps * dt;
      e.gasDmg = (e.gasDmg || 0) + dps * dt; // show gas damage in green chunks, not every frame
      if (e.gasDmg >= 10) { addDamageNumber(e.x, e.y - e.r, e.gasDmg, '#c8e65a'); e.gasDmg = 0; }
      e.gassed = 0.15;
      if (Math.random() < dt * 0.8) addFloater(e.x, e.y - e.r - 6, '🤢', '#fff');
    }
  }
}

function drawClouds() {
  const t = performance.now() / 1000;
  for (const c of clouds) {
    const fade = Math.min(1, c.life / 1.2) * Math.min(1, (c.maxLife - c.life) * 5 + 0.3);
    // two overlapping wobbling blobs per puff so it looks billowy
    for (let k = 0; k < 2; k++) {
      const ox = Math.sin(t * 1.3 + c.seed + k * 2) * c.r * 0.18;
      const oy = Math.cos(t * 1.1 + c.seed + k * 3) * c.r * 0.18;
      const r = c.r * (k ? 0.75 : 1);
      const g = ctx.createRadialGradient(c.x + ox, c.y + oy, 0, c.x + ox, c.y + oy, r);
      g.addColorStop(0, `rgba(170, 190, 60, ${0.38 * fade})`);
      g.addColorStop(0.6, `rgba(140, 160, 50, ${0.22 * fade})`);
      g.addColorStop(1, 'rgba(120, 140, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x + ox, c.y + oy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}
