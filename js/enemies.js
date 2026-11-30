// Enemies: spawning waves, chasing the player, taking hits, dying.
let enemies = [];

function pickEnemyType(wave) {
  for (const t of ENEMY_TYPES) {
    if (wave >= t.minWave && Math.random() < t.chance) return t;
  }
  return ENEMY_TYPES[ENEMY_TYPES.length - 1];
}

function spawnEnemy(wave) {
  // start just out of view, off a random edge of the screen (but no further out than the arena's edge)
  const side = Math.random() * 4 | 0;
  const vw = viewW(), vh = viewH(); // the part of the arena on screen
  let x = side === 0 ? cam.x - 40 : side === 1 ? cam.x + vw + 40 : cam.x + Math.random() * vw;
  let y = side === 2 ? cam.y - 40 : side === 3 ? cam.y + vh + 40 : cam.y + Math.random() * vh;
  x = clamp(x, -30, CLASSIC_WORLD.w + 30);
  y = clamp(y, -30, CLASSIC_WORLD.h + 30);

  const e = { ...pickEnemyType(wave), x, y, flash: 0, hitCd: 0, gassed: 0 };
  e.hp *= 1 + wave * WAVES.hpGrowth;
  e.maxHp = e.hp;
  enemies.push(e);
}

function updateEnemies(dt) {
  for (const e of enemies) {
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    const goal = enemyTarget(e); // you, unless you're sneaking (skills-classic.js)
    const gx = goal.x - e.x, gy = goal.y - e.y, gd = Math.hypot(gx, gy) || 1;
    e.x += gx / gd * e.speed * dt;
    e.y += gy / gd * e.speed * dt;
    e.flash -= dt;
    e.hitCd -= dt;
    e.gassed -= dt;

    // touching the player hurts them (with a cooldown so it's not every frame)
    if (d < e.r + player.r && e.hitCd <= 0) {
      damagePlayer(e.dmg);
      e.hitCd = 0.6;
    }

    // bullet hits
    for (const b of bullets) {
      if (b.life <= 0 || b.hit.has(e)) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 3) {
        if (b.rocket) { b.life = 0; continue; } // rockets explode instead (see cleanupBullets)
        e.hp -= b.dmg;
        addDamageNumber(e.x, e.y - e.r, b.dmg); // feel.js
        e.flash = 0.08;
        b.hit.add(e);
        e.x -= dx / d * 6; e.y -= dy / d * 6; // knockback
        burst(b.x, b.y, e.color, 4, 150);
        sfx.hit();
        b.life = 0;
      }
    }
  }
  separateEnemies();
}

// Push overlapping enemies apart so they don't stack into one blob.
function separateEnemies() {
  for (let i = 0; i < enemies.length; i++) {
    for (let j = i + 1; j < enemies.length; j++) {
      const a = enemies[i], b = enemies[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
      if (d > 0 && d < m) {
        const p = (m - d) / 2;
        a.x -= dx / d * p; a.y -= dy / d * p;
        b.x += dx / d * p; b.y += dy / d * p;
      }
    }
  }
}

// Remove dead enemies, award points and roll for drops.
function removeDeadEnemies() {
  for (const e of enemies) {
    if (e.hp > 0) continue;
    score += e.pts;
    burst(e.x, e.y, e.color, 10, 220);
    deflate(e.x, e.y, e.r, e.color);   // pffffft (feel.js)
    sfx.splat();
    registerKill();                    // kill streaks (feel.js)
    if (e.r >= 20) addHitStop(0.05);   // a big one going down: a tiny freeze for impact
    rollDrop(e.x, e.y);
  }
  enemies = enemies.filter(e => e.hp > 0);
}

function drawEnemies() {
  for (const e of enemies) {
    ctx.fillStyle = e.flash > 0 ? '#fff' : e.color;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    if (e.gassed > 0) { // green tint while choking on gas
      ctx.fillStyle = 'rgba(150, 200, 60, 0.45)';
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    }
    if (e.hp < e.maxHp) {
      ctx.fillStyle = '#000a';
      ctx.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2, 4);
      ctx.fillStyle = '#2ecc71';
      ctx.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2 * (e.hp / e.maxHp), 4);
    }
  }
}
