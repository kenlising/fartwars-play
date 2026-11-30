// Shooting, gas use, projectiles and Fartzooka explosions.
let bullets = [];

function shoot() {
  const g = GUNS[player.gun];
  if (player.cd > 0 || !canShootClassic()) return;
  const cost = shotCostClassic(g); // free while the Panda's Bamboo Bloat lasts
  if (player.gas < cost) {
    if (player.noGasCd <= 0) {
      addFloater(player.x, player.y - 30, 'OUT OF GAS! Eat something!', '#ff8a65');
      sfx.empty();
      player.noGasCd = 1;
    }
    return;
  }

  player.gas -= cost;
  player.cd = g.delay;
  sfx.shot(g.sound);

  const ang = aimAngle();
  const mx = player.x + Math.cos(ang) * 26, my = player.y + Math.sin(ang) * 26; // muzzle

  for (let i = 0; i < g.pellets; i++) {
    const a = ang + (Math.random() - 0.5) * g.spread;
    const sp = g.speed * (g.pellets > 1 ? 0.85 + Math.random() * 0.3 : 1);
    let life = g.life || 1.2;
    // rockets fly to where you clicked, then explode
    if (g.rocket) { const m = mouseWorld(); life = Math.min(life, Math.hypot(m.x - mx, m.y - my) / sp); }
    bullets.push({
      x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      dmg: g.dmg, life, color: g.color,
      rocket: g.rocket, cloud: g.cloud,
      hit: new Set(),
    });
  }

  // the shotgun blasts a fan of gas out of the muzzle
  if (g.cloud && !g.rocket) fartFan(mx, my, ang, g.spread * 1.4, g.cloud);

  addShake(g.rocket ? 6 : g.pellets > 1 ? 8 : 2);
  burst(mx, my, '#c8d06a', g.pellets > 1 ? 10 : 4, 120);
}

function explode(x, y, rocket, cloud) {
  for (const e of enemies) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < rocket.blastRadius + e.r) {
      const dmg = rocket.blastDmg * (1 - 0.5 * Math.min(1, d / rocket.blastRadius)); // weaker at the edge
      e.hp -= dmg;
      addDamageNumber(e.x, e.y - e.r, dmg, '#ffcc55');
      e.flash = 0.1;
      // throw enemies away from the blast
      const push = 40 * (1 - d / (rocket.blastRadius + e.r));
      e.x += (e.x - x) / (d || 1) * push;
      e.y += (e.y - y) / (d || 1) * push;
    }
  }
  addShake(22);
  addHitStop(0.06);
  buzz(60);
  sfx.explosion();
  addRing(x, y, rocket.blastRadius, '#d8c060');
  burst(x, y, '#ffcc55', 30, 400);
  burst(x, y, '#8a6a3a', 30, 300);
  burst(x, y, '#a8c040', 30, 250);
  addFloater(x, y - 20, 'BRAAAP!', '#ffe082');
  if (cloud) fartBlob(x, y, cloud);
}

function switchGun(i) {
  player.gun = i;
  player.cd = 0.15;
}

function giveGun(i) {
  player.owned[i] = true;
  switchGun(i);
  sfx.gunPickup();
  addFloater(player.x, player.y - 30, `Got the ${GUNS[i].name}!`, GUNS[i].color);
}

function updateBullets(dt) {
  for (const b of bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    // gassy trail
    if (Math.random() < (b.rocket ? 1 : 0.3)) {
      particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
                       life: b.rocket ? 0.5 : 0.25, color: b.rocket ? '#b09050' : b.color });
    }
  }
}

// Remove spent projectiles. Rockets explode when they reach their target or hit something.
function cleanupBullets() {
  for (const b of bullets) {
    const offscreen = b.x < -50 || b.x > CLASSIC_WORLD.w + 50 || b.y < -50 || b.y > CLASSIC_WORLD.h + 50;
    if (b.rocket && !b.exploded && (b.life <= 0 || offscreen)) {
      b.exploded = true;
      explode(b.x, b.y, b.rocket, b.cloud);
    }
  }
  bullets = bullets.filter(b => b.life > 0 && b.x > -50 && b.x < CLASSIC_WORLD.w + 50 && b.y > -50 && b.y < CLASSIC_WORLD.h + 50);
}

function drawBullets() {
  for (const b of bullets) {
    if (b.rocket) {
      // a stubby brown rocket
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      ctx.fillStyle = '#7a5a30'; ctx.fillRect(-10, -5, 18, 10);
      ctx.fillStyle = '#c9b04a'; ctx.beginPath(); ctx.arc(8, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      // a little puff of gas
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.4;
      ctx.beginPath(); ctx.arc(b.x - b.vx * 0.012, b.y - b.vy * 0.012, 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
