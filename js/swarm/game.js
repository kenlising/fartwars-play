// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Bean Swarm, the arcade mode: you slide along the bottom tooting upwards while a
// swarm of angry foods flies in, lines up and dives at you. Three lives; clear the
// swarm for the next, faster wave. Settings: SWARM in config.js.
// Foes and their paths: swarm/foes.js. Drawing and taps: swarm/draw.js.

let sw = null; // the game in progress

const SWARM_BEST_KEY = 'fartwars-best-swarm';
let swarmBest = loadRecord(SWARM_BEST_KEY);

function startSwarm() {
  state = 'swarm';
  releaseAll();
  clearWorld();
  sw = {
    ship: { x: W / 2, alive: true, safe: SWARM.safeTime, cd: 0, triple: 0, shield: false, deadT: 0 },
    lives: SWARM.lives, score: 0, wave: 0, time: 0,
    foes: [], shots: [], blobs: [], drops: [],
    diveT: SWARM.diveEvery, waveT: 1, cleared: true,
    paused: false, over: false, overT: 0, newBest: false,
  };
}

const swarmTime = () => sw.time;
const divers = () => sw.foes.filter(f => f.mode === 'dive').length;

function nextSwarmWave() {
  sw.wave++;
  sw.foes = newFormation();
  sw.cleared = false;
  sw.diveT = SWARM.diveEvery;
  sfx.wave();
}

function swarmGameOver() {
  sw.over = true; sw.overT = 1;
  releaseAll();
  sfx.death(); buzz(120);
  sw.newBest = sw.score > swarmBest.score;
  swarmBest = { wave: Math.max(swarmBest.wave, sw.wave), score: Math.max(swarmBest.score, sw.score) };
  store.set(SWARM_BEST_KEY, JSON.stringify(swarmBest));
}

function setSwarmPaused(on) {
  if (state !== 'swarm' || !sw || sw.over) return;
  sw.paused = on;
  releaseAll();
}
addEventListener('keydown', e => {
  if (state === 'swarm' && !e.repeat && (e.key === 'p' || e.key === 'P' || e.key === 'Escape')) setSwarmPaused(!sw.paused);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) setSwarmPaused(true); });

// ---------- you ----------

function updateShip(dt) {
  const s = sw.ship;
  s.cd -= dt; s.safe -= dt; s.triple -= dt;
  if (!s.alive) {
    if (sw.lives > 0 && (s.deadT -= dt) <= 0) Object.assign(s, { alive: true, x: W / 2, safe: SWARM.safeTime });
    return;
  }
  const dx = moveInput().x + (keys['arrowright'] ? 1 : 0) - (keys['arrowleft'] ? 1 : 0);
  s.x = clamp(s.x + clamp(dx, -1, 1) * SWARM.speed * dt, 24, W - 24);
  const firing = mouse.down || keys[' '] || keys['arrowup'] || !!touch.aim;
  if (firing && s.cd <= 0) {
    s.cd = SWARM.shotDelay;
    const y = shipY() - 22;
    for (const vx of s.triple > 0 ? [-170, 0, 170] : [0]) sw.shots.push({ x: s.x, y, vx, vy: -SWARM.shotSpeed });
    sfx.shot(s.triple > 0 ? 'shotgun' : 'pistol');
  }
}

function hitShip() {
  const s = sw.ship;
  if (!s.alive || s.safe > 0) return;
  if (s.shield) { // the broccoli shield takes the hit
    s.shield = false; s.safe = 1;
    addRing(s.x, shipY(), 60, '#7bd36a'); sfx.hit(); buzz(40);
    return;
  }
  s.alive = false; s.deadT = SWARM.respawnDelay; s.triple = 0;
  sw.lives--;
  explosionEffects(s.x, shipY(), 70);
  deflate(s.x, shipY(), PLAYER.radius, ANIMALS[myAnimal].fur);
  sfx.hurt();
  if (sw.lives <= 0) swarmGameOver();
}

// ---------- the swarm ----------

function updateFoes(dt) {
  const now = sw.time;
  for (const f of sw.foes) {
    f.flash -= dt;
    if (f.mode === 'wait') {
      if ((f.wait -= dt) <= 0) { f.mode = 'enter'; f.path = enterPath(f, swarmTime); followPath(f, 0); }
    } else if (f.mode === 'enter' || f.mode === 'return') {
      if (followPath(f, SWARM.enterSpeed * dt)) f.mode = 'form';
    } else if (f.mode === 'form') {
      Object.assign(f, slotPos(f, now)); f.ang = Math.PI / 2;
    } else if (f.mode === 'dive') {
      if (followPath(f, (SWARM.diveSpeed + sw.wave * SWARM.diveSpeedPerWave) * dt)) { f.mode = 'return'; f.path = returnPath(f, swarmTime); }
      // drop gas blobs at the ship on the way down
      if (f.blobs > 0 && f.y > H * 0.2 && f.y < shipY() - 120 && Math.random() < dt * 2.5) {
        f.blobs--;
        sw.blobs.push({ x: f.x, y: f.y + f.r, vx: clamp((sw.ship.x - f.x) * 0.4, -120, 120), vy: SWARM.blobSpeed });
      }
    }
  }

  // send some down at the ship, once they've all arrived
  if (sw.ship.alive && sw.foes.every(f => f.mode === 'form' || f.mode === 'dive' || f.mode === 'return')) {
    sw.diveT -= dt;
    const maxDivers = Math.min(1 + Math.floor(sw.wave / 2), 5);
    if (sw.diveT <= 0 && divers() < maxDivers) {
      const ready = sw.foes.filter(f => f.mode === 'form');
      if (ready.length) {
        const f = ready[Math.random() * ready.length | 0];
        f.mode = 'dive';
        f.blobs = SWARM.blobsPerDive + Math.floor(sw.wave / 3);
        f.path = divePath(f, sw.ship.x);
      }
      sw.diveT = Math.max(SWARM.diveEveryMin, SWARM.diveEvery - sw.wave * SWARM.diveEveryPerWave) * (0.6 + Math.random() * 0.8);
    }
  }
}

function popFoe(f) {
  const diving = f.mode === 'dive';
  const pts = f.pts * (diving ? 2 : 1);
  sw.score += pts;
  f.dead = true;
  const color = { bean: '#9a5b2e', chili: '#d63a2a', broc: '#3fa34d' }[f.kind];
  burst(f.x, f.y, color, 16, 220); burst(f.x, f.y, '#a8c040', 10, 160);
  sfx.splat();
  if (diving) {
    addFloater(f.x, f.y - 20, `+${pts}`, '#ffe082');
    if (Math.random() < SWARM.dropChance) {
      const p = SWARM.powerups[pickWeighted(SWARM.powerups)];
      sw.drops.push({ x: f.x, y: f.y, p });
    }
  }
}

// ---------- shots, blobs, power-ups ----------

function updateFlying(dt) {
  for (const b of sw.shots) { b.x += b.vx * dt; b.y += b.vy * dt; }
  for (const b of sw.blobs) { b.x += b.vx * dt; b.y += b.vy * dt; }
  for (const d of sw.drops) d.y += 130 * dt;

  for (const b of sw.shots) {
    for (const f of sw.foes) {
      if (f.dead || f.mode === 'wait' || Math.hypot(b.x - f.x, b.y - f.y) > f.r + 5) continue;
      b.gone = true;
      f.flash = 0.08;
      if (--f.hp <= 0) popFoe(f); else sfx.hit();
      break;
    }
  }

  const s = sw.ship, sy = shipY();
  if (s.alive) {
    for (const b of sw.blobs) if (!b.gone && Math.hypot(b.x - s.x, b.y - sy) < PLAYER.radius + 7) { b.gone = true; hitShip(); }
    for (const f of sw.foes) {
      if (!f.dead && f.mode === 'dive' && Math.hypot(f.x - s.x, f.y - sy) < PLAYER.radius + f.r - 4) { popFoe(f); hitShip(); }
    }
    for (const d of sw.drops) {
      if (d.gone || Math.hypot(d.x - s.x, d.y - sy) > 30) continue;
      d.gone = true;
      if (d.p.kind === 'triple') s.triple = d.p.time;
      else if (d.p.kind === 'shield') s.shield = true;
      else sw.lives = Math.min(SWARM.maxLives, sw.lives + 1);
      addFloater(s.x, sy - 40, d.p.text, '#c8e65a');
      sfx.eat();
    }
  }

  const onScreen = b => !b.gone && b.y > -30 && b.y < H + 30 && b.x > -30 && b.x < W + 30;
  sw.shots = sw.shots.filter(onScreen);
  sw.blobs = sw.blobs.filter(onScreen);
  sw.drops = sw.drops.filter(onScreen);
  sw.foes = sw.foes.filter(f => !f.dead);
}

// ---------- every frame ----------

function swarmUpdate(dt) {
  updateEffects(dt);
  if (!sw || sw.paused) return;
  if (sw.over) { sw.overT -= dt; return; }
  sw.time += dt;
  updateShip(dt);
  updateFoes(dt);
  updateFlying(dt);
  if (sw.over) return;

  // swarm cleared: a bonus, then the next wave
  if (!sw.foes.length) {
    if (!sw.cleared && sw.wave > 0) {
      sw.cleared = true;
      const bonus = SWARM.waveBonus * sw.wave;
      sw.score += bonus;
      addFloater(W / 2, H / 2, `Wave cleared! +${bonus}`, '#ffe082');
    }
    if ((sw.waveT -= dt) <= 0) { sw.waveT = SWARM.waveDelay; nextSwarmWave(); }
  }
}
