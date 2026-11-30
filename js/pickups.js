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
    if (p.type === 'gun') { // the gun itself, floating over a glow in its colour
      const t = performance.now() / 1000, bob = Math.sin(t * 3 + p.x) * 3;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 34);
      glow.addColorStop(0, GUNS[p.gun].color + 'bb'); glow.addColorStop(1, GUNS[p.gun].color + '00');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 14, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
      drawGunIcon(p.gun, p.x, p.y - 2 + bob, 54, -0.3);
      continue;
    }
    ctx.fillStyle = '#2ecc71'; // health pack
    ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillText('+', p.x, p.y + 1);
  }
}
