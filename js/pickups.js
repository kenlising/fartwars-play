// Pickups dropped by enemies: hearts (health) and new guns.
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
    // health: a red heart that gently beats over a soft glow
    const t = performance.now() / 1000, beat = 1 + Math.max(0, Math.sin(t * 6)) * 0.12;
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
    glow.addColorStop(0, '#ff4d6d88'); glow.addColorStop(1, '#ff4d6d00');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 15, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    drawHeart(p.x, p.y, 13 * beat);
  }
}

// A heart centred on (x, y), `size` from the middle to each side.
function drawHeart(x, y, size) {
  const s = size;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.95);                                         // bottom point
  ctx.bezierCurveTo(-s * 1.1, s * 0.2, -s * 1.1, -s * 0.75, -s * 0.5, -s * 0.8);
  ctx.bezierCurveTo(-s * 0.2, -s * 0.85, 0, -s * 0.55, 0, -s * 0.35); // left bump into the dip
  ctx.bezierCurveTo(0, -s * 0.55, s * 0.2, -s * 0.85, s * 0.5, -s * 0.8);
  ctx.bezierCurveTo(s * 1.1, -s * 0.75, s * 1.1, s * 0.2, 0, s * 0.95);
  ctx.closePath();
  ctx.fillStyle = '#e8304f'; ctx.fill();
  ctx.strokeStyle = '#8a1028'; ctx.lineWidth = Math.max(1, s * 0.1); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';                        // shine
  ctx.beginPath(); ctx.ellipse(-s * 0.45, -s * 0.4, s * 0.18, s * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
