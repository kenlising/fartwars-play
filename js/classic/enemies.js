// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic: enemies. Spawning, chasing you, getting hit and gassed, knocked out.
let enemies = [];

function pickEnemyType(wave) {
  return ENEMY_TYPES.find(t => wave >= t.minWave && Math.random() < t.chance) || ENEMY_TYPES[ENEMY_TYPES.length - 1];
}

function spawnEnemy(wave) {
  // just out of view, off a random edge of the screen (but no further out than the arena's edge)
  const side = Math.random() * 4 | 0;
  const vw = viewW(), vh = viewH(); // the part of the arena on screen
  const x = side === 0 ? cam.x - 40 : side === 1 ? cam.x + vw + 40 : cam.x + Math.random() * vw;
  const y = side === 2 ? cam.y - 40 : side === 3 ? cam.y + vh + 40 : cam.y + Math.random() * vh;
  const e = { ...pickEnemyType(wave), x: clamp(x, -30, CLASSIC_WORLD.w + 30), y: clamp(y, -30, CLASSIC_WORLD.h + 30),
              flash: 0, hitCd: 0, gassed: 0 };
  e.hp *= 1 + wave * WAVES.hpGrowth;
  e.maxHp = e.hp;
  enemies.push(e);
}

// Damages enemy e, with a flash and a damage number in `color`.
function hurtEnemy(e, dmg, color = '#fff') {
  if (bossWeak(e)) { dmg *= BOSS.weak; color = '#ffe082'; } // a dizzy boss takes double (classic/boss.js)
  e.hp -= dmg;
  e.flash = 0.1;
  addDamageNumber(e.x, e.y - e.r, dmg, color); // effects/feel.js
}

// Damages every enemy within `radius` of (x, y) (skill splashes).
function hurtEnemiesNear(x, y, radius, dmg) {
  for (const e of enemies) if (Math.hypot(e.x - x, e.y - y) < radius + e.r) hurtEnemy(e, dmg, '#ffcc55');
}

function updateEnemies(dt) {
  for (const e of enemies) {
    const still = e.kind === 'boss' && updateBoss(e, dt); // (the boss winding up a slam, or dizzy: classic/boss.js)
    const goal = still ? e : enemyTarget(e); // you, unless you're sneaking (classic/skills.js)
    const gx = goal.x - e.x, gy = goal.y - e.y, gd = Math.hypot(gx, gy) || 1;
    // stuck against cover: go sideways for a moment to get round it
    let mx = gx / gd, my = gy / gd;
    if (e.detourT > 0) { e.detourT -= dt; mx += -gy / gd * e.detour * 1.5; my += gx / gd * e.detour * 1.5; const l = Math.hypot(mx, my); mx /= l; my /= l; }
    const ox = e.x, oy = e.y;
    e.x += mx * e.speed * dt;
    e.y += my * e.speed * dt;
    if (obstacles.length) {
      pushOut(e, e.r);
      if (Math.hypot(e.x - ox, e.y - oy) < e.speed * dt * 0.35 && !(e.detourT > 0)) { e.detourT = 0.7; e.detour = Math.random() < 0.5 ? 1 : -1; }
    }
    e.flash -= dt; e.hitCd -= dt; e.gassed -= dt;

    // touching you hurts (with a cooldown so it's not every frame)
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (d < e.r + player.r && e.hitCd <= 0) { damagePlayer(e.dmg); e.hitCd = 0.6; }

    for (const b of bullets) {
      // (the whole path the shot covered this frame, so a fast one can't skip past: segDist, shared/rules.js)
      if ((b.life <= 0 && !b.wall) || b.hit.has(e) || segDist(e.x, e.y, b.px ?? b.x, b.py ?? b.y, b.x, b.y) >= e.r + PLAYER.hitPad) continue;
      if (b.pierce > 0 && !b.rocket) b.pierce--; else b.life = 0; // (a sniper shot carries on through one enemy)
      if (b.rocket) continue; // rockets explode instead (classic/weapons.js)
      b.hit.add(e);
      hurtEnemy(e, b.dmg);
      markHit(); // (the 3D views' hit marker, view3d/play3d.js)
      e.x -= dx / d * 6; e.y -= dy / d * 6; // knockback
      burst(b.x, b.y, e.color, 4, 150);
      sfx.hit();
    }
  }
  separateEnemies();
}

// Each enemy takes damage from the strongest gas cloud it's standing in.
function applyGasDamage(dt) {
  for (const e of enemies) {
    const c = strongestCloud(e.x, e.y, e.r, clouds);
    if (!c) continue;
    e.hp -= c.dps * dt;
    e.gasDmg = (e.gasDmg || 0) + c.dps * dt; // shown in green chunks, not every frame
    if (e.gasDmg >= 10) { addDamageNumber(e.x, e.y - e.r, e.gasDmg, '#c8e65a'); e.gasDmg = 0; }
    e.gassed = 0.15;
    if (Math.random() < dt * 0.8) addFloater(e.x, e.y - e.r - 6, '🤢');
  }
}

// Pushes overlapping enemies apart so they don't stack into one blob.
function separateEnemies() {
  for (let i = 0; i < enemies.length; i++) {
    for (let j = i + 1; j < enemies.length; j++) {
      const a = enemies[i], b = enemies[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
      if (d <= 0 || d >= m) continue;
      const p = (m - d) / 2;
      a.x -= dx / d * p; a.y -= dy / d * p;
      b.x += dx / d * p; b.y += dy / d * p;
    }
  }
}

// Removes knocked-out enemies: points, a deflating balloon, a kill streak and maybe a drop.
function removeDeadEnemies() {
  for (const e of enemies) {
    if (e.hp > 0) continue;
    score += e.pts;
    burst(e.x, e.y, e.color, 10, 220);
    deflate(e.x, e.y, e.r, e.color);
    sfx.splat();
    registerKill();
    if (e.r >= 20) addHitStop(0.05); // a big one going down: a tiny freeze for impact
    if (e.kind === 'boss') bossBeaten(e); else rollDrop(e.x, e.y);
  }
  enemies = enemies.filter(e => e.hp > 0);
}

function drawEnemies() {
  drawFoeShots();
  for (const e of enemies) {
    if (e.kind === 'boss') { drawBoss(e); if (e.gassed > 0) circle(e.x, e.y, e.r, 'rgba(150, 200, 60, 0.3)'); continue; } // (classic/boss.js)
    circle(e.x, e.y, e.r, e.flash > 0 ? '#fff' : e.color);
    if (e.gassed > 0) circle(e.x, e.y, e.r, 'rgba(150, 200, 60, 0.45)'); // green while choking on gas
    if (e.hp < e.maxHp) drawBar(e.x - e.r, e.y - e.r - 9, e.r * 2, 4, e.hp / e.maxHp, '#2ecc71');
  }
}
