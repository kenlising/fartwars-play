// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Fart shots in flight: moving them, their gassy trails, and drawing them.
// Classic decides what they hit (classic/weapons.js); in multiplayer the host does.
let bullets = [];
let foeShots = []; // shots fired at you (Classic's boss, classic/boss.js): { x, y, vx, vy, life, dmg }

// Each shot moves in small steps (SHOT_STEP, shared/rules.js), so a fast one can't skip through a
// thin wall. b.px/b.py: where it was at the start of this frame (Classic checks the whole path
// for enemies it passed, classic/enemies.js).
function updateBullets(dt) {
  for (const b of bullets) {
    b.px = b.x; b.py = b.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / SHOT_STEP));
    for (let i = 0; i < steps && b.life > 0; i++) {
      const sdt = dt / steps;
      b.x += b.vx * sdt; b.y += b.vy * sdt; b.life -= sdt;
      // obstacles stop shots (world/maps.js); Classic hurts barrels they hit (classic/weapons.js)
      const wall = b.life > 0 && shotBlocker(b.x, b.y, obstacles, b.up); // (shots from up high fly over low cover)
      if (wall && b.bounce > 0) bounceShot(b, wall); // (bubbles bounce off cover: world/maps.js)
      else if (wall) { b.life = 0; b.wall = wall; burst(b.x, b.y, OBSTACLE_KINDS[wall.kind].dark, 3, 90); }
      if (b.bounce > 0 && currentMap.w && state !== 'swarm' && outsideArena(b.x, b.y, currentMap.w, currentMap.h, 0)) bounceShot(b, null, currentMap.w, currentMap.h); // (...and off the edge)
    }
    if (Math.random() < (b.rocket || b.sniper ? 1 : b.bubble ? 0.05 : 0.3)) { // gassy trail
      particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
                       life: b.rocket ? 0.5 : 0.25, color: b.rocket ? '#b09050' : b.color });
    }
  }
}

function drawBullets() {
  for (const b of bullets) {
    if (b.rocket) { // a stubby brown rocket
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      box(-10, -5, 18, 10, '#7a5a30');
      circle(8, 0, 5, '#c9b04a');
      ctx.restore();
    } else if (b.bubble) { // a see-through bubble with a shine
      ctx.globalAlpha = 0.45; circle(b.x, b.y, 8, b.color); ctx.globalAlpha = 1;
      ring(b.x, b.y, 8, '#e0f7ff', 1.5);
      circle(b.x - 3, b.y - 3, 2, '#ffffff');
    } else if (b.sniper) { // a long thin streak
      ctx.strokeStyle = b.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02); ctx.stroke();
    } else { // a little puff of gas
      circle(b.x, b.y, 4, b.color);
      ctx.globalAlpha = 0.4;
      circle(b.x - b.vx * 0.012, b.y - b.vy * 0.012, 3, b.color);
      ctx.globalAlpha = 1;
    }
  }
}
