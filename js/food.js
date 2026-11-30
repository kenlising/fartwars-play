// Gassy food lying around the map. Eating it refills the gas tank.
let foods = [];
let foodTimer = 0;

function pickFoodType() {
  const total = FOODS.reduce((s, f) => s + f.weight, 0);
  let roll = Math.random() * total;
  for (const f of FOODS) {
    roll -= f.weight;
    if (roll < 0) return f;
  }
  return FOODS[FOODS.length - 1];
}

function spawnFood() {
  // somewhere around the player (within about a screen's reach), inside the arena, not right on top of them
  const WW = CLASSIC_WORLD.w, WH = CLASSIC_WORLD.h;
  const cx = player ? player.x : WW / 2, cy = player ? player.y : WH / 2;
  let x, y, tries = 0;
  do {
    x = clamp(cx + (Math.random() - 0.5) * 1100, 60, WW - 60);
    y = clamp(cy + (Math.random() - 0.5) * 800, 60, WH - 60);
    tries++;
  } while (player && Math.hypot(x - player.x, y - player.y) < 150 && tries < 20);
  foods.push({ ...pickFoodType(), x, y, bob: Math.random() * 10 });
}

function updateFood(dt) {
  // top the map back up over time
  foodTimer -= dt;
  if (foodTimer <= 0) {
    foodTimer = FOOD_SPAWN.every;
    if (foods.length < FOOD_SPAWN.max) spawnFood();
  }

  // eat food you walk over (only if your tank isn't already full)
  for (const f of foods) {
    if (player.gas >= PLAYER.maxGas) break;
    if (Math.hypot(f.x - player.x, f.y - player.y) < player.r + 16) {
      f.eaten = true;
      player.gas = Math.min(PLAYER.maxGas, player.gas + f.gas);
      addFloater(f.x, f.y - 20, `${f.name}! +gas`, '#c8e65a');
      burst(f.x, f.y, '#a8c040', 14, 160);
      sfx.eat();
    }
  }
  foods = foods.filter(f => !f.eaten);
}

function drawFood() {
  const t = performance.now() / 1000;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  for (const f of foods) {
    const bob = Math.sin(t * 3 + f.bob) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 16, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillText(f.icon, f.x, f.y + bob);
  }
}
