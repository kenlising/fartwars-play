// Pickups dropped by enemies: health packs and new guns.
// (Gas refills come from food lying around the map, see food.js.)
let pickups = [];

function rollDrop(x, y) {
  const r = Math.random();
  if (r < DROPS.healthChance) {
    pickups.push({ x, y, type: 'hp', t: DROPS.healthLifetime });
  } else if (r < DROPS.healthChance + DROPS.gunChance) {
    const locked = player.owned.map((o, i) => o ? -1 : i).filter(i => i >= 0);
    if (locked.length) {
      pickups.push({ x, y, type: 'gun', gun: locked[Math.random() * locked.length | 0], t: DROPS.gunLifetime });
    }
  }
}

function updatePickups(dt) {
  for (const p of pickups) {
    p.t -= dt;
    if (Math.hypot(p.x - player.x, p.y - player.y) < player.r + 14) {
      p.t = 0;
      if (p.type === 'hp') { player.hp = Math.min(PLAYER.maxHp, player.hp + DROPS.healAmount); sfx.heal(); }
      else giveGun(p.gun);
      burst(p.x, p.y, '#fff', 12);
    }
  }
  pickups = pickups.filter(p => p.t > 0);
}

function drawPickups() {
  ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of pickups) {
    const blink = p.t < 3 && (p.t * 6 | 0) % 2; // flash when about to vanish
    if (blink) continue;
    ctx.fillStyle = p.type === 'hp' ? '#2ecc71' : GUNS[p.gun].color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillText(p.type === 'hp' ? '+' : GUNS[p.gun].tag, p.x, p.y + 1);
  }
}
