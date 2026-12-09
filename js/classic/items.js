// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic: food appearing around you, enemies dropping hearts and guns, and picking them up.
// (The lists and their drawing are shared: world/food.js, world/pickups.js.)
let foodTimer = 0;

// Food somewhere around you (within about a screen's reach), inside the arena, not right on top of you.
function spawnFood() {
  const WW = CLASSIC_WORLD.w, WH = CLASSIC_WORLD.h;
  const cx = player ? player.x : WW / 2, cy = player ? player.y : WH / 2;
  let x, y, tries = 0;
  do {
    x = clamp(cx + (Math.random() - 0.5) * 1100, 60, WW - 60);
    y = clamp(cy + (Math.random() - 0.5) * 800, 60, WH - 60);
  } while ((obstacleAt(x, y, obstacles, 24) || (player && Math.hypot(x - player.x, y - player.y) < 150)) && ++tries < 30);
  foods.push(makeFood(x, y));
}

// A knocked-out enemy might drop a heart, or a gun you don't have yet.
function rollDrop(x, y) {
  const r = Math.random();
  if (r < DROPS.healthChance) return pickups.push({ x, y, type: 'hp', t: DROPS.healthLifetime });
  if (Math.random() < POWERUP_DROPS.classicChance) { // a power-up (config.js)
    return pickups.push({ x, y, type: 'power', power: Math.random() * POWERUPS.length | 0, t: POWERUP_DROPS.classicLifetime });
  }
  if (r >= DROPS.healthChance + DROPS.gunChance) return;
  const locked = GUNS.map((g, i) => i).filter(i => !player.owned[i]);
  if (locked.length) pickups.push({ x, y, type: 'gun', gun: locked[Math.random() * locked.length | 0], t: DROPS.gunLifetime });
}

function updateItems(dt) {
  // top the arena back up with food over time
  foodTimer -= dt;
  if (foodTimer <= 0) {
    foodTimer = FOOD_SPAWN.every;
    if (foods.length < FOOD_SPAWN.max) spawnFood();
  }

  // eat food you walk over (only if your tank isn't already full)
  for (const f of foods) {
    if (player.gas >= PLAYER.maxGas || Math.hypot(f.x - player.x, f.y - player.y) >= player.r + 16) continue;
    f.eaten = true;
    player.gas = Math.min(PLAYER.maxGas, player.gas + f.gas);
    eatEffects(f.x, f.y, f);
  }
  foods = foods.filter(f => !f.eaten);

  // pick up drops you walk over; they vanish after a while
  for (const p of pickups) {
    p.t -= dt;
    if (Math.hypot(p.x - player.x, p.y - player.y) >= player.r + 14) continue;
    p.t = 0;
    if (p.type === 'hp') { player.hp = Math.min(PLAYER.maxHp, player.hp + DROPS.healAmount); sfx.heal(); }
    else if (p.type === 'power') { // a power-up: for a while
      const P = POWERUPS[p.power];
      if (P.id === 'shield') { player.pw.shield = P.amount; player.pw.shieldT = P.dur; } else player.pw[P.id] = P.dur;
      addFloater(player.x, player.y - 30, `${P.icon} ${P.name}!`, P.color);
      sfx.gunPickup();
    }
    else giveGun(p.gun);
    burst(p.x, p.y, '#fff', 12);
  }
  pickups = pickups.filter(p => p.t > 0);

  // blown-up barrels and smashed crates come back after a while (once nobody is standing where they go)
  for (const o of obstacles) {
    if (!o.down || (o.back -= dt) > 0) continue;
    const clear = [player, ...enemies].every(b => !obstacleAt(b.x, b.y, [{ ...o, down: false }], (b.r || PLAYER.radius) + 6));
    if (clear) { o.down = false; o.hp = breakHp(o.kind); }
  }
}
