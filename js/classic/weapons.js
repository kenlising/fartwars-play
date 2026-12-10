// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// Classic: firing your guns, and Fartzooka rockets exploding.
// Shots in flight are in world/bullets.js; what they hit is in classic/enemies.js.

function shoot() {
  const g = GUNS[player.gun];
  if (player.cd > 0 || !canFire(player.fx)) return;
  const cost = shotCost(player.fx, g); // free while the Panda's Bamboo Bloat lasts
  if (player.gas < cost) return outOfGas(player.x, player.y);

  player.gas -= cost;
  player.cd = g.delay;
  sfx.shot(g.sound);

  const ang = aimAngle(), m = muzzle(player.x, player.y, ang), target = mouseWorld();
  for (const s of makeShots(g, m, ang, target.x, target.y)) {
    bullets.push({ ...s, x0: s.x, y0: s.y, pierce: g.pierce || 0, dmg: g.dmg * dmgMult(), color: g.color, rocket: g.rocket, cloud: g.cloud, hit: new Set(),
                   bounce: g.bounce || 0, bubble: !!g.bubble, sniper: !!g.sniper, up: !!player.up });
  }
  if (g.cloud && !g.rocket) fartFan(m.x, m.y, ang, g.spread * 1.4, g.cloud); // the shotgun's fan of gas

  // (your own shots don't shake the screen: it made aiming harder. The gun kicks back instead.)
  fpKick(); // (first person: the gun kicks back, view3d/fp.js)
  burst(m.x, m.y, '#c8d06a', g.pellets > 1 ? 10 : 4, 120);
}

function explode(x, y, rocket, cloud) {
  for (const e of enemies) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d >= rocket.blastRadius + e.r) continue;
    hurtEnemy(e, blastDamage(rocket, d), '#ffcc55');
    const push = 40 * (1 - d / (rocket.blastRadius + e.r)); // thrown away from the blast
    e.x += (e.x - x) / (d || 1) * push;
    e.y += (e.y - y) / (d || 1) * push;
  }
  explosionEffects(x, y, rocket.blastRadius);
  addHitStop(0.06);
  if (cloud) fartBlob(x, y, cloud);
  // barrels caught in the blast go off too (a chain reaction); crates take a beating
  for (const o of obstacles) {
    if (!o.hp || o.down) continue;
    const d = Math.hypot(o.x - x, o.y - y), size = o.r || Math.max(o.w, o.h) / 2;
    if (d < rocket.blastRadius + size) hurtObstacle(o, o.kind === 'barrel' ? 999 : blastDamage(rocket, Math.max(0, d - size)));
  }
}

// A gas barrel or wooden crate (world/maps.js) hit by a shot or a blast. At 0 health a barrel
// blows up like a Fartzooka rocket, hurting enemies (never you) and leaving a fart cloud; a crate
// smashes. Both come back later (classic/items.js).
function hurtObstacle(o, dmg) {
  if (!o.hp || o.down) return; // (only barrels and crates can be hurt)
  o.hp -= dmg;
  if (o.hp > 0) return;
  o.down = true;
  o.back = comeBackAfter(o);
  if (o.kind === 'barrel') explode(o.x, o.y, BARREL, BARREL.cloud);
  else { burst(o.x, o.y, '#b07a3e', 24, 260); burst(o.x, o.y, '#7a5226', 12, 180); addShake(5); sfx.hit(); }
}

function giveGun(i) {
  player.owned[i] = true;
  switchGun(i);
  gotGunEffects(player.x, player.y, i);
}

// Removes spent shots. Rockets explode when they reach their target or leave the arena.
function cleanupBullets() {
  const WW = CLASSIC_WORLD.w, WH = CLASSIC_WORLD.h;
  for (const b of bullets) {
    if (outsideArena(b.x, b.y, WW, WH)) b.life = Math.min(b.life, 0);
    if (b.wall && !b.rocket && !b.walled) { b.walled = true; hurtObstacle(b.wall, b.dmg); } // (a shot that hit cover)
    if (b.rocket && !b.exploded && b.life <= 0) {
      b.exploded = true;
      explode(b.x, b.y, b.rocket, b.cloud);
    }
  }
  bullets = bullets.filter(b => b.life > 0);
}
