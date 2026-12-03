// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Bean Swarm, the arcade mode: you slide along the bottom farting upwards while a
// swarm of angry foods flies in, lines up and dives at you. Three lives; clear the
// swarm for the next, faster wave. New guns and your animal's skill unlock as you go.
// Settings: SWARM in config.js. Foes and their paths: swarm/foes.js. Skills:
// swarm/skills.js. Drawing and taps: swarm/draw.js.
//
// You are the same `player` as in Classic (gas, guns, skill timers), so the shared
// gun slots, number keys, skill button and skill effects all work here too.

let sw = null; // the game in progress (the foes, score, lives, wave...)

const SWARM_BEST_KEY = 'fartwars-best-swarm';
let swarmBest = loadRecord(SWARM_BEST_KEY);

function startSwarm() {
  state = 'swarm';
  releaseAll();
  clearWorld();
  player = { ...newLoadout(), x: W / 2, y: shipY(), r: PLAYER.radius, fx: newFx(), skillCd: 0, hurt: 0,
             alive: true, safe: SWARM.safeTime, deadT: 0, shield: false };
  sw = {
    lives: SWARM.lives, score: 0, wave: 0, time: 0, dir: 1,
    foes: [], blobs: [], drops: [],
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
  // unlocks for reaching this wave
  SWARM.unlock.guns.forEach((w, i) => { if (w === sw.wave && !player.owned[i]) { player.owned[i] = true; switchGun(i); gotGunEffects(player.x, player.y, i); } });
  if (sw.wave === SWARM.unlock.skill && mySkill()) {
    addFloater(W / 2, H * 0.5, `Skill unlocked: ${mySkill().name}! (${touchMode ? 'tap the animal button' : 'E or right-click'})`, '#c8e65a');
  }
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
  const p = player;
  p.cd -= dt; p.safe -= dt;
  p.y = shipY(); // (the screen may have changed size)
  if (!p.alive) {
    if (sw.lives > 0 && (p.deadT -= dt) <= 0) Object.assign(p, { alive: true, x: W / 2, safe: SWARM.safeTime, fx: newFx() });
    return;
  }
  p.gas = Math.min(PLAYER.maxGas, p.gas + SWARM.gasRegen * dt);
  gunKeys();
  const busy = updateSwarmSkill(dt); // a skill moving you (roll, charge, leap) or holding you (nap)
  p.y = shipY();
  if (!busy) {
    const dx = clamp(moveInput().x + (keys['arrowright'] ? 1 : 0) - (keys['arrowleft'] ? 1 : 0), -1, 1);
    if (dx) sw.dir = Math.sign(dx);
    p.x = clamp(p.x + dx * SWARM.speed * dt, 24, W - 24);
  }
  const firing = mouse.down || keys[' '] || keys['arrowup'] || !!touch.aim;
  if (firing) shootUp();
}

// Fires the gun you're holding straight up (gas, spread and fire rate as in Classic).
function shootUp() {
  const p = player, g = GUNS[p.gun];
  if (p.cd > 0 || !canFire(p.fx)) return;
  const cost = shotCost(p.fx, g);
  if (p.gas < cost) return outOfGas(p.x, p.y);
  p.gas -= cost;
  p.cd = g.delay;
  sfx.shot(g.sound);
  const ang = -Math.PI / 2, m = muzzle(p.x, p.y, ang);
  for (const s of makeShots(g, m, ang, p.x, -40)) bullets.push({ ...s, dmg: g.dmg, color: g.color, rocket: g.rocket, cloud: g.cloud });
  if (g.cloud && !g.rocket) fartFan(m.x, m.y, ang, g.spread * 1.4, g.cloud); // the shotgun's fan of gas
  if (g.rocket || g.pellets > 1) addShake(g.rocket ? 5 : 6);
}

function hitShip() {
  const p = player;
  if (shipProtected()) return;
  if (p.fx.nine > 0) { // the Cat's Nine Lives
    p.fx.nine = 0; p.safe = 1;
    skillMoment('saved', p.x, p.y);
    return;
  }
  if (p.shield) { // the broccoli shield takes the hit
    p.shield = false; p.safe = 1;
    addRing(p.x, p.y, 60, '#7bd36a'); sfx.hit(); buzz(40);
    return;
  }
  p.alive = false; p.deadT = SWARM.respawnDelay;
  sw.lives--;
  explosionEffects(p.x, p.y, 70);
  deflate(p.x, p.y, PLAYER.radius, ANIMALS[myAnimal].fur);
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
      // drop gas blobs at you on the way down (not while you're sneaking: they've lost you)
      if (f.blobs > 0 && !(player.fx.sneak > 0) && f.y > H * 0.2 && f.y < shipY() - 120 && Math.random() < dt * 2.5) {
        f.blobs--;
        sw.blobs.push({ x: f.x, y: f.y + f.r, vx: clamp((player.x - f.x) * 0.4, -120, 120), vy: SWARM.blobSpeed });
      }
    }
  }

  // send some down at you, once they've all arrived
  if (player.alive && !(player.fx.sneak > 0) && sw.foes.every(f => f.mode === 'form' || f.mode === 'dive' || f.mode === 'return')) {
    sw.diveT -= dt;
    const maxDivers = Math.min(1 + Math.floor(sw.wave / 2), 5);
    if (sw.diveT <= 0 && divers() < maxDivers) {
      const ready = sw.foes.filter(f => f.mode === 'form');
      if (ready.length) {
        const f = ready[Math.random() * ready.length | 0];
        f.mode = 'dive';
        f.blobs = SWARM.blobsPerDive + Math.floor(sw.wave / 3);
        f.path = divePath(f, player.x);
      }
      sw.diveT = Math.max(SWARM.diveEveryMin, SWARM.diveEvery - sw.wave * SWARM.diveEveryPerWave) * (0.6 + Math.random() * 0.8);
    }
  }
}

// Foe f takes `dmg` (quiet: gas clouds hurt a little every frame).
function hurtFoe(f, dmg, quiet = false) {
  if (f.dead) return;
  f.hp -= dmg;
  if (!quiet) f.flash = 0.08;
  if (f.hp <= 0) popFoe(f);
  else if (!quiet) sfx.hit();
}

function popFoe(f) {
  if (f.dead) return;
  const diving = f.mode === 'dive';
  const pts = f.pts * (diving ? 2 : 1);
  sw.score += pts;
  f.dead = true;
  const color = { bean: '#9a5b2e', chili: '#d63a2a', broc: '#3fa34d' }[f.kind];
  burst(f.x, f.y, color, 16, 220); burst(f.x, f.y, '#a8c040', 10, 160);
  sfx.splat();
  if (diving) {
    addFloater(f.x, f.y - 20, `+${pts}`, '#ffe082');
    if (Math.random() < SWARM.dropChance) sw.drops.push({ x: f.x, y: f.y, p: SWARM.powerups[pickWeighted(SWARM.powerups)] });
  }
}

// A Fartzooka rocket bursting at (x, y): foes in the blast are hurt, gas blobs are blown away.
function swarmExplode(x, y, rocket, cloud) {
  for (const f of sw.foes) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (f.mode !== 'wait' && d < rocket.blastRadius + f.r) hurtFoe(f, blastDamage(rocket, d));
  }
  for (const b of sw.blobs) if (Math.hypot(b.x - x, b.y - y) < rocket.blastRadius) b.gone = true;
  explosionEffects(x, y, rocket.blastRadius);
  if (cloud) fartBlob(x, y, cloud);
}

// ---------- shots, gas, blobs, power-ups ----------

function updateFlying(dt) {
  updateBullets(dt);
  updateClouds(dt);
  for (const b of sw.blobs) { b.x += b.vx * dt; b.y += b.vy * dt; }
  for (const d of sw.drops) d.y += 130 * dt;

  // your shots: rockets burst on the first foe they reach (or at the top); the rest hurt what they touch
  for (const b of bullets) {
    for (const f of sw.foes) {
      if (b.life <= 0 || f.dead || f.mode === 'wait' || Math.hypot(b.x - f.x, b.y - f.y) > f.r + 5) continue;
      if (b.rocket) { b.exploded = true; swarmExplode(b.x, b.y, b.rocket, b.cloud); } else hurtFoe(f, b.dmg);
      b.life = 0;
    }
    if (b.rocket && !b.exploded && b.life <= 0) { b.exploded = true; swarmExplode(b.x, b.y, b.rocket, b.cloud); }
    if (outsideArena(b.x, b.y, W, H)) b.life = 0;
  }
  bullets = bullets.filter(b => b.life > 0);

  // gas clouds choke any foe inside (the strongest cloud only, as in Classic)
  for (const f of sw.foes) {
    const c = f.mode !== 'wait' && strongestCloud(f.x, f.y, f.r, clouds);
    if (c) hurtFoe(f, c.dps * dt, true);
  }

  const p = player;
  if (p.alive) {
    for (const b of sw.blobs) if (!b.gone && Math.hypot(b.x - p.x, b.y - p.y) < PLAYER.radius + 7) { b.gone = true; hitShip(); }
    for (const f of sw.foes) {
      if (!f.dead && f.mode === 'dive' && Math.hypot(f.x - p.x, f.y - p.y) < PLAYER.radius + f.r - 4) {
        if (!(p.fx.sneak > 0)) { popFoe(f); hitShip(); } // (a sneaking Fox slips past unseen)
      }
    }
    for (const d of sw.drops) {
      if (d.gone || Math.hypot(d.x - p.x, d.y - p.y) > 30) continue;
      d.gone = true;
      if (d.p.kind === 'gas') p.gas = PLAYER.maxGas;
      else if (d.p.kind === 'shield') p.shield = true;
      else sw.lives = Math.min(SWARM.maxLives, sw.lives + 1);
      addFloater(p.x, p.y - 40, d.p.text, '#c8e65a');
      sfx.eat();
    }
  }

  const onScreen = b => !b.gone && b.y > -30 && b.y < H + 30 && b.x > -30 && b.x < W + 30;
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
